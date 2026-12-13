/**
 * Edge Function: send-test-email
 * ------------------------------
 * Khusus admin terautentikasi. Mengirim email uji coba menggunakan kredensial
 * terenkripsi di server dan mengembalikan hasil berhasil/gagal beserta alasan singkat
 * tanpa pernah membocorkan API key atau password.
 */

import { handleOptions, jsonResponse } from '../_shared/cors.ts';
import { requireAdminAuth, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { isValidEmail, sendConfiguredEmail } from '../_shared/mailer.ts';

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  const authAdmin = await requireAdminAuth(req);
  if (!authAdmin) {
    return jsonResponse(req, { error: 'Akses ditolak. Login admin diperlukan.' }, 401);
  }

  try {
    const body = await req.json();
    const to = String(body?.to || '').trim().toLowerCase();
    if (!isValidEmail(to)) {
      return jsonResponse(req, { error: 'Alamat email tujuan tes tidak valid.' }, 400);
    }

    const waktu = new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) + ' WIB';
    const res = await sendConfiguredEmail({
      to,
      subject: '[PT Izbiken Matahari Abadi] Email Uji Coba Pengaturan Sistem',
      html: `<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;">
        <h2>Uji Coba Pengiriman Email Berhasil</h2>
        <p>Halo Admin <strong>PT Izbiken Matahari Abadi</strong>,</p>
        <p>Email ini membuktikan bahwa pengaturan penyedia email dan kredensial terenkripsi Anda berfungsi dengan baik.</p>
        <p style="font-size:12px;color:#64748B;">Dikirim pada: ${waktu}</p>
      </div>`,
      purpose: 'test_email',
    });

    await writeAuditLog(req, {
      actorId: authAdmin.userId,
      actorUsername: authAdmin.username,
      action: res.ok ? 'test_email_sent' : 'test_email_failed',
      detail: `Email tes ke ${to}: ${res.reason}`,
    });

    if (!res.ok) {
      return jsonResponse(req, { ok: false, error: res.reason }, 502);
    }
    return jsonResponse(req, { ok: true, message: 'Email tes berhasil dikirim! Periksa kotak masuk atau folder spam.' });
  } catch (err) {
    console.error('send-test-email error:', err);
    return jsonResponse(req, { ok: false, error: 'Gagal memproses pengiriman email tes.' }, 500);
  }
});
