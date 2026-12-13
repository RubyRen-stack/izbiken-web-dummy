/**
 * Edge Function: verify-otp
 * -------------------------
 * Memverifikasi kode OTP 6 digit di sisi SERVER (perbandingan waktu-konstan):
 * - Cek kedaluwarsa
 * - Maksimal percobaan salah (default 5) -> hangus otomatis
 * - Sekali pakai (consumed_at)
 * - Untuk 'password_reset': mengganti password admin via Auth Admin API,
 *   mengembalikan hint username tersamar (mis. ad***n), mencatat audit_log,
 *   dan mengirim notifikasi keamanan ke penerima 'security_alert'.
 */

import { handleOptions, jsonResponse, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { hashOtpHmac, timingSafeEqualHex, maskUsername } from '../_shared/crypto.ts';
import { getActiveRecipients, sendSecurityAlertEmail } from '../_shared/mailer.ts';

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const identifier = String(body?.identifier || '').trim();
    const code = String(body?.code || '').trim();
    const newPassword = String(body?.newPassword || '');

    if (!identifier || !/^\d{6}$/.test(code)) {
      return jsonResponse(req, { error: 'Masukkan identifier dan kode OTP 6 digit yang valid.' }, 400);
    }

    if (newPassword.length < 8) {
      return jsonResponse(req, { error: 'Password baru minimal 8 karakter.' }, 400);
    }

    const admin = getAdminClient();

    // Temukan akun admin yang cocok dengan identifier
    let profile: { user_id: string; username: string; email: string } | null = null;
    const { data: profByUser } = await admin
      .from('profiles')
      .select('user_id, username, email')
      .or(`username.ilike.${identifier},email.ilike.${identifier}`)
      .eq('role', 'admin')
      .maybeSingle();

    if (profByUser) {
      profile = profByUser;
    } else {
      const activeOtpEmails = await getActiveRecipients('otp_recovery');
      if (activeOtpEmails.some((em) => em.toLowerCase() === identifier.toLowerCase())) {
        const { data: firstAdmin } = await admin
          .from('profiles')
          .select('user_id, username, email')
          .eq('role', 'admin')
          .limit(1)
          .maybeSingle();
        profile = firstAdmin;
      }
    }

    if (!profile) {
      return jsonResponse(req, { error: 'Kode OTP tidak valid atau sudah kedaluwarsa.' }, 400);
    }

    // Ambil OTP aktif terbaru milik akun ini
    const { data: otpRow } = await admin
      .from('otp_codes')
      .select('*')
      .eq('user_id', profile.user_id)
      .eq('purpose', 'password_reset')
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!otpRow) {
      return jsonResponse(req, { error: 'Kode OTP tidak ditemukan atau sudah dipakai.' }, 400);
    }

    // Cek kedaluwarsa
    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      await admin
        .from('otp_codes')
        .update({ consumed_at: new Date().toISOString() })
        .eq('id', otpRow.id);
      return jsonResponse(req, { error: 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.' }, 400);
    }

    // Cek batas percobaan salah
    if (otpRow.attempts >= otpRow.max_attempts) {
      await admin
        .from('otp_codes')
        .update({ consumed_at: new Date().toISOString() })
        .eq('id', otpRow.id);
      return jsonResponse(
        req,
        { error: 'Kode OTP hangus karena terlalu banyak percobaan salah. Silakan minta kode baru.' },
        400
      );
    }

    // Verifikasi hash dalam waktu konstan
    const candidateHash = await hashOtpHmac(code, otpRow.salt);
    const isMatch = timingSafeEqualHex(candidateHash, otpRow.code_hash);

    if (!isMatch) {
      const nextAttempts = (otpRow.attempts || 0) + 1;
      const exhausted = nextAttempts >= otpRow.max_attempts;
      await admin
        .from('otp_codes')
        .update({
          attempts: nextAttempts,
          consumed_at: exhausted ? new Date().toISOString() : null,
        })
        .eq('id', otpRow.id);

      await writeAuditLog(req, {
        actorId: profile.user_id,
        actorUsername: profile.username,
        action: exhausted ? 'otp_exhausted' : 'otp_wrong',
        detail: exhausted
          ? 'Kode OTP hangus setelah mencapai batas maksimal percobaan salah.'
          : `Percobaan OTP salah ke-${nextAttempts}.`,
      });

      return jsonResponse(
        req,
        {
          error: exhausted
            ? 'Kode OTP hangus karena 5 kali salah. Silakan minta kode baru.'
            : `Kode OTP salah. Sisa percobaan: ${otpRow.max_attempts - nextAttempts}.`,
        },
        400
      );
    }

    // OTP BENAR: tandai sekali pakai & perbarui password admin
    await admin
      .from('otp_codes')
      .update({ consumed_at: new Date().toISOString() })
      .eq('id', otpRow.id);

    const { error: updErr } = await admin.auth.admin.updateUserById(profile.user_id, {
      password: newPassword,
    });
    if (updErr) {
      throw updErr;
    }

    // Reset status kunci akun bila sebelumnya terkunci
    await admin
      .from('profiles')
      .update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() })
      .eq('user_id', profile.user_id);

    await writeAuditLog(req, {
      actorId: profile.user_id,
      actorUsername: profile.username,
      action: 'password_reset_otp',
      detail: 'Password admin berhasil direset melalui verifikasi OTP email.',
    });

    await sendSecurityAlertEmail(
      `Password akun admin "${profile.username}" baru saja direset menggunakan kode OTP email.`,
      getApproxLocation(req)
    );

    return jsonResponse(req, {
      ok: true,
      message: 'Password berhasil diperbarui. Silakan masuk dengan password baru Anda.',
      usernameHint: maskUsername(profile.username),
    });
  } catch (err) {
    console.error('verify-otp error:', err);
    return jsonResponse(req, { error: 'Gagal memverifikasi kode OTP.' }, 500);
  }
});
