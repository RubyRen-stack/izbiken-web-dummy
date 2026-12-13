/**
 * Edge Function: send-otp
 * -----------------------
 * Membuat, menyimpan HASH (HMAC-SHA256 + salt), dan mengirim OTP 6 digit lewat SERVER.
 * OTP tidak pernah dibuat di browser.
 *
 * Mendukung 2 tujuan:
 * - 'password_reset' (publik: Lupa Akun — respon SELALU umum agar tidak membocorkan akun)
 * - 'change_otp_recipient' (khusus admin terautentikasi — mengirim OTP ke penerima OTP lama)
 *
 * Aturan keamanan:
 * - Kedaluwarsa default 10 menit (bisa diatur admin 5..15 menit)
 * - Jeda kirim ulang default 60 detik (bisa diatur admin)
 * - Maksimal 5 email OTP per jam per akun DAN per IP
 * - Kode baru otomatis menghanguskan kode lama yang belum dipakai
 */

import { handleOptions, jsonResponse, getClientIp, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, requireAdminAuth, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { generateSecureOtp6, generateSaltHex, hashOtpHmac } from '../_shared/crypto.ts';
import {
  getMailSettings,
  getEmailTemplate,
  getActiveRecipients,
  renderEmailTemplate,
  sendConfiguredEmail,
} from '../_shared/mailer.ts';

const GENERIC_SUCCESS_MSG =
  'Jika data cocok, kode OTP 6 digit telah dikirim ke alamat email pemulihan terdaftar.';
const MAX_OTP_PER_HOUR = 5;

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const purpose = body?.purpose === 'change_otp_recipient' ? 'change_otp_recipient' : 'password_reset';
    const clientIp = getClientIp(req);
    const admin = getAdminClient();

    // Ambil konfigurasi aturan OTP (batas aman tetap ditegakkan di server)
    const mailCfg = await getMailSettings();
    const expiryMinutes = Math.min(15, Math.max(5, Number(mailCfg?.otp_expiry_minutes) || 10));
    const maxAttempts = Math.min(10, Math.max(3, Number(mailCfg?.otp_max_attempts) || 5));
    const cooldownSec = Math.min(300, Math.max(30, Number(mailCfg?.otp_resend_cooldown_sec) || 60));

    // Rate limit per IP: maksimal 5 permintaan OTP per jam
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();
    const { count: ipCount } = await admin
      .from('otp_codes')
      .select('id', { count: 'exact', head: true })
      .eq('request_ip', clientIp)
      .gte('created_at', oneHourAgo);

    if ((ipCount || 0) >= MAX_OTP_PER_HOUR) {
      return jsonResponse(
        req,
        { error: 'Batas maksimal 5 permintaan OTP per jam dari alamat ini tercapai. Coba lagi nanti.' },
        429
      );
    }

    let targetUserId = '';
    let targetUsername = '';

    if (purpose === 'change_otp_recipient') {
      const authAdmin = await requireAdminAuth(req);
      if (!authAdmin) {
        return jsonResponse(req, { error: 'Akses ditolak. Login admin diperlukan.' }, 401);
      }
      targetUserId = authAdmin.userId;
      targetUsername = authAdmin.username;
    } else {
      const identifier = String(body?.identifier || '').trim();
      if (!identifier) {
        return jsonResponse(req, { ok: true, message: GENERIC_SUCCESS_MSG, cooldownSec });
      }

      // Cari berdasarkan username atau email profil (atau email penerima OTP pemulihan)
      const { data: profByUser } = await admin
        .from('profiles')
        .select('user_id, username, email')
        .or(`username.ilike.${identifier},email.ilike.${identifier}`)
        .eq('role', 'admin')
        .maybeSingle();

      if (profByUser) {
        targetUserId = profByUser.user_id;
        targetUsername = profByUser.username;
      } else {
        // Cek apakah identifier cocok dengan penerima OTP pemulihan yang terverifikasi
        const activeOtpEmails = await getActiveRecipients('otp_recovery');
        const matchedRecipient = activeOtpEmails.some(
          (em) => em.toLowerCase() === identifier.toLowerCase()
        );
        if (matchedRecipient) {
          const { data: firstAdmin } = await admin
            .from('profiles')
            .select('user_id, username')
            .eq('role', 'admin')
            .limit(1)
            .maybeSingle();
          if (firstAdmin) {
            targetUserId = firstAdmin.user_id;
            targetUsername = firstAdmin.username;
          }
        }
      }

      if (!targetUserId) {
        await writeAuditLog(req, {
          action: 'otp_request_unknown',
          detail: 'Permintaan OTP untuk akun yang tidak cocok (diberi respon umum).',
        });
        return jsonResponse(req, { ok: true, message: GENERIC_SUCCESS_MSG, cooldownSec });
      }
    }

    // Rate limit per akun: maksimal 5 OTP/jam + jeda kirim ulang 60 detik
    const { data: recentOtps } = await admin
      .from('otp_codes')
      .select('id, created_at')
      .eq('user_id', targetUserId)
      .gte('created_at', oneHourAgo)
      .order('created_at', { ascending: false });

    if ((recentOtps?.length || 0) >= MAX_OTP_PER_HOUR) {
      if (purpose === 'password_reset') {
        return jsonResponse(req, { ok: true, message: GENERIC_SUCCESS_MSG, cooldownSec });
      }
      return jsonResponse(req, { error: 'Batas 5 OTP per jam untuk akun ini telah tercapai.' }, 429);
    }

    if (recentOtps && recentOtps[0]) {
      const elapsedSec = (Date.now() - new Date(recentOtps[0].created_at).getTime()) / 1000;
      if (elapsedSec < cooldownSec) {
        const waitLeft = Math.ceil(cooldownSec - elapsedSec);
        return jsonResponse(
          req,
          { error: `Tunggu ${waitLeft} detik sebelum mengirim ulang kode OTP.`, retryAfterSec: waitLeft },
          429
        );
      }
    }

    // Pastikan ada penerima OTP pemulihan aktif
    const recipients = await getActiveRecipients('otp_recovery');
    if (!recipients.length) {
      const msg =
        purpose === 'change_otp_recipient'
          ? 'Belum ada penerima OTP pemulihan yang aktif.'
          : GENERIC_SUCCESS_MSG;
      return jsonResponse(req, { ok: purpose === 'password_reset', message: msg, error: purpose !== 'password_reset' ? msg : undefined }, purpose === 'password_reset' ? 200 : 400);
    }

    // Hanguskan seluruh kode OTP lama yang masih aktif untuk akun & tujuan ini
    await admin
      .from('otp_codes')
      .update({ consumed_at: new Date().toISOString() })
      .eq('user_id', targetUserId)
      .eq('purpose', purpose)
      .is('consumed_at', null);

    // Buat OTP 6 digit baru & simpan HANYA hash HMAC-SHA256 + salt
    const otpCode = generateSecureOtp6();
    const salt = generateSaltHex(16);
    const codeHash = await hashOtpHmac(otpCode, salt);
    const expiresAt = new Date(Date.now() + expiryMinutes * 60_000).toISOString();

    const { error: insertErr } = await admin.from('otp_codes').insert({
      user_id: targetUserId,
      purpose,
      code_hash: codeHash,
      salt,
      expires_at: expiresAt,
      attempts: 0,
      max_attempts: maxAttempts,
      request_ip: clientIp,
    });

    if (insertErr) {
      throw insertErr;
    }

    // Render templat & kirim ke seluruh penerima OTP pemulihan aktif
    const tpl = await getEmailTemplate('otp_recovery');
    const rendered = renderEmailTemplate(tpl, {
      kode: otpCode,
      berlaku_menit: expiryMinutes,
      perkiraan_lokasi: getApproxLocation(req),
    });

    let sentCount = 0;
    let lastError = '';
    for (const email of recipients) {
      const res = await sendConfiguredEmail({
        to: email,
        subject: rendered.subject,
        html: rendered.html,
        purpose: 'otp_recovery',
      });
      if (res.ok) sentCount++;
      else lastError = res.reason;
    }

    await writeAuditLog(req, {
      actorId: targetUserId,
      actorUsername: targetUsername,
      action: 'otp_sent',
      detail: `Permintaan OTP (${purpose}): terkirim ke ${sentCount}/${recipients.length} penerima.`,
    });

    if (purpose === 'change_otp_recipient') {
      if (sentCount === 0) {
        return jsonResponse(req, { error: lastError || 'Gagal mengirim OTP ke penerima lama.' }, 502);
      }
      return jsonResponse(req, {
        ok: true,
        message: 'Kode OTP konfirmasi telah dikirim ke penerima OTP lama yang aktif.',
        cooldownSec,
      });
    }

    // Untuk Lupa Akun: respon SELALU umum
    return jsonResponse(req, { ok: true, message: GENERIC_SUCCESS_MSG, cooldownSec });
  } catch (err) {
    console.error('send-otp error:', err);
    return jsonResponse(req, { error: 'Gagal memproses permintaan OTP.' }, 500);
  }
});
