/**
 * Mesin Pengirim Email Multi-Penyedia (Server-Side) — PT Izbiken Matahari Abadi
 * Mendukung 4 penyedia:
 * - Resend API (HTTPS)
 * - Brevo API (HTTPS)
 * - Gmail SMTP dengan App Password (smtp.gmail.com:465 TLS)
 * - SMTP Umum (STARTTLS / SSL via nodemailer)
 *
 * Fitur keamanan:
 * - Kredensial didekripsi hanya di memori server saat mengirim, tidak pernah dikirim balik ke browser.
 * - Validasi ketat alamat pengirim agar sesuai izin penyedia (anti-spoofing).
 * - Sanitasi dasar HTML templat & pencatatan otomatis ke tabel email_log (penerima disamarkan).
 */

import nodemailer from 'npm:nodemailer@6.9.16';
import { getAdminClient } from './supabaseAdmin.ts';
import { decryptSecret, maskEmail } from './crypto.ts';

export interface MailSettingsRow {
  provider: 'resend' | 'brevo' | 'smtp' | 'gmail_smtp';
  from_name: string;
  from_email: string;
  smtp_host: string;
  smtp_port: number;
  smtp_secure: boolean;
  smtp_user: string;
  encrypted_secret: string;
  secret_iv: string;
  secret_masked: string;
  otp_expiry_minutes: number;
  otp_max_attempts: number;
  otp_resend_cooldown_sec: number;
  otp_change_wait_hours: number;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(String(email || '').trim());
}

/**
 * Validasi kesesuaian pengirim & penyedia tanpa jalan pintas memalsukan pengirim.
 */
export function validateSenderPolicy(cfg: {
  provider: string;
  from_email: string;
  smtp_host?: string;
  smtp_user?: string;
}): { ok: boolean; error?: string } {
  const fromEmail = String(cfg.from_email || '').trim().toLowerCase();
  if (!isValidEmail(fromEmail)) {
    return { ok: false, error: 'Alamat email pengirim tidak valid.' };
  }

  if (cfg.provider === 'gmail_smtp') {
    const smtpUser = String(cfg.smtp_user || '').trim().toLowerCase();
    if (!isValidEmail(smtpUser)) {
      return { ok: false, error: 'Akun Gmail (SMTP User) wajib diisi dengan alamat email yang valid.' };
    }
    if (fromEmail !== smtpUser) {
      return {
        ok: false,
        error:
          'Untuk Gmail SMTP, alamat email pengirim WAJIB sama persis dengan akun Gmail (SMTP User). Tidak diperbolehkan memalsukan alamat pengirim.',
      };
    }
  }

  if (cfg.provider === 'smtp') {
    if (!String(cfg.smtp_host || '').trim()) {
      return { ok: false, error: 'Host SMTP wajib diisi untuk penyedia SMTP umum.' };
    }
    if (!String(cfg.smtp_user || '').trim()) {
      return { ok: false, error: 'Username SMTP wajib diisi.' };
    }
  }

  if (cfg.provider === 'resend' || cfg.provider === 'brevo') {
    const freeDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];
    const domain = fromEmail.split('@')[1] || '';
    if (cfg.provider === 'resend' && freeDomains.includes(domain)) {
      return {
        ok: false,
        error:
          'Resend mewajibkan alamat pengirim menggunakan domain sendiri yang sudah diverifikasi DNS (SPF/DKIM), bukan alamat gratis seperti gmail.com.',
      };
    }
  }

  return { ok: true };
}

/**
 * Sanitasi HTML templat sisi server (menghapus tag berbahaya & event handler).
 */
