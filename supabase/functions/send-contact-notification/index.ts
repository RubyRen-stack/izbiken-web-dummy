/**
 * Edge Function: send-contact-notification
 * ----------------------------------------
 * Endpoint publik untuk Form Kontak website:
 * - Honeypot anti-bot (`website_url`)
 * - Batas kirim per IP (maks 5 pesan per jam via SHA-256 IP hash)
 * - Menyimpan pesan ke tabel `contact_messages` agar bisa dibaca di panel admin
 * - Mengirim notifikasi email ke seluruh penerima kategori `contact_form` yang terverifikasi
 */

import { handleOptions, jsonResponse, getClientIp, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient } from '../_shared/supabaseAdmin.ts';
import { sha256Hex } from '../_shared/crypto.ts';
import {
  getEmailTemplate,
  getActiveRecipients,
  renderEmailTemplate,
  sendConfiguredEmail,
} from '../_shared/mailer.ts';

const MAX_MESSAGES_PER_HOUR_PER_IP = 5;

function escapeHtmlBasic(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();

    // Cek honeypot tersembunyi (jika terisi bot, balas sukses diam-diam tanpa simpan)
    if (String(body?.website_url || '').trim() !== '') {
      return jsonResponse(req, { ok: true, message: 'Terima kasih, pesan Anda telah diterima.' });
    }

    const name = String(body?.name || '').trim().slice(0, 120);
    const contact = String(body?.contact || '').trim().slice(0, 160);
    const subject = String(body?.subject || '(Tanpa subjek)').trim().slice(0, 160);
    const message = String(body?.message || '').trim().slice(0, 2000);

    if (!name || !contact || !message) {
      return jsonResponse(req, { error: 'Nama, kontak, dan pesan wajib diisi.' }, 400);
    }

    const admin = getAdminClient();
    const ipHash = await sha256Hex(getClientIp(req));
    const oneHourAgo = new Date(Date.now() - 3600_000).toISOString();

    // Batas kirim per IP
    const { count } = await admin
      .from('contact_messages')
      .select('id', { count: 'exact', head: true })
      .eq('ip_hash', ipHash)
      .gte('created_at', oneHourAgo);

    if ((count || 0) >= MAX_MESSAGES_PER_HOUR_PER_IP) {
      return jsonResponse(
        req,
        { error: 'Terlalu banyak pesan dikirim dalam 1 jam terakhir. Silakan coba lagi nanti atau hubungi WhatsApp kami.' },
        429
      );
    }

    // Simpan ke database untuk dibaca di panel admin
    const { error: insErr } = await admin.from('contact_messages').insert({
      name,
      contact,
      subject,
      message,
      ip_hash: ipHash,
    });
    if (insErr) throw insErr;

    // Kirim notifikasi email ke seluruh penerima 'contact_form' yang sudah terverifikasi
    const recipients = await getActiveRecipients('contact_form');
    if (recipients.length > 0) {
      const tpl = await getEmailTemplate('contact_form');
      const summaryHtml = `
        <p><strong>Nama:</strong> ${escapeHtmlBasic(name)}</p>
        <p><strong>Kontak:</strong> ${escapeHtmlBasic(contact)}</p>
        <p><strong>Subjek:</strong> ${escapeHtmlBasic(subject)}</p>
        <p><strong>Pesan:</strong><br>${escapeHtmlBasic(message).replace(/\n/g, '<br>')}</p>
      `;
      const rendered = renderEmailTemplate(tpl, {
        kode: summaryHtml,
        perkiraan_lokasi: getApproxLocation(req),
      });

      for (const email of recipients) {
        await sendConfiguredEmail({
          to: email,
          subject: rendered.subject,
          html: rendered.html,
          purpose: 'contact_form',
        });
      }
    }

    return jsonResponse(req, {
      ok: true,
      message: 'Terima kasih! Pesan Anda telah diterima oleh tim PT Izbiken Matahari Abadi.',
    });
  } catch (err) {
    console.error('send-contact-notification error:', err);
    return jsonResponse(req, { error: 'Gagal mengirim pesan. Silakan hubungi WhatsApp 0857-1727-4020.' }, 500);
  }
});
