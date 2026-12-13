/**
 * Edge Function: save-mail-settings
 * ---------------------------------
 * Khusus admin terautentikasi (JWT diverifikasi server).
 * - GET: mengembalikan konfigurasi pengirim & aturan OTP dengan kredensial TERSAMAR (contoh ••••a9f2).
 *        Kredensial asli TIDAK PERNAH dikirim balik ke browser.
 * - POST: memvalidasi kesesuaian pengirim & penyedia, mengenkripsi API key / SMTP password
 *         dengan AES-256-GCM (APP_MASTER_SECRET), dan menyimpan ke tabel mail_settings.
 */

import { handleOptions, jsonResponse } from '../_shared/cors.ts';
import { getAdminClient, requireAdminAuth, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { encryptSecret, maskSecret } from '../_shared/crypto.ts';
import { validateSenderPolicy } from '../_shared/mailer.ts';

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const authAdmin = await requireAdminAuth(req);
  if (!authAdmin) {
    return jsonResponse(req, { error: 'Akses ditolak. Login admin diperlukan.' }, 401);
  }

  const admin = getAdminClient();

  if (req.method === 'GET') {
    const { data } = await admin
      .from('mail_settings')
      .select(
        'provider, from_name, from_email, smtp_host, smtp_port, smtp_secure, smtp_user, secret_masked, otp_expiry_minutes, otp_max_attempts, otp_resend_cooldown_sec, otp_change_wait_hours, updated_at'
      )
      .eq('id', 1)
      .maybeSingle();

    return jsonResponse(req, {
      ok: true,
      settings: data || {
        provider: 'resend',
        from_name: 'PT Izbiken Matahari Abadi',
        from_email: '',
        smtp_host: '',
        smtp_port: 587,
        smtp_secure: false,
        smtp_user: '',
        secret_masked: '',
        otp_expiry_minutes: 10,
        otp_max_attempts: 5,
        otp_resend_cooldown_sec: 60,
        otp_change_wait_hours: 24,
      },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const provider = ['resend', 'brevo', 'smtp', 'gmail_smtp'].includes(body?.provider)
      ? body.provider
      : 'resend';
    const from_name = String(body?.from_name || 'PT Izbiken Matahari Abadi').trim().slice(0, 120);
    const from_email = String(body?.from_email || '').trim().toLowerCase();
    const smtp_host = provider === 'gmail_smtp' ? 'smtp.gmail.com' : String(body?.smtp_host || '').trim();
    const smtp_port = provider === 'gmail_smtp' ? 465 : Math.min(65535, Math.max(1, Number(body?.smtp_port) || 587));
    const smtp_secure = provider === 'gmail_smtp' ? true : Boolean(body?.smtp_secure);
    const smtp_user = String(body?.smtp_user || '').trim();
    const newSecret = String(body?.secret || '').trim();

    // Validasi ketat kebijakan alamat pengirim
    const policy = validateSenderPolicy({ provider, from_email, smtp_host, smtp_user });
    if (!policy.ok) {
      return jsonResponse(req, { error: policy.error }, 400);
    }

    // Batas aman aturan OTP
    const otp_expiry_minutes = Math.min(15, Math.max(5, Number(body?.otp_expiry_minutes) || 10));
    const otp_max_attempts = Math.min(10, Math.max(3, Number(body?.otp_max_attempts) || 5));
    const otp_resend_cooldown_sec = Math.min(300, Math.max(30, Number(body?.otp_resend_cooldown_sec) || 60));
    const otp_change_wait_hours = Number(body?.otp_change_wait_hours) === 0 ? 0 : 24;

    // Ambil kredensial lama bila admin tidak sedang mengganti kredensial
    const { data: existing } = await admin
      .from('mail_settings')
      .select('encrypted_secret, secret_iv, secret_masked')
      .eq('id', 1)
      .maybeSingle();

    let encrypted_secret = existing?.encrypted_secret || '';
    let secret_iv = existing?.secret_iv || '';
    let secret_masked = existing?.secret_masked || '';

    if (newSecret) {
      const encRes = await encryptSecret(newSecret);
      encrypted_secret = encRes.ciphertext;
      secret_iv = encRes.iv;
      secret_masked = maskSecret(newSecret);
    } else if (!encrypted_secret) {
      return jsonResponse(
        req,
        { error: 'Kredensial (API Key / App Password / Password SMTP) wajib diisi pada pengaturan awal.' },
        400
      );
    }

    const { error: upsertErr } = await admin.from('mail_settings').upsert({
      id: 1,
      provider,
      from_name,
      from_email,
      smtp_host,
      smtp_port,
      smtp_secure,
      smtp_user,
      encrypted_secret,
      secret_iv,
      secret_masked,
      otp_expiry_minutes,
      otp_max_attempts,
      otp_resend_cooldown_sec,
      otp_change_wait_hours,
      updated_by: authAdmin.userId,
      updated_at: new Date().toISOString(),
    });

    if (upsertErr) throw upsertErr;

    await writeAuditLog(req, {
      actorId: authAdmin.userId,
      actorUsername: authAdmin.username,
      action: 'mail_settings_updated',
      detail: `Pengaturan pengirim email diperbarui (penyedia: ${provider}, pengirim: ${from_email}).`,
    });

    return jsonResponse(req, {
      ok: true,
      message: 'Pengaturan email berhasil disimpan secara terenkripsi.',
      secret_masked,
    });
  } catch (err) {
    console.error('save-mail-settings error:', err);
    return jsonResponse(req, { error: 'Gagal menyimpan pengaturan email.' }, 500);
  }
});
