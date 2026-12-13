/**
 * SUPABASE ADAPTER (PRODUKSI) — PT IZBIKEN MATAHARI ABADI
 * --------------------------------------------------------
 * - HANYA memakai SUPABASE_URL dan SUPABASE_ANON_KEY (kunci publik) dari CONFIG.
 * - TIDAK PERNAH menyimpan service_role key atau rahasia SMTP/API email di browser.
 * - Seluruh operasi sensitif (login username, OTP email, pengaturan email terenkripsi,
 *   verifikasi penerima, pengiriman email tes, form kontak rate-limited) melalui Edge Functions.
 */

import { createDefaultSiteContent } from './defaultContent.js';

const SESSION_IDLE_KEY = 'izbiken_sb_last_activity';
const CREDS_CUSTOMIZED_KEY = 'izbiken_sb_creds_customized';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 menit tidak aktif
const MAX_HISTORY_VERSIONS = 10;

export const DEFAULT_EMAIL_TEMPLATES = {
  otp_recovery: {
    subject: '[{nama_perusahaan}] Kode OTP Pemulihan Akun Admin',
    body_html:
      '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Kode Verifikasi OTP</h2><p>Halo Admin <strong>{nama_perusahaan}</strong>,</p><p>Gunakan kode OTP berikut untuk melanjutkan proses pemulihan atau verifikasi keamanan:</p><p style="font-size:28px;font-weight:800;letter-spacing:6px;color:#F26B1D;background:#F7F8FA;padding:14px 20px;border-radius:10px;display:inline-block;">{kode}</p><p>Kode berlaku selama <strong>{berlaku_menit} menit</strong> dan hanya dapat dipakai satu kali.</p><p style="font-size:12px;color:#64748B;">Waktu permintaan: {waktu} | Perkiraan lokasi/IP: {perkiraan_lokasi}.</p></div>',
  },
  security_alert: {
    subject: '[{nama_perusahaan}] Pemberitahuan Keamanan Akun Admin',
    body_html:
      '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Pemberitahuan Keamanan</h2><p>Terdapat aktivitas penting pada akun admin <strong>{nama_perusahaan}</strong>:</p><p style="padding:12px 16px;background:#FEF2F2;border-left:4px solid #D9363E;border-radius:6px;">{kode}</p><p>Waktu: <strong>{waktu}</strong><br>Perkiraan lokasi/IP: <strong>{perkiraan_lokasi}</strong></p></div>',
  },
  contact_form: {
    subject: '[{nama_perusahaan}] Pesan Baru dari Form Kontak Website',
    body_html:
      '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Pesan Baru Website</h2><p>Ada pesan baru masuk melalui formulir kontak <strong>{nama_perusahaan}</strong> pada {waktu}:</p><div style="padding:14px 16px;background:#F7F8FA;border-radius:8px;border:1px solid #E2E8F0;">{kode}</div><p style="font-size:12px;color:#64748B;">Perkiraan lokasi/IP pengirim: {perkiraan_lokasi}.</p></div>',
  },
};

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export class SupabaseAdapter {
  constructor({ url, anonKey }) {
    this.mode = 'supabase';
    this.isDemo = false;
    this.url = url.replace(/\/$/, '');
    this.anonKey = anonKey;
    this.client = window.supabase.createClient(this.url, this.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    this.mediaUrlCache = new Map();
  }

  /**
   * Memanggil Supabase Edge Function dengan header anon key & Bearer token sesi (jika ada).
   */
  async invokeFunction(fnName, { method = 'POST', body = undefined } = {}) {
    const { data: sessData } = await this.client.auth.getSession();
    const token = sessData?.session?.access_token;

    const headers = {
      apikey: this.anonKey,
      'Content-Type': 'application/json',
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const resp = await fetch(`${this.url}/functions/v1/${fnName}`, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body || {}),
    });

    const json = await resp.json().catch(() => ({}));
    return { status: resp.status, ok: resp.ok && json.ok !== false, data: json };
  }

  // ==================== AUTENTIKASI & AKUN ADMIN ====================

  /**
   * Mengecek cepat apakah tabel `site_content` sudah dibuat di proyek Supabase.
   * Jika belum (404 PGRST205), aplikasi bisa fallback sementara ke LocalAdapter agar admin tidak terkunci.
   */
  async checkBackendReady() {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 1500) : null;
    try {
      const resp = await fetch(`${this.url}/rest/v1/site_content?select=id&limit=1`, {
        headers: { apikey: this.anonKey },
        signal: controller?.signal,
      });
      return resp.ok;
    } catch {
      return false;
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  async getLoginHint() {
    if (localStorage.getItem(CREDS_CUSTOMIZED_KEY) === '1') {
      return { show: false };
    }
    return {
      show: true,
      mode: 'supabase',
      username: 'admin_izbiken',
    };
  }

  async login(username, password) {
    const res = await this.invokeFunction('lookup-username', {
      method: 'POST',
      body: { username, password },
    });
    if (res.status === 404) {
      return {
        ok: false,
        error:
          'Edge Function "lookup-username" belum di-deploy di Supabase Anda. Selesaikan langkah deploy di docs/PANDUAN-SUPABASE-EMAIL.md atau kosongkan sementara SUPABASE_URL di js/config.js untuk Mode Demo.',
      };
    }
    if (!res.ok || !res.data?.access_token) {
      return { ok: false, error: res.data?.error || 'Username atau password salah.' };
    }

    const { error } = await this.client.auth.setSession({
      access_token: res.data.access_token,
      refresh_token: res.data.refresh_token,
    });
    if (error) {
      return { ok: false, error: 'Gagal menyimpan sesi login.' };
    }

    this.touchSession();
    return {
      ok: true,
      session: { username: res.data.username, loggedInAt: Date.now() },
    };
  }

  async logout() {
    localStorage.removeItem(SESSION_IDLE_KEY);
    await this.client.auth.signOut();
  }

  async getSession() {
    const { data } = await this.client.auth.getSession();
    if (!data?.session) return null;

    const lastAct = Number(localStorage.getItem(SESSION_IDLE_KEY) || 0);
    if (lastAct && Date.now() - lastAct > SESSION_TIMEOUT_MS) {
      await this.logout();
      return null;
    }

    const { data: prof } = await this.client
      .from('profiles')
      .select('username, role')
      .eq('user_id', data.session.user.id)
      .maybeSingle();

    if (!prof || prof.role !== 'admin') return null;
    return { username: prof.username, userId: data.session.user.id };
  }

  touchSession() {
    localStorage.setItem(SESSION_IDLE_KEY, String(Date.now()));
  }

  async getAccountInfo() {
    const { data: sess } = await this.client.auth.getSession();
    if (!sess?.session) return null;
    const { data: prof } = await this.client
      .from('profiles')
      .select('username, email, face_recovery_enabled, updated_at')
      .eq('user_id', sess.session.user.id)
      .maybeSingle();
    return {
      username: prof?.username || '',
      recoveryEmail: prof?.email || '',
      faceRecoveryEnabled: Boolean(prof?.face_recovery_enabled),
      updatedAt: prof?.updated_at || '',
    };
  }

  async updateDemoAccount({ currentPassword, newUsername, newPassword }) {
    const { data: sess } = await this.client.auth.getSession();
    const user = sess?.session?.user;
    if (!user) return { ok: false, error: 'Sesi tidak aktif.' };

    // Verifikasi ulang password saat ini
    const { error: reAuthErr } = await this.client.auth.signInWithPassword({
      email: user.email,
      password: currentPassword,
    });
    if (reAuthErr) {
      return { ok: false, error: 'Password saat ini tidak cocok.' };
    }

    if (newUsername && newUsername.trim().length >= 3) {
      const { error: pErr } = await this.client
        .from('profiles')
        .update({ username: newUsername.trim(), updated_at: new Date().toISOString() })
        .eq('user_id', user.id);
      if (pErr) return { ok: false, error: 'Username sudah dipakai atau tidak valid.' };
      localStorage.setItem(CREDS_CUSTOMIZED_KEY, '1');
    }

    if (newPassword && newPassword.length >= 8) {
      const { error: uErr } = await this.client.auth.updateUser({ password: newPassword });
      if (uErr) return { ok: false, error: uErr.message };
      localStorage.setItem(CREDS_CUSTOMIZED_KEY, '1');
    }

    await this.addAuditLog('account_updated', 'Pengaturan akun admin diperbarui.');
    return { ok: true };
  }

  async addAuditLog(action, detail) {
    const sess = await this.getSession();
    await this.client.from('audit_log').insert({
      actor_id: sess?.userId || null,
      actor_username: sess?.username || null,
      action,
      detail,
    });
  }

  async getAuditLogs() {
    const { data } = await this.client
      .from('audit_log')
      .select('id, created_at, action, detail, actor_username, ip_address')
      .order('created_at', { ascending: false })
      .limit(50);

    return (data || []).map((row) => ({
      id: row.id,
      timestamp: row.created_at,
      action: row.action,
      detail: `${row.detail}${row.ip_address ? ` [${row.ip_address}]` : ''}`,
    }));
  }

  // ==================== KONTEN SITUS (DRAFT, TERBITAN, RIWAYAT 10 VERSI) ====================

  async getPublished() {
    const { data } = await this.client
      .from('site_content')
      .select('content')
      .eq('status', 'published')
      .eq('is_current', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return data?.content ? deepClone(data.content) : createDefaultSiteContent();
  }

  async getDraft() {
    const { data } = await this.client
      .from('site_content')
      .select('content')
      .eq('status', 'draft')
      .eq('is_current', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data?.content) return deepClone(data.content);
    return deepClone(await this.getPublished());
  }

  async saveDraft(content) {
    const copy = deepClone(content);
    copy.updatedAt = new Date().toISOString();
    const sess = await this.getSession();

    const { data: existing } = await this.client
      .from('site_content')
      .select('id')
      .eq('status', 'draft')
      .eq('is_current', true)
      .maybeSingle();

    if (existing?.id) {
      await this.client
        .from('site_content')
        .update({ content: copy, updated_by: sess?.userId || null, updated_at: copy.updatedAt })
        .eq('id', existing.id);
    } else {
      await this.client.from('site_content').insert({
        status: 'draft',
        is_current: true,
        version_note: 'Draft aktif',
        content: copy,
        updated_by: sess?.userId || null,
      });
    }
    return copy;
  }

  async hasUnpublishedChanges() {
    const [draft, pub] = await Promise.all([this.getDraft(), this.getPublished()]);
    draft.updatedAt = '';
    pub.updatedAt = '';
    return JSON.stringify(draft) !== JSON.stringify(pub);
  }

  async publish(content, note = 'Terbitan manual') {
    const copy = deepClone(content);
    copy.updatedAt = new Date().toISOString();
    const sess = await this.getSession();

    // Ubah terbitan lama menjadi riwayat (history)
    await this.client
      .from('site_content')
      .update({ status: 'history', is_current: false })
      .eq('status', 'published')
      .eq('is_current', true);

    // Simpan terbitan aktif baru
    await this.client.from('site_content').insert({
      status: 'published',
      is_current: true,
      version_note: note,
      content: copy,
      updated_by: sess?.userId || null,
      updated_at: copy.updatedAt,
    });

    // Sinkronkan draft
    await this.saveDraft(copy);

    // Pangkas riwayat agar maksimal 10 versi terakhir
    const { data: oldVersions } = await this.client
      .from('site_content')
      .select('id')
      .in('status', ['published', 'history'])
      .order('created_at', { ascending: false })
      .range(MAX_HISTORY_VERSIONS, 100);

    if (oldVersions?.length) {
      await this.client
        .from('site_content')
        .delete()
        .in(
          'id',
          oldVersions.map((v) => v.id)
        );
    }

    await this.addAuditLog('publish', `Konten situs diterbitkan (${note}).`);
    return copy;
  }

  async getHistory() {
    const { data } = await this.client
      .from('site_content')
      .select('id, created_at, version_note, content')
      .in('status', ['published', 'history'])
      .order('created_at', { ascending: false })
      .limit(MAX_HISTORY_VERSIONS);

    return (data || []).map((v) => ({
      id: v.id,
      publishedAt: v.created_at,
      note: v.version_note || 'Terbitan',
      content: v.content,
    }));
  }

  async restoreVersion(versionId) {
    const { data } = await this.client
      .from('site_content')
      .select('content, created_at')
      .eq('id', versionId)
      .maybeSingle();
    if (!data?.content) return null;
    const restored = deepClone(data.content);
    await this.saveDraft(restored);
    await this.addAuditLog('restore_version', `Mengembalikan draft dari versi ${data.created_at}.`);
    return restored;
  }

  async resetToDefault() {
    const def = createDefaultSiteContent();
    await this.saveDraft(def);
    await this.addAuditLog('reset_default', 'Draft direset ke konten bawaan.');
    return def;
  }

  // ==================== MEDIA (SUPABASE STORAGE BUCKET 'site-media') ====================

  async saveMedia({ blob, name, mimeType, kind = 'image', width = 0, height = 0 }) {
    const sess = await this.getSession();
    const safeName = String(name || 'file').replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${kind}/${Date.now()}_${safeName}`;

    const { error: upErr } = await this.client.storage
      .from('site-media')
      .upload(storagePath, blob, {
        contentType: mimeType || blob.type || 'application/octet-stream',
        upsert: false,
      });
    if (upErr) throw new Error('Gagal mengunggah ke Storage: ' + upErr.message);

    const { data: pubData } = this.client.storage.from('site-media').getPublicUrl(storagePath);
    const publicUrl = pubData?.publicUrl || '';

    const { data: rec, error: dbErr } = await this.client
      .from('media')
      .insert({
        storage_path: storagePath,
        public_url: publicUrl,
        name: safeName,
        mime_type: mimeType || blob.type || 'application/octet-stream',
        kind,
        size_bytes: blob.size,
        width,
        height,
        uploaded_by: sess?.userId || null,
      })
      .select('*')
      .single();

    if (dbErr) throw new Error('Gagal menyimpan metadata media: ' + dbErr.message);

    this.mediaUrlCache.set(rec.id, publicUrl);
    return {
      id: rec.id,
      name: rec.name,
      mimeType: rec.mime_type,
      kind: rec.kind,
      size: rec.size_bytes,
      width: rec.width,
      height: rec.height,
      url: publicUrl,
      createdAt: rec.created_at,
    };
  }

  async listMedia() {
    const { data } = await this.client
      .from('media')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);

    return (data || []).map((rec) => {
      this.mediaUrlCache.set(rec.id, rec.public_url);
      return {
        id: rec.id,
        name: rec.name,
        mimeType: rec.mime_type,
        kind: rec.kind,
        size: rec.size_bytes,
        width: rec.width,
        height: rec.height,
        url: rec.public_url,
        createdAt: rec.created_at,
      };
    });
  }

  async resolveMediaUrl(mediaId, fallbackSrc = '') {
    if (!mediaId) return fallbackSrc || '';
    if (this.mediaUrlCache.has(mediaId)) return this.mediaUrlCache.get(mediaId);
    const { data } = await this.client
      .from('media')
      .select('public_url')
      .eq('id', mediaId)
      .maybeSingle();
    if (data?.public_url) {
      this.mediaUrlCache.set(mediaId, data.public_url);
      return data.public_url;
    }
    return fallbackSrc || '';
  }

  async getMediaBlob(mediaId) {
    const url = await this.resolveMediaUrl(mediaId);
    if (!url) return null;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return { id: mediaId, blob, mimeType: blob.type, kind: url.endsWith('.glb') ? 'glb' : 'image' };
  }

  async deleteMedia(mediaId) {
    const { data } = await this.client.from('media').select('storage_path').eq('id', mediaId).maybeSingle();
    if (data?.storage_path) {
      await this.client.storage.from('site-media').remove([data.storage_path]);
    }
    await this.client.from('media').delete().eq('id', mediaId);
    this.mediaUrlCache.delete(mediaId);
    return true;
  }

  // ==================== FORM KONTAK (RATE-LIMITED EDGE FUNCTION) ====================

  async saveContactMessage(payload) {
    const res = await this.invokeFunction('send-contact-notification', {
      method: 'POST',
      body: payload,
    });
    if (!res.ok) {
      return { ok: false, message: res.data?.error || 'Gagal mengirim pesan.' };
    }
    return { ok: true, message: res.data?.message || 'Pesan berhasil dikirim.' };
  }

  async getContactMessages() {
    const { data } = await this.client
      .from('contact_messages')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100);
    return (data || []).map((m) => ({
      id: m.id,
      createdAt: m.created_at,
      name: m.name,
      contact: m.contact,
      subject: m.subject,
      message: m.message,
      status: m.is_read ? 'Sudah dibaca' : 'Baru',
    }));
  }

  // ==================== OTP EMAIL & PENGATURAN EMAIL (EDGE FUNCTIONS) ====================

  async sendOtp({ identifier = '', purpose = 'password_reset' }) {
    const res = await this.invokeFunction('send-otp', {
      method: 'POST',
      body: { identifier, purpose },
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      error: res.data?.error || '',
      cooldownSec: res.data?.cooldownSec || res.data?.retryAfterSec || 60,
    };
  }

  async verifyOtpAndResetPassword({ identifier, code, newPassword }) {
    const res = await this.invokeFunction('verify-otp', {
      method: 'POST',
      body: { identifier, code, newPassword },
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      usernameHint: res.data?.usernameHint || '',
      error: res.data?.error || '',
    };
  }

  async getMailSettings() {
    const res = await this.invokeFunction('save-mail-settings', { method: 'GET' });
    return res.data?.settings || null;
  }

  async saveMailSettings(payload) {
    const res = await this.invokeFunction('save-mail-settings', {
      method: 'POST',
      body: payload,
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      error: res.data?.error || '',
      secret_masked: res.data?.secret_masked || '',
    };
  }

  async sendTestEmail(to) {
    const res = await this.invokeFunction('send-test-email', {
      method: 'POST',
      body: { to },
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      error: res.data?.error || '',
    };
  }

  async listRecipients() {
    const res = await this.invokeFunction('verify-recipient', { method: 'GET' });
    return res.data?.recipients || [];
  }

  async manageRecipient(payload) {
    const res = await this.invokeFunction('verify-recipient', {
      method: 'POST',
      body: payload,
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      error: res.data?.error || '',
      recipient: res.data?.recipient || null,
    };
  }

  async getEmailTemplates() {
    const { data } = await this.client.from('email_templates').select('purpose, subject, body_html');
    const map = deepClone(DEFAULT_EMAIL_TEMPLATES);
    (data || []).forEach((row) => {
      map[row.purpose] = { subject: row.subject, body_html: row.body_html };
    });
    return map;
  }

  async saveEmailTemplate(purpose, { subject, body_html }) {
    const { error } = await this.client.from('email_templates').upsert({
      purpose,
      subject,
      body_html,
      updated_at: new Date().toISOString(),
    });
    if (error) return { ok: false, error: error.message };
    await this.addAuditLog('email_template_updated', `Templat email "${purpose}" diperbarui.`);
    return { ok: true, message: 'Templat email berhasil disimpan.' };
  }

  async resetEmailTemplate(purpose) {
    const def = DEFAULT_EMAIL_TEMPLATES[purpose];
    if (!def) return { ok: false, error: 'Jenis templat tidak dikenal.' };
    return this.saveEmailTemplate(purpose, def);
  }

  async getEmailLogs() {
    const { data } = await this.client
      .from('email_log')
      .select('id, purpose, recipient_masked, status, reason, created_at')
      .order('created_at', { ascending: false })
      .limit(100);
    return data || [];
  }

  // ==================== PEMULIHAN WAJAH (EDGE FUNCTIONS) ====================

  async getFaceStatus() {
    const res = await this.invokeFunction('face-enroll', { method: 'GET' });
    return res.data?.status || { enrolled: false, enabled: false, sampleCount: 0 };
  }

  async enrollFace({ consentGiven, descriptors }) {
    const res = await this.invokeFunction('face-enroll', {
      method: 'POST',
      body: { action: 'enroll', consentGiven, descriptors },
    });
    return { ok: res.ok, message: res.data?.message || '', error: res.data?.error || '' };
  }

  async toggleFaceRecovery(enabled) {
    const res = await this.invokeFunction('face-enroll', {
      method: 'POST',
      body: { action: 'toggle', enabled },
    });
    return { ok: res.ok, message: res.data?.message || '', error: res.data?.error || '' };
  }

  async deleteFaceData() {
    const res = await this.invokeFunction('face-enroll', {
      method: 'POST',
      body: { action: 'delete' },
    });
    return { ok: res.ok, message: res.data?.message || '', error: res.data?.error || '' };
  }

  async verifyFaceAndResetPassword({ identifier, descriptor, livenessProof, newPassword }) {
    const res = await this.invokeFunction('face-verify', {
      method: 'POST',
      body: { identifier, descriptor, livenessProof, newPassword },
    });
    return {
      ok: res.ok,
      message: res.data?.message || '',
      usernameHint: res.data?.usernameHint || '',
      error: res.data?.error || '',
    };
  }
}