export function sanitizeServerEmailHtml(html: string): string {
  return String(html || '')
    .replace(/<\s*(script|iframe|object|embed|style|form|input)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
    .replace(/<\s*(script|iframe|object|embed|link|meta)[^>]*\/?>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, '');
}

/**
 * Mengganti variabel templat email: {kode}, {nama_perusahaan}, {berlaku_menit}, {waktu}, {perkiraan_lokasi}.
 */
export function renderEmailTemplate(
  template: { subject: string; body_html: string },
  vars: Record<string, string | number>
): { subject: string; html: string } {
  const map: Record<string, string> = {
    '{kode}': String(vars.kode ?? ''),
    '{nama_perusahaan}': String(vars.nama_perusahaan ?? 'PT Izbiken Matahari Abadi'),
    '{berlaku_menit}': String(vars.berlaku_menit ?? '10'),
    '{waktu}': String(vars.waktu ?? new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB'),
    '{perkiraan_lokasi}': String(vars.perkiraan_lokasi ?? 'Tidak diketahui'),
  };

  let subject = template.subject;
  let html = template.body_html;
  for (const [token, value] of Object.entries(map)) {
    subject = subject.split(token).join(value);
    html = html.split(token).join(value);
  }
  return { subject, html: sanitizeServerEmailHtml(html) };
}

export async function getMailSettings(): Promise<MailSettingsRow | null> {
  const admin = getAdminClient();
  const { data } = await admin.from('mail_settings').select('*').eq('id', 1).maybeSingle();
  return (data as MailSettingsRow) || null;
}

export async function getEmailTemplate(purpose: 'otp_recovery' | 'security_alert' | 'contact_form') {
  const admin = getAdminClient();
  const { data } = await admin
    .from('email_templates')
    .select('subject, body_html')
    .eq('purpose', purpose)
    .maybeSingle();

  if (data) return data;
  return {
    subject: '[{nama_perusahaan}] Notifikasi Sistem',
    body_html: '<p>{kode}</p><p>Waktu: {waktu}</p>',
  };
}

/**
 * Mengambil seluruh penerima aktif (sudah diverifikasi & melewati masa tunggu active_after).
 */
export async function getActiveRecipients(
  purpose: 'otp_recovery' | 'security_alert' | 'contact_form'
): Promise<string[]> {
  const admin = getAdminClient();
  const nowIso = new Date().toISOString();
  const { data } = await admin
    .from('mail_recipients')
    .select('email')
    .eq('purpose', purpose)
    .eq('verified', true)
    .lte('active_after', nowIso);

  return (data || []).map((r: { email: string }) => r.email);
}

async function logEmailDelivery(purpose: string, toEmail: string, status: 'sent' | 'failed', reason = '') {
  try {
    const admin = getAdminClient();
    await admin.from('email_log').insert({
      purpose,
      recipient_masked: maskEmail(toEmail),
      status,
      reason: reason.slice(0, 240),
    });
  } catch (err) {
    console.error('Gagal menulis email_log:', err);
  }
}

/**
 * Mengirim satu email menggunakan penyedia yang dikonfigurasi di mail_settings (terenkripsi).
 */
export async function sendConfiguredEmail(params: {
  to: string;
  subject: string;
  html: string;
  purpose: string;
}): Promise<{ ok: boolean; reason: string }> {
  const settings = await getMailSettings();
  if (!settings || !settings.from_email || !settings.encrypted_secret) {
    const reason = 'Pengaturan email pengirim belum lengkap. Lengkapi di Mode Admin → Email.';
    await logEmailDelivery(params.purpose, params.to, 'failed', reason);
    return { ok: false, reason };
  }

  const senderCheck = validateSenderPolicy(settings);
  if (!senderCheck.ok) {
    await logEmailDelivery(params.purpose, params.to, 'failed', senderCheck.error || 'Pengirim tidak valid');
    return { ok: false, reason: senderCheck.error || 'Alamat pengirim tidak sesuai kebijakan penyedia.' };
  }

  let secret = '';
  try {
    secret = await decryptSecret(settings.encrypted_secret, settings.secret_iv);
  } catch {
    const reason = 'Gagal mendekripsi kredensial email (periksa APP_MASTER_SECRET di server).';
    await logEmailDelivery(params.purpose, params.to, 'failed', reason);
    return { ok: false, reason };
  }

  const fromHeader = settings.from_name
    ? `"${settings.from_name.replace(/"/g, '')}" <${settings.from_email}>`
    : settings.from_email;

  try {
    if (settings.provider === 'resend') {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${secret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromHeader,
          to: [params.to],
          subject: params.subject,
          html: params.html,
        }),
      });
      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        const reason = `Resend menolak (${resp.status}): ${errJson?.message || 'Periksa API key atau verifikasi domain.'}`;
        await logEmailDelivery(params.purpose, params.to, 'failed', reason);
        return { ok: false, reason };
      }
    } else if (settings.provider === 'brevo') {
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': secret,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: settings.from_name || 'PT Izbiken Matahari Abadi', email: settings.from_email },
          to: [{ email: params.to }],
          subject: params.subject,
          htmlContent: params.html,
        }),
      });
      if (!resp.ok) {
        const errJson = await resp.json().catch(() => ({}));
        const reason = `Brevo menolak (${resp.status}): ${errJson?.message || 'Periksa API key atau verifikasi pengirim.'}`;
        await logEmailDelivery(params.purpose, params.to, 'failed', reason);
        return { ok: false, reason };
      }
    } else {
      // SMTP Umum atau Gmail SMTP (App Password)
      const isGmail = settings.provider === 'gmail_smtp';
      const host = isGmail ? 'smtp.gmail.com' : settings.smtp_host;
      const port = isGmail ? 465 : Number(settings.smtp_port) || 587;
      const secure = isGmail ? true : Boolean(settings.smtp_secure || port === 465);

      const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
          user: settings.smtp_user,
          pass: secret,
        },
        connectionTimeout: 12000,
        greetingTimeout: 12000,
      });

      await transporter.sendMail({
        from: fromHeader,
        to: params.to,
        subject: params.subject,
        html: params.html,
      });
    }

    await logEmailDelivery(params.purpose, params.to, 'sent', 'Terkirim');
    return { ok: true, reason: 'Email berhasil dikirim.' };
  } catch (err) {
    // Jangan pernah membocorkan secret/password dalam pesan error
    const rawMsg = err instanceof Error ? err.message : 'Koneksi ke penyedia email gagal.';
    const safeReason = rawMsg.replaceAll(secret, '••••').slice(0, 180);
    await logEmailDelivery(params.purpose, params.to, 'failed', safeReason);
    return { ok: false, reason: `Gagal mengirim email: ${safeReason}` };
  }
}

/**
 * Mengirim notifikasi keamanan ke seluruh penerima 'security_alert' terverifikasi.
 */
export async function sendSecurityAlertEmail(eventSummary: string, approxLocation: string): Promise<void> {
  const recipients = await getActiveRecipients('security_alert');
  if (!recipients.length) return;
  const tpl = await getEmailTemplate('security_alert');
  const rendered = renderEmailTemplate(tpl, {
    kode: eventSummary,
    perkiraan_lokasi: approxLocation,
  });
  for (const email of recipients) {
    await sendConfiguredEmail({
      to: email,
      subject: rendered.subject,
      html: rendered.html,
      purpose: 'security_alert',
    });
  }
}
