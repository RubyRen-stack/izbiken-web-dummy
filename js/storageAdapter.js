/**
 * LAPISAN ADAPTER PENYIMPANAN — PT IZBIKEN MATAHARI ABADI
 * --------------------------------------------------------
 * Memilih otomatis:
 * - SupabaseAdapter (Produksi) jika CONFIG.SUPABASE_URL & CONFIG.SUPABASE_ANON_KEY terisi.
 * - LocalAdapter (MODE DEMO) jika belum dihubungkan ke Supabase:
 *   localStorage + IndexedDB untuk gambar/GLB, PBKDF2 WebCrypto untuk password,
 *   OTP disimulasikan tampil di layar, pengiriman email dicatat di log demo,
 *   dan banner merah permanen "MODE DEMO, TIDAK AMAN, JANGAN DIPAKAI PUBLIK".
 */

import { createDefaultSiteContent, createId } from './defaultContent.js';
import { SupabaseAdapter, DEFAULT_EMAIL_TEMPLATES } from './supabaseAdapter.js';

const LS_KEYS = {
  PUBLISHED: 'izbiken_site_published_v3',
  DRAFT: 'izbiken_site_draft_v3',
  HISTORY: 'izbiken_site_history_v3',
  CONTACTS: 'izbiken_contact_messages_v2',
  AUTH: 'izbiken_demo_auth_v2',
  SESSION: 'izbiken_demo_session_v2',
  AUDIT: 'izbiken_demo_audit_v2',
  MAIL_SETTINGS: 'izbiken_demo_mail_settings_v3',
  MAIL_RECIPIENTS: 'izbiken_demo_mail_recipients_v3',
  EMAIL_TEMPLATES: 'izbiken_demo_email_templates_v3',
  EMAIL_LOG: 'izbiken_demo_email_log_v3',
  DEMO_OTPS: 'izbiken_demo_otps_v3',
  DEMO_FACE: 'izbiken_demo_face_v4',
};

const IDB_NAME = 'izbiken_media_db_v2';
const IDB_STORE = 'media_assets';
const MAX_HISTORY_VERSIONS = 10;
const SESSION_TIMEOUT_MS = 30 * 60 * 1000;

export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

async function hashPasswordPBKDF2(password, saltHex) {
  const enc = new TextEncoder();
  const saltBytes = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations: 120000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return bytesToHex(new Uint8Array(derived));
}

