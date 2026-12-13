/**
 * Edge Function: verify-recipient
 * -------------------------------
 * Mengelola penerima email per jenis ('otp_recovery', 'security_alert', 'contact_form'):
 * - GET: mengembalikan daftar penerima (tanpa verify_code_hash/salt).
 * - POST action='add':
 *     * Setiap penerima baru WAJIB diverifikasi lewat kode 6 digit yang dikirim ke alamat baru.
 *     * Khusus 'otp_recovery' (tindakan berisiko):
 *         - WAJIB masukkan ulang password admin saat ini.
 *         - Jika sudah ada penerima OTP aktif, WAJIB konfirmasi kode OTP yang dikirim ke penerima LAMA.
 *         - Mengirim pemberitahuan ke seluruh penerima OTP lama.
 *         - Menerapkan masa tunggu opsional 24 jam (otp_change_wait_hours) sebelum aktif.
 * - POST action='confirm': memverifikasi kode 6 digit penerima baru -> verified = true.
 * - POST action='delete':
 *     * Khusus 'otp_recovery': WAJIB menyisakan minimal 1 penerima OTP aktif + password & OTP konfirmasi.
 */

import { handleOptions, jsonResponse, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, getAnonClient, requireAdminAuth, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import {
  generateSecureOtp6,
  generateSaltHex,
  hashOtpHmac,
  timingSafeEqualHex,
} from '../_shared/crypto.ts';
import {
  isValidEmail,
  getMailSettings,
  getActiveRecipients,
  sendConfiguredEmail,
  sendSecurityAlertEmail,
} from '../_shared/mailer.ts';

async function verifyAdminPassword(email: string, password: string): Promise<boolean> {
  if (!password) return false;
  const anon = getAnonClient();
  const { error } = await anon.auth.signInWithPassword({ email, password });
  return !error;
}

async function consumeChangeOtpCode(userId: string, code: string): Promise<{ ok: boolean; error?: string }> {
  if (!/^\d{6}$/.test(code)) {
    return { ok: false, error: 'Kode OTP konfirmasi penerima lama (6 digit) wajib diisi.' };
  }
  const admin = getAdminClient();
  const { data: otpRow } = await admin
    .from('otp_codes')
    .select('*')
    .eq('user_id', userId)
    .eq('purpose', 'change_otp_recipient')
    .is('consumed_at', null)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!otpRow) {
    return { ok: false, error: 'Kode OTP konfirmasi tidak ditemukan. Klik "Kirim OTP ke Penerima Lama" terlebih dahulu.' };
  }
  if (new Date(otpRow.expires_at).getTime() < Date.now()) {
    await admin.from('otp_codes').update({ consumed_at: new Date().toISOString() }).eq('id', otpRow.id);
    return { ok: false, error: 'Kode OTP konfirmasi sudah kedaluwarsa.' };
  }

  const candidate = await hashOtpHmac(code, otpRow.salt);
  if (!timingSafeEqualHex(candidate, otpRow.code_hash)) {
    const nextAttempts = (otpRow.attempts || 0) + 1;
    await admin
      .from('otp_codes')
      .update({
        attempts: nextAttempts,
        consumed_at: nextAttempts >= otpRow.max_attempts ? new Date().toISOString() : null,
      })
      .eq('id', otpRow.id);
    return { ok: false, error: 'Kode OTP konfirmasi salah.' };
  }

  await admin.from('otp_codes').update({ consumed_at: new Date().toISOString() }).eq('id', otpRow.id);
  return { ok: true };
}

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const authAdmin = await requireAdminAuth(req);
  if (!authAdmin) {
    return jsonResponse(req, { error: 'Akses ditolak. Login admin diperlukan.' }, 401);
  }

  const admin = getAdminClient();

  if (req.method === 'GET') {
    const { data, error } = await admin
      .from('mail_recipients')
      .select('id, purpose, email, verified, active_after, created_at')
      .order('created_at', { ascending: true });
    if (error) return jsonResponse(req, { error: 'Gagal memuat daftar penerima.' }, 500);
    return jsonResponse(req, { ok: true, recipients: data || [] });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '');

    // -------------------- 1. TAMBAH PENERIMA BARU --------------------
    if (action === 'add') {
      const purpose = body?.purpose;
      const email = String(body?.email || '').trim().toLowerCase();
      if (!['otp_recovery', 'security_alert', 'contact_form'].includes(purpose)) {
        return jsonResponse(req, { error: 'Jenis penerima tidak valid.' }, 400);
      }
      if (!isValidEmail(email)) {
        return jsonResponse(req, { error: 'Alamat email penerima tidak valid.' }, 400);
      }

      const settings = await getMailSettings();
      let activeAfter = new Date();
      let existingOtpRecipients: string[] = [];

      // Perlindungan ekstra saat menambah/mengubah penerima OTP pemulihan
      if (purpose === 'otp_recovery') {
        const currentPassword = String(body?.currentPassword || '');
        const passOk = await verifyAdminPassword(authAdmin.email, currentPassword);
        if (!passOk) {
          return jsonResponse(req, { error: 'Password admin saat ini salah atau belum diisi.' }, 403);
        }

        existingOtpRecipients = await getActiveRecipients('otp_recovery');
        if (existingOtpRecipients.length > 0) {
          const otpCheck = await consumeChangeOtpCode(authAdmin.userId, String(body?.oldOtpCode || '').trim());
          if (!otpCheck.ok) {
            return jsonResponse(req, { error: otpCheck.error }, 400);
          }
          const waitHours = Number(settings?.otp_change_wait_hours ?? 24);
          if (waitHours > 0) {
            activeAfter = new Date(Date.now() + waitHours * 3600_000);
          }
        }
      }

      // Buat kode verifikasi 6 digit & kirim ke alamat BARU
      const verifyCode = generateSecureOtp6();
      const salt = generateSaltHex(16);
      const codeHash = await hashOtpHmac(verifyCode, salt);
      const verifyExpires = new Date(Date.now() + 15 * 60_000).toISOString();

      const { data: inserted, error: insErr } = await admin
        .from('mail_recipients')
        .upsert(
          {
            purpose,
            email,
            verified: false,
            verify_code_hash: codeHash,
            verify_code_salt: salt,
            verify_expires_at: verifyExpires,
            active_after: activeAfter.toISOString(),
            created_by: authAdmin.userId,
          },
          { onConflict: 'purpose,email' }
        )
        .select('id, purpose, email, verified, active_after, created_at')
        .single();

      if (insErr) throw insErr;

      // Kirim kode verifikasi ke alamat baru
      const sendRes = await sendConfiguredEmail({
        to: email,
        subject: '[PT Izbiken Matahari Abadi] Verifikasi Alamat Email Penerima',
        html: `<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;">
          <h2>Verifikasi Penerima Email</h2>
          <p>Alamat ini ditambahkan sebagai penerima kategori <strong>${purpose}</strong> pada sistem admin PT Izbiken Matahari Abadi.</p>
          <p>Masukkan kode verifikasi 6 digit berikut di panel Admin (berlaku 15 menit):</p>
          <p style="font-size:26px;font-weight:800;letter-spacing:6px;color:#F26B1D;">${verifyCode}</p>
        </div>`,
        purpose: 'verify_recipient',
      });

      if (!sendRes.ok) {
        return jsonResponse(
          req,
          {
            ok: false,
            recipient: inserted,
            error: `Penerima dicatat belum terverifikasi, tetapi gagal mengirim email verifikasi: ${sendRes.reason}`,
          },
          502
        );
      }

      // Jika jenis otp_recovery & ada penerima lama, kirim pemberitahuan ke seluruh penerima LAMA
      if (purpose === 'otp_recovery' && existingOtpRecipients.length > 0) {
        const waitInfo =
          activeAfter.getTime() > Date.now()
            ? `Penerima baru akan mulai aktif setelah masa tunggu (${activeAfter.toLocaleString('id-ID')} WIB).`
            : 'Penerima baru akan aktif segera setelah diverifikasi.';
        for (const oldEmail of existingOtpRecipients) {
          await sendConfiguredEmail({
            to: oldEmail,
            subject: '[PT Izbiken Matahari Abadi] Pemberitahuan Penambahan Penerima OTP Baru',
            html: `<p>Admin <strong>${authAdmin.username}</strong> menambahkan alamat <strong>${email}</strong> sebagai penerima OTP pemulihan baru dari ${getApproxLocation(req)}. ${waitInfo}</p>`,
            purpose: 'security_alert',
          });
        }
        await sendSecurityAlertEmail(
          `Penambahan penerima OTP baru (${email}) oleh admin "${authAdmin.username}".`,
          getApproxLocation(req)
        );
      }

      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: 'recipient_added',
        detail: `Menambahkan penerima ${purpose}: ${email} (menunggu verifikasi kode).`,
      });

      return jsonResponse(req, {
        ok: true,
        recipient: inserted,
        message: 'Kode verifikasi 6 digit telah dikirim ke alamat baru. Masukkan kode tersebut untuk mengaktifkan.',
      });
    }

    // -------------------- 2. KONFIRMASI KODE VERIFIKASI --------------------
    if (action === 'confirm') {
      const recipientId = String(body?.recipientId || '');
      const code = String(body?.code || '').trim();
      if (!recipientId || !/^\d{6}$/.test(code)) {
        return jsonResponse(req, { error: 'Masukkan kode verifikasi 6 digit yang valid.' }, 400);
      }

      const { data: rec } = await admin
        .from('mail_recipients')
        .select('*')
        .eq('id', recipientId)
        .maybeSingle();

      if (!rec) return jsonResponse(req, { error: 'Data penerima tidak ditemukan.' }, 404);
      if (rec.verified) return jsonResponse(req, { ok: true, message: 'Alamat sudah terverifikasi.' });

      if (!rec.verify_expires_at || new Date(rec.verify_expires_at).getTime() < Date.now()) {
        return jsonResponse(req, { error: 'Kode verifikasi sudah kedaluwarsa. Hapus lalu tambahkan ulang.' }, 400);
      }

      const candidate = await hashOtpHmac(code, rec.verify_code_salt || '');
      if (!timingSafeEqualHex(candidate, rec.verify_code_hash || '')) {
        return jsonResponse(req, { error: 'Kode verifikasi salah.' }, 400);
      }

      await admin
        .from('mail_recipients')
        .update({
          verified: true,
          verify_code_hash: null,
          verify_code_salt: null,
          verify_expires_at: null,
        })
        .eq('id', recipientId);

      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: 'recipient_verified',
        detail: `Alamat penerima ${rec.purpose} (${rec.email}) berhasil diverifikasi.`,
      });

      return jsonResponse(req, { ok: true, message: 'Alamat email penerima berhasil diverifikasi!' });
    }

    // -------------------- 3. HAPUS PENERIMA --------------------
    if (action === 'delete') {
      const recipientId = String(body?.recipientId || '');
      const { data: rec } = await admin
        .from('mail_recipients')
        .select('id, purpose, email, verified, active_after')
        .eq('id', recipientId)
        .maybeSingle();

      if (!rec) return jsonResponse(req, { error: 'Data penerima tidak ditemukan.' }, 404);

      if (rec.purpose === 'otp_recovery') {
        const activeNow = await getActiveRecipients('otp_recovery');
        const isThisActive = rec.verified && new Date(rec.active_after).getTime() <= Date.now();
        if (isThisActive && activeNow.length <= 1) {
          return jsonResponse(
            req,
            {
              error:
                'Tidak dapat menghapus satu-satunya penerima OTP pemulihan yang aktif. Tambahkan dan verifikasi penerima baru terlebih dahulu.',
            },
            400
          );
        }

        // Jika menghapus penerima OTP yang sudah terverifikasi, wajib password & OTP
        if (rec.verified) {
          const passOk = await verifyAdminPassword(authAdmin.email, String(body?.currentPassword || ''));
          if (!passOk) {
            return jsonResponse(req, { error: 'Password admin saat ini wajib benar untuk menghapus penerima OTP.' }, 403);
          }
          const otpCheck = await consumeChangeOtpCode(authAdmin.userId, String(body?.oldOtpCode || '').trim());
          if (!otpCheck.ok) {
            return jsonResponse(req, { error: otpCheck.error }, 400);
          }
          await sendConfiguredEmail({
            to: rec.email,
            subject: '[PT Izbiken Matahari Abadi] Alamat Dihapus dari Penerima OTP',
            html: `<p>Alamat ini baru saja dihapus dari daftar penerima OTP pemulihan oleh admin <strong>${authAdmin.username}</strong>.</p>`,
            purpose: 'security_alert',
          });
        }
      }

      await admin.from('mail_recipients').delete().eq('id', recipientId);
      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: 'recipient_deleted',
        detail: `Menghapus penerima ${rec.purpose}: ${rec.email}.`,
      });

      return jsonResponse(req, { ok: true, message: 'Penerima email berhasil dihapus.' });
    }

    return jsonResponse(req, { error: 'Aksi tidak dikenal.' }, 400);
  } catch (err) {
    console.error('verify-recipient error:', err);
    return jsonResponse(req, { error: 'Gagal memproses data penerima.' }, 500);
  }
});