function randomHex(byteLength = 16) {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

function generateDemoOtp6() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(arr[0] % 1000000).padStart(6, '0');
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function maskEmailDemo(email) {
  const parts = String(email || '').split('@');
  if (parts.length !== 2) return '***';
  return `${parts[0].slice(0, 2)}***@${parts[1]}`;
}

function maskUsernameDemo(u) {
  const s = String(u || '');
  if (s.length <= 2) return `${s[0] || '*'}*`;
  return `${s.slice(0, 2)}***${s.slice(-1)}`;
}

class MediaIndexedDB {
  constructor() {
    this.dbPromise = null;
    this.objectUrlCache = new Map();
  }

  open() {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB tidak didukung browser ini.'));
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return this.dbPromise;
  }

  async put(record) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async get(id) {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async getAll() {
    const db = await this.open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async delete(id) {
    const db = await this.open();
    if (this.objectUrlCache.has(id)) {
      URL.revokeObjectURL(this.objectUrlCache.get(id));
      this.objectUrlCache.delete(id);
    }
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async getObjectUrl(id) {
    if (!id) return '';
    if (this.objectUrlCache.has(id)) return this.objectUrlCache.get(id);
    const rec = await this.get(id);
    if (!rec || !rec.blob) return '';
    const url = URL.createObjectURL(rec.blob);
    this.objectUrlCache.set(id, url);
    return url;
  }
}

export class LocalAdapter {
  constructor() {
    this.mode = 'demo';
    this.isDemo = true;
    this.mediaDb = new MediaIndexedDB();
    this.demoDefaultUsername = 'admin';
    this.demoDefaultPassword = 'IzbikenDemo2022!';
  }

  async ensureDemoAccount() {
    const raw = localStorage.getItem(LS_KEYS.AUTH);
    if (raw) {
      try {
        return JSON.parse(raw);
      } catch {
        // buat ulang
      }
    }
    const salt = randomHex(16);
    const hash = await hashPasswordPBKDF2(this.demoDefaultPassword, salt);
    const account = {
      username: this.demoDefaultUsername,
      recoveryEmail: 'admin-demo@contoh.local',
      salt,
      passwordHash: hash,
      credentialsCustomized: false,
      failedAttempts: 0,
      lockedUntil: 0,
      faceRecoveryEnabled: false,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(account));
    return account;
  }

  /**
   * Mengembalikan petunjuk login bawaan HANYA selama username dan password belum diubah di Mode Admin.
   */
  async getLoginHint() {
    const acc = await this.ensureDemoAccount();
    if (acc.credentialsCustomized) {
      return { show: false };
    }
    return {
      show: true,
      mode: 'demo',
      username: this.demoDefaultUsername,
      password: this.demoDefaultPassword,
    };
  }

  async login(username, password) {
    const account = await this.ensureDemoAccount();
    const now = Date.now();
    if (account.lockedUntil && now < account.lockedUntil) {
      const minsLeft = Math.ceil((account.lockedUntil - now) / 60000);
      await this.addAuditLog('login_blocked', `Percobaan login saat akun terkunci (${minsLeft} menit tersisa).`);
      return { ok: false, error: `Akun dikunci karena 5 kali gagal. Coba lagi dalam ${minsLeft} menit.` };
    }

    const candidateHash = await hashPasswordPBKDF2(String(password || ''), account.salt);
    const matched =
      String(username || '').trim().toLowerCase() === account.username.toLowerCase() &&
      candidateHash === account.passwordHash;

    if (!matched) {
      account.failedAttempts = (account.failedAttempts || 0) + 1;
      if (account.failedAttempts >= 5) {
        account.lockedUntil = now + 15 * 60 * 1000;
        account.failedAttempts = 0;
      }
      localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(account));
      await this.addAuditLog('login_failed', `Percobaan login gagal (${String(username || '').slice(0, 24)}).`);
      return { ok: false, error: 'Username atau password salah.' };
    }

    account.failedAttempts = 0;
    account.lockedUntil = 0;
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(account));

    const session = { username: account.username, loggedInAt: now, lastActivity: now };
    localStorage.setItem(LS_KEYS.SESSION, JSON.stringify(session));
    await this.addAuditLog('login_success', `Admin "${account.username}" berhasil masuk (Mode Demo).`);
    return { ok: true, session };
  }

  async logout() {
    const session = await this.getSession();
    localStorage.removeItem(LS_KEYS.SESSION);
    if (session) await this.addAuditLog('logout', `Admin "${session.username}" keluar.`);
  }

  async getSession() {
    const raw = localStorage.getItem(LS_KEYS.SESSION);
    if (!raw) return null;
    try {
      const session = JSON.parse(raw);
      if (Date.now() - (session.lastActivity || 0) > SESSION_TIMEOUT_MS) {
        localStorage.removeItem(LS_KEYS.SESSION);
        await this.addAuditLog('session_expired', 'Sesi otomatis habis setelah 30 menit tidak aktif.');
        return null;
      }
      return session;
    } catch {
      return null;
    }
  }

  touchSession() {
    const raw = localStorage.getItem(LS_KEYS.SESSION);
    if (!raw) return;
    try {
      const session = JSON.parse(raw);
      session.lastActivity = Date.now();
      localStorage.setItem(LS_KEYS.SESSION, JSON.stringify(session));
    } catch {
      // abaikan
    }
  }

  async getAccountInfo() {
    const acc = await this.ensureDemoAccount();
    return {
      username: acc.username,
      recoveryEmail: acc.recoveryEmail,
      faceRecoveryEnabled: Boolean(acc.faceRecoveryEnabled),
      updatedAt: acc.updatedAt,
    };
  }

  async updateDemoAccount({ currentPassword, newUsername, newPassword, recoveryEmail }) {
    const acc = await this.ensureDemoAccount();
    const curHash = await hashPasswordPBKDF2(String(currentPassword || ''), acc.salt);
    if (curHash !== acc.passwordHash) return { ok: false, error: 'Password saat ini tidak cocok.' };
    let changedCreds = false;
    if (newUsername && newUsername.trim().length >= 3 && newUsername.trim() !== acc.username) {
      acc.username = newUsername.trim();
      changedCreds = true;
    }
    if (recoveryEmail !== undefined) acc.recoveryEmail = String(recoveryEmail).trim();
    if (newPassword && newPassword.length >= 8) {
      acc.salt = randomHex(16);
      acc.passwordHash = await hashPasswordPBKDF2(newPassword, acc.salt);
      changedCreds = true;
    }
    if (changedCreds) {
      acc.credentialsCustomized = true;
    }
    acc.updatedAt = new Date().toISOString();
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    const session = await this.getSession();
    if (session) {
      session.username = acc.username;
      session.lastActivity = Date.now();
      localStorage.setItem(LS_KEYS.SESSION, JSON.stringify(session));
    }
    await this.addAuditLog('account_updated', 'Pengaturan akun admin diperbarui (Mode Demo).');
    return { ok: true };
  }

  async addAuditLog(action, detail) {
    const logs = await this.getAuditLogs();
    logs.unshift({ id: createId('log'), timestamp: new Date().toISOString(), action, detail });
    localStorage.setItem(LS_KEYS.AUDIT, JSON.stringify(logs.slice(0, 60)));
  }

  async getAuditLogs() {
    try {
      return JSON.parse(localStorage.getItem(LS_KEYS.AUDIT) || '[]');
    } catch {
      return [];
    }
  }

  // ==================== KONTEN SITUS ====================

  async getPublished() {
    const raw = localStorage.getItem(LS_KEYS.PUBLISHED);
    if (!raw) {
      const def = createDefaultSiteContent();
      localStorage.setItem(LS_KEYS.PUBLISHED, JSON.stringify(def));
      return def;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return createDefaultSiteContent();
    }
  }

  async getDraft() {
    const raw = localStorage.getItem(LS_KEYS.DRAFT);
    if (!raw) return deepClone(await this.getPublished());
    try {
      return JSON.parse(raw);
    } catch {
      return deepClone(await this.getPublished());
    }
  }

  async saveDraft(content) {
    const copy = deepClone(content);
    copy.updatedAt = new Date().toISOString();
    localStorage.setItem(LS_KEYS.DRAFT, JSON.stringify(copy));
    return copy;
  }

  async hasUnpublishedChanges() {
    const draft = localStorage.getItem(LS_KEYS.DRAFT);
    const pub = localStorage.getItem(LS_KEYS.PUBLISHED);
    if (!draft) return false;
    if (!pub) return true;
    try {
      const d = JSON.parse(draft);
      const p = JSON.parse(pub);
      d.updatedAt = '';
      p.updatedAt = '';
      return JSON.stringify(d) !== JSON.stringify(p);
    } catch {
      return true;
    }
  }

  async publish(content, note = 'Terbitan manual') {
    const copy = deepClone(content);
    copy.updatedAt = new Date().toISOString();
    localStorage.setItem(LS_KEYS.PUBLISHED, JSON.stringify(copy));
    localStorage.setItem(LS_KEYS.DRAFT, JSON.stringify(copy));
    const history = await this.getHistory();
    history.unshift({ id: createId('ver'), publishedAt: copy.updatedAt, note, content: copy });
    localStorage.setItem(LS_KEYS.HISTORY, JSON.stringify(history.slice(0, MAX_HISTORY_VERSIONS)));
    await this.addAuditLog('publish', `Konten situs diterbitkan (${note}).`);
    return copy;
  }

  async getHistory() {
    try {
      return JSON.parse(localStorage.getItem(LS_KEYS.HISTORY) || '[]');
    } catch {
      return [];
    }
  }

  async restoreVersion(versionId) {
    const history = await this.getHistory();
    const found = history.find((v) => v.id === versionId);
    if (!found) return null;
    const restored = deepClone(found.content);
    await this.saveDraft(restored);
    await this.addAuditLog('restore_version', `Mengembalikan draft dari versi ${found.publishedAt}.`);
    return restored;
  }

  async resetToDefault() {
    const def = createDefaultSiteContent();
    await this.saveDraft(def);
    await this.addAuditLog('reset_default', 'Draft direset kembali ke konten bawaan.');
    return def;
  }

  // ==================== MEDIA INDEXEDDB ====================

  async saveMedia({ blob, name, mimeType, kind = 'image', width = 0, height = 0 }) {
    const id = createId('med');
    const record = {
      id,
      name: name || `media_${Date.now()}`,
      mimeType: mimeType || blob.type || 'application/octet-stream',
      kind,
      size: blob.size,
      width,
      height,
      createdAt: new Date().toISOString(),
      blob,
    };
    await this.mediaDb.put(record);
    const url = await this.mediaDb.getObjectUrl(id);
    return { ...record, url };
  }

  async listMedia() {
    const items = await this.mediaDb.getAll();
    items.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const enriched = [];
    for (const item of items) {
      const url = await this.mediaDb.getObjectUrl(item.id);
      enriched.push({ ...item, url });
    }
    return enriched;
  }

  async getMediaBlob(id) {
    return this.mediaDb.get(id);
  }

  async resolveMediaUrl(mediaId, fallbackSrc = '') {
    if (mediaId) {
      const url = await this.mediaDb.getObjectUrl(mediaId);
      if (url) return url;
    }
    return fallbackSrc || '';
  }

  async deleteMedia(id) {
    await this.mediaDb.delete(id);
    return true;
  }

  // ==================== PESAN FORM KONTAK (DEMO) ====================

  async saveContactMessage(payload) {
    const list = await this.getContactMessages();
    list.unshift({
      id: createId('msg'),
      createdAt: new Date().toISOString(),
      name: payload.name,
      contact: payload.contact,
      subject: payload.subject || '(Tanpa subjek)',
      message: payload.message,
      status: 'Tersimpan lokal (Mode Demo)',
    });
    localStorage.setItem(LS_KEYS.CONTACTS, JSON.stringify(list.slice(0, 100)));

    const recs = (await this.listRecipients()).filter((r) => r.purpose === 'contact_form' && r.verified);
    for (const r of recs) {
      this._pushDemoEmailLog('contact_form', r.email, 'sent', 'Simulasi Mode Demo (tidak dikirim ke server email)');
    }

    return {
      ok: true,
      message: 'Pesan tersimpan di panel Admin (Mode Demo). Untuk pengiriman email nyata, hubungkan Supabase di Tahap 3.',
    };
  }

  async getContactMessages() {
    try {
      return JSON.parse(localStorage.getItem(LS_KEYS.CONTACTS) || '[]');
    } catch {
      return [];
    }
  }

  // ==================== SIMULASI OTP & PENGATURAN EMAIL (MODE DEMO) ====================

  _pushDemoEmailLog(purpose, email, status, reason) {
    const logs = JSON.parse(localStorage.getItem(LS_KEYS.EMAIL_LOG) || '[]');
    logs.unshift({
      id: createId('elog'),
      purpose,
      recipient_masked: maskEmailDemo(email),
      status,
      reason,
      created_at: new Date().toISOString(),
    });
    localStorage.setItem(LS_KEYS.EMAIL_LOG, JSON.stringify(logs.slice(0, 100)));
  }

  async getMailSettings() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEYS.MAIL_SETTINGS) || 'null');
      if (saved) return saved;
    } catch {
      // default
    }
    return {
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
    };
  }

  async saveMailSettings(payload) {
    const prev = await this.getMailSettings();
    const fromEmail = String(payload.from_email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(fromEmail)) {
      return { ok: false, error: 'Alamat email pengirim tidak valid.' };
    }
    if (payload.provider === 'gmail_smtp' && fromEmail !== String(payload.smtp_user || '').trim().toLowerCase()) {
      return {
        ok: false,
        error: 'Untuk Gmail SMTP, alamat email pengirim WAJIB sama persis dengan akun Gmail (SMTP User).',
      };
    }
    const secret = String(payload.secret || '').trim();
    const masked = secret ? (secret.length > 4 ? `••••${secret.slice(-4)}` : '••••') : prev.secret_masked;

    const next = {
      provider: payload.provider || 'resend',
      from_name: String(payload.from_name || 'PT Izbiken Matahari Abadi').trim(),
      from_email: fromEmail,
      smtp_host: payload.provider === 'gmail_smtp' ? 'smtp.gmail.com' : String(payload.smtp_host || '').trim(),
      smtp_port: payload.provider === 'gmail_smtp' ? 465 : Number(payload.smtp_port) || 587,
      smtp_secure: payload.provider === 'gmail_smtp' ? true : Boolean(payload.smtp_secure),
      smtp_user: String(payload.smtp_user || '').trim(),
      secret_masked: masked,
      otp_expiry_minutes: Math.min(15, Math.max(5, Number(payload.otp_expiry_minutes) || 10)),
      otp_max_attempts: Math.min(10, Math.max(3, Number(payload.otp_max_attempts) || 5)),
      otp_resend_cooldown_sec: Math.min(300, Math.max(30, Number(payload.otp_resend_cooldown_sec) || 60)),
      otp_change_wait_hours: Number(payload.otp_change_wait_hours) === 0 ? 0 : 24,
    };
    localStorage.setItem(LS_KEYS.MAIL_SETTINGS, JSON.stringify(next));
    await this.addAuditLog('mail_settings_updated', `Pengaturan email demo disimpan (${next.provider}).`);
    return {
      ok: true,
      message: 'Pengaturan email disimpan secara lokal (Mode Demo — email tidak dikirim ke internet).',
      secret_masked: masked,
    };
  }

  async sendTestEmail(to) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(String(to || '').trim())) {
      return { ok: false, error: 'Alamat email tujuan tidak valid.' };
    }
    const cfg = await this.getMailSettings();
    if (!cfg.from_email) {
      this._pushDemoEmailLog('test_email', to, 'failed', 'Pengirim belum diatur');
      return { ok: false, error: 'Simpan pengaturan email pengirim terlebih dahulu.' };
    }
    this._pushDemoEmailLog('test_email', to, 'sent', 'Simulasi Mode Demo berhasil dicatat di log');
    return {
      ok: true,
      message: 'Simulasi Mode Demo: email tes dicatat di Log Pengiriman (untuk pengiriman nyata, hubungkan Supabase).',
    };
  }

  async listRecipients() {
    let list;
    try {
      list = JSON.parse(localStorage.getItem(LS_KEYS.MAIL_RECIPIENTS) || 'null');
    } catch {
      list = null;
    }
    if (!Array.isArray(list)) {
      list = [
        {
          id: 'rec_demo_otp',
          purpose: 'otp_recovery',
          email: 'admin-demo@contoh.local',
          verified: true,
          active_after: new Date(Date.now() - 1000).toISOString(),
          created_at: new Date().toISOString(),
        },
      ];
      localStorage.setItem(LS_KEYS.MAIL_RECIPIENTS, JSON.stringify(list));
    }
    return list;
  }

  async manageRecipient(payload) {
    const list = await this.listRecipients();
    const action = payload.action;

    if (action === 'add') {
      const email = String(payload.email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(email)) {
        return { ok: false, error: 'Alamat email tidak valid.' };
      }

      const settings = await this.getMailSettings();
      let activeAfter = new Date();
      if (payload.purpose === 'otp_recovery') {
        const acc = await this.ensureDemoAccount();
        const curHash = await hashPasswordPBKDF2(String(payload.currentPassword || ''), acc.salt);
        if (curHash !== acc.passwordHash) {
          return { ok: false, error: 'Password admin saat ini wajib benar untuk mengubah penerima OTP.' };
        }
        const activeOtp = list.filter(
          (r) => r.purpose === 'otp_recovery' && r.verified && new Date(r.active_after).getTime() <= Date.now()
        );
        if (activeOtp.length > 0) {
          const check = this._consumeDemoOtp('change_otp_recipient', String(payload.oldOtpCode || '').trim());
          if (!check.ok) return check;
          if (settings.otp_change_wait_hours > 0) {
            activeAfter = new Date(Date.now() + settings.otp_change_wait_hours * 3600_000);
          }
          activeOtp.forEach((old) =>
            this._pushDemoEmailLog('security_alert', old.email, 'sent', `Pemberitahuan demo: penerima OTP baru ${email}`)
          );
        }
      }

      const demoCode = generateDemoOtp6();
      const rec = {
        id: createId('rec'),
        purpose: payload.purpose,
        email,
        verified: false,
        _demoCode: demoCode,
        active_after: activeAfter.toISOString(),
        created_at: new Date().toISOString(),
      };
      list.push(rec);
      localStorage.setItem(LS_KEYS.MAIL_RECIPIENTS, JSON.stringify(list));
      this._pushDemoEmailLog('verify_recipient', email, 'sent', `Simulasi Mode Demo — kode verifikasi: ${demoCode}`);
      return {
        ok: true,
        recipient: rec,
        message: `[SIMULASI MODE DEMO] Kode verifikasi untuk ${email} adalah: ${demoCode}`,
      };
    }

    if (action === 'confirm') {
      const rec = list.find((r) => r.id === payload.recipientId);
      if (!rec) return { ok: false, error: 'Penerima tidak ditemukan.' };
      if (String(payload.code || '').trim() !== rec._demoCode) {
        return { ok: false, error: 'Kode verifikasi salah.' };
      }
      rec.verified = true;
      delete rec._demoCode;
      localStorage.setItem(LS_KEYS.MAIL_RECIPIENTS, JSON.stringify(list));
      return { ok: true, message: 'Penerima berhasil diverifikasi (Mode Demo).' };
    }

    if (action === 'delete') {
      const idx = list.findIndex((r) => r.id === payload.recipientId);
      if (idx < 0) return { ok: false, error: 'Penerima tidak ditemukan.' };
      const rec = list[idx];
      if (rec.purpose === 'otp_recovery') {
        const activeOtp = list.filter(
          (r) => r.purpose === 'otp_recovery' && r.verified && new Date(r.active_after).getTime() <= Date.now()
        );
        if (rec.verified && activeOtp.length <= 1) {
          return {
            ok: false,
            error: 'Tidak dapat menghapus satu-satunya penerima OTP pemulihan yang aktif.',
          };
        }
      }
      list.splice(idx, 1);
      localStorage.setItem(LS_KEYS.MAIL_RECIPIENTS, JSON.stringify(list));
      return { ok: true, message: 'Penerima dihapus.' };
    }

    return { ok: false, error: 'Aksi tidak dikenal.' };
  }

  async sendOtp({ identifier = '', purpose = 'password_reset' }) {
    const settings = await this.getMailSettings();
    const otps = JSON.parse(localStorage.getItem(LS_KEYS.DEMO_OTPS) || '[]');
    const now = Date.now();
    const recent = otps.filter((o) => now - o.createdAt < 3600_000);
    if (recent.length >= 5) {
      return { ok: false, error: 'Batas maksimal 5 permintaan OTP per jam tercapai (Mode Demo).' };
    }
    if (recent[0] && (now - recent[0].createdAt) / 1000 < settings.otp_resend_cooldown_sec) {
      const wait = Math.ceil(settings.otp_resend_cooldown_sec - (now - recent[0].createdAt) / 1000);
      return { ok: false, error: `Tunggu ${wait} detik sebelum mengirim ulang OTP.`, cooldownSec: wait };
    }

    const code = generateDemoOtp6();
    // Hanguskan kode lama dengan tujuan sama
    recent.forEach((o) => {
      if (o.purpose === purpose && !o.consumed) o.consumed = true;
    });
    recent.unshift({
      purpose,
      code,
      attempts: 0,
      maxAttempts: settings.otp_max_attempts,
      expiresAt: now + settings.otp_expiry_minutes * 60_000,
      createdAt: now,
      consumed: false,
    });
    localStorage.setItem(LS_KEYS.DEMO_OTPS, JSON.stringify(recent));

    const acc = await this.ensureDemoAccount();
    this._pushDemoEmailLog('otp_recovery', acc.recoveryEmail, 'sent', `Simulasi Mode Demo — OTP: ${code}`);
    await this.addAuditLog('otp_sent_demo', `OTP simulasi dibuat (${purpose}).`);

    return {
      ok: true,
      cooldownSec: settings.otp_resend_cooldown_sec,
      message: `Jika data cocok, kode OTP telah dikirim. [SIMULASI MODE DEMO — Kode OTP Anda: ${code}, berlaku ${settings.otp_expiry_minutes} menit]`,
    };
  }

  _consumeDemoOtp(purpose, code) {
    const otps = JSON.parse(localStorage.getItem(LS_KEYS.DEMO_OTPS) || '[]');
    const row = otps.find((o) => o.purpose === purpose && !o.consumed);
    if (!row) return { ok: false, error: 'Kode OTP tidak ditemukan atau sudah dipakai.' };
    if (Date.now() > row.expiresAt) {
      row.consumed = true;
      localStorage.setItem(LS_KEYS.DEMO_OTPS, JSON.stringify(otps));
      return { ok: false, error: 'Kode OTP sudah kedaluwarsa.' };
    }
    if (String(code).trim() !== row.code) {
      row.attempts += 1;
      if (row.attempts >= row.maxAttempts) row.consumed = true;
      localStorage.setItem(LS_KEYS.DEMO_OTPS, JSON.stringify(otps));
      return {
        ok: false,
        error: row.consumed
          ? 'Kode OTP hangus karena mencapai batas percobaan salah.'
          : `Kode OTP salah. Sisa percobaan: ${row.maxAttempts - row.attempts}.`,
      };
    }
    row.consumed = true;
    localStorage.setItem(LS_KEYS.DEMO_OTPS, JSON.stringify(otps));
    return { ok: true };
  }

  async verifyOtpAndResetPassword({ identifier, code, newPassword }) {
    if (!identifier || !/^\d{6}$/.test(String(code || '').trim())) {
      return { ok: false, error: 'Masukkan username/email dan kode OTP 6 digit.' };
    }
    if (String(newPassword || '').length < 8) {
      return { ok: false, error: 'Password baru minimal 8 karakter.' };
    }
    const check = this._consumeDemoOtp('password_reset', String(code).trim());
    if (!check.ok) return check;

    const acc = await this.ensureDemoAccount();
    acc.salt = randomHex(16);
    acc.passwordHash = await hashPasswordPBKDF2(newPassword, acc.salt);
    acc.credentialsCustomized = true;
    acc.failedAttempts = 0;
    acc.lockedUntil = 0;
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    await this.addAuditLog('password_reset_otp_demo', 'Password akun demo direset lewat simulasi OTP.');

    return {
      ok: true,
      message: 'Password baru berhasil disimpan (Mode Demo).',
      usernameHint: maskUsernameDemo(acc.username),
    };
  }

  async getEmailTemplates() {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEYS.EMAIL_TEMPLATES) || 'null');
      return { ...deepClone(DEFAULT_EMAIL_TEMPLATES), ...(saved || {}) };
    } catch {
      return deepClone(DEFAULT_EMAIL_TEMPLATES);
    }
  }

  async saveEmailTemplate(purpose, { subject, body_html }) {
    const all = await this.getEmailTemplates();
    all[purpose] = { subject, body_html };
    localStorage.setItem(LS_KEYS.EMAIL_TEMPLATES, JSON.stringify(all));
    return { ok: true, message: 'Templat email disimpan (Mode Demo).' };
  }

  async resetEmailTemplate(purpose) {
    const def = DEFAULT_EMAIL_TEMPLATES[purpose];
    if (!def) return { ok: false, error: 'Templat tidak ditemukan.' };
    return this.saveEmailTemplate(purpose, def);
  }

  async getEmailLogs() {
    try {
      return JSON.parse(localStorage.getItem(LS_KEYS.EMAIL_LOG) || '[]');
    } catch {
      return [];
    }
  }

  // ==================== PEMULIHAN WAJAH LOKAL (MODE DEMO) ====================

  async getFaceStatus() {
    const acc = await this.ensureDemoAccount();
    let tpl = null;
    try {
      tpl = JSON.parse(localStorage.getItem(LS_KEYS.DEMO_FACE) || 'null');
    } catch {
      tpl = null;
    }
    return {
      enrolled: Boolean(tpl?.descriptors?.length),
      enabled: Boolean(acc.faceRecoveryEnabled && tpl?.descriptors?.length),
      sampleCount: tpl?.descriptors?.length || 0,
      consentGivenAt: tpl?.consentGivenAt || null,
      updatedAt: tpl?.updatedAt || null,
    };
  }

  async enrollFace({ consentGiven, descriptors }) {
    if (!consentGiven) return { ok: false, error: 'Persetujuan biometrik wajib dicentang.' };
    if (!Array.isArray(descriptors) || descriptors.length < 3 || descriptors.length > 5) {
      return { ok: false, error: 'Diperlukan 3 hingga 5 sampel vektor descriptor wajah.' };
    }
    const nowIso = new Date().toISOString();
    localStorage.setItem(
      LS_KEYS.DEMO_FACE,
      JSON.stringify({
        descriptors,
        consentGivenAt: nowIso,
        failedAttempts: 0,
        lockedUntil: 0,
        updatedAt: nowIso,
      })
    );
    const acc = await this.ensureDemoAccount();
    acc.faceRecoveryEnabled = true;
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    await this.addAuditLog('face_enrolled_demo', `Pendaftaran wajah lokal (${descriptors.length} sampel vektor, tanpa foto).`);
    return { ok: true, message: `Data vektor wajah (${descriptors.length} sampel) disimpan lokal (Mode Demo).` };
  }

  async toggleFaceRecovery(enabled) {
    const status = await this.getFaceStatus();
    if (enabled && !status.enrolled) {
      return { ok: false, error: 'Daftarkan sampel wajah terlebih dahulu.' };
    }
    const acc = await this.ensureDemoAccount();
    acc.faceRecoveryEnabled = Boolean(enabled);
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    await this.addAuditLog(enabled ? 'face_enabled_demo' : 'face_disabled_demo', 'Status pemulihan wajah diubah (Mode Demo).');
    return { ok: true, message: enabled ? 'Pemulihan wajah diaktifkan.' : 'Pemulihan wajah dinonaktifkan.' };
  }

  async deleteFaceData() {
    localStorage.removeItem(LS_KEYS.DEMO_FACE);
    const acc = await this.ensureDemoAccount();
    acc.faceRecoveryEnabled = false;
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    await this.addAuditLog('face_deleted_demo', 'Data vektor wajah demo dihapus.');
    return { ok: true, message: 'Data wajah telah dihapus.' };
  }

  async verifyFaceAndResetPassword({ identifier, descriptor, livenessProof, newPassword }) {
    if (!livenessProof?.blinkCompleted || !livenessProof?.turnCompleted) {
      return { ok: false, error: 'Tantangan liveness wajib diselesaikan.' };
    }
    if (!Array.isArray(descriptor) || descriptor.length !== 128) {
      return { ok: false, error: 'Vektor wajah tidak valid.' };
    }
    if (String(newPassword || '').length < 8) {
      return { ok: false, error: 'Password baru minimal 8 karakter.' };
    }
    const acc = await this.ensureDemoAccount();
    const tpl = JSON.parse(localStorage.getItem(LS_KEYS.DEMO_FACE) || 'null');
    if (!acc.faceRecoveryEnabled || !tpl?.descriptors?.length) {
      return { ok: false, error: 'Pemulihan wajah belum diaktifkan pada akun ini.' };
    }
    const now = Date.now();
    if (tpl.lockedUntil && tpl.lockedUntil > now) {
      const mins = Math.ceil((tpl.lockedUntil - now) / 60000);
      return { ok: false, error: `Pemulihan wajah terkunci 30 menit. Coba lagi dalam ${mins} menit.` };
    }

    const distances = tpl.descriptors
      .map((stored) => {
        let sum = 0;
        for (let i = 0; i < 128; i++) {
          const d = stored[i] - descriptor[i];
          sum += d * d;
        }
        return Math.sqrt(sum);
      })
      .sort((a, b) => a - b);

    const minDist = distances[0] ?? 99;
    const avgTop2 = distances.length >= 2 ? (distances[0] + distances[1]) / 2 : minDist;
    const matched = minDist < 0.42 && avgTop2 < 0.45;

    if (!matched) {
      tpl.failedAttempts = (tpl.failedAttempts || 0) + 1;
      const locked = tpl.failedAttempts >= 3;
      if (locked) {
        tpl.failedAttempts = 0;
        tpl.lockedUntil = now + 30 * 60_000;
      }
      localStorage.setItem(LS_KEYS.DEMO_FACE, JSON.stringify(tpl));
      await this.addAuditLog(locked ? 'face_locked_demo' : 'face_verify_failed_demo', 'Pencocokan wajah gagal (Mode Demo).');
      return {
        ok: false,
        error: locked
          ? 'Wajah tidak cocok (3 kali gagal). Pemulihan wajah dikunci 30 menit.'
          : `Wajah tidak cocok. Sisa percobaan: ${3 - tpl.failedAttempts}.`,
      };
    }

    tpl.failedAttempts = 0;
    tpl.lockedUntil = 0;
    localStorage.setItem(LS_KEYS.DEMO_FACE, JSON.stringify(tpl));

    acc.salt = randomHex(16);
    acc.passwordHash = await hashPasswordPBKDF2(newPassword, acc.salt);
    acc.credentialsCustomized = true;
    acc.failedAttempts = 0;
    acc.lockedUntil = 0;
    localStorage.setItem(LS_KEYS.AUTH, JSON.stringify(acc));
    await this.addAuditLog('password_reset_face_demo', 'Password direset melalui pemulihan scan wajah (Mode Demo).');
    this._pushDemoEmailLog('security_alert', acc.recoveryEmail, 'sent', 'Pemberitahuan demo: reset password lewat scan wajah');

    return {
      ok: true,
      message: 'Wajah terverifikasi dan password baru tersimpan. Silakan login ulang dengan password baru Anda.',
      usernameHint: maskUsernameDemo(acc.username),
    };
  }
}

/**
 * Factory memilih adapter aktif:
 * - SupabaseAdapter jika SUPABASE_URL & SUPABASE_ANON_KEY diisi DAN skema database sudah siap
 * - LocalAdapter (MODE DEMO) jika kosong atau tabel Supabase belum di-setup
 */
export function createStorageAdapter() {
  const cfg = window.CONFIG || {};
  const hasSupabase =
    Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_URL.trim()) &&
    Boolean(cfg.SUPABASE_ANON_KEY && cfg.SUPABASE_ANON_KEY.trim()) &&
    Boolean(window.supabase && typeof window.supabase.createClient === 'function');

  if (hasSupabase) {
    return new SupabaseAdapter({
      url: cfg.SUPABASE_URL.trim(),
      anonKey: cfg.SUPABASE_ANON_KEY.trim(),
    });
  }
  return new LocalAdapter();
}

export function createLocalDemoAdapter(reason = '') {
  const demo = new LocalAdapter();
  demo.fallbackReason = reason;
  return demo;
}
