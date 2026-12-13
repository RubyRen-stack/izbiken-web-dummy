/**
 * MODUL UI EMAIL, PENERIMA, TEMPLAT, LOG & LUPA AKUN OTP — PT IZBIKEN MATAHARI ABADI
 * ----------------------------------------------------------------------------------
 * Mendukung penuh baik SupabaseAdapter (Edge Functions server-side) maupun
 * LocalAdapter (Simulasi Mode Demo) melalui kontrak adapter yang seragam.
 */

import { escapeHtml, sanitizeCustomHtml } from './sanitizer.js';
import { openFaceRecoveryModal } from './faceRecovery.js';

const PURPOSE_LABELS = {
  otp_recovery: 'OTP Pemulihan Akun Admin',
  security_alert: 'Notifikasi Keamanan',
  contact_form: 'Pesan Form Kontak',
  test_email: 'Email Tes',
  verify_recipient: 'Verifikasi Penerima',
};

const TEMPLATE_VARIABLES = [
  '{kode}',
  '{nama_perusahaan}',
  '{berlaku_menit}',
  '{waktu}',
  '{perkiraan_lokasi}',
];

/**
 * Membuka modal Lupa Akun (Opsi A: OTP Email Server-Side).
 */
export function openForgotAccountOtpModal({ adapter, onBackToLogin }) {
  document.querySelector('.adm-forgot-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'adm-modal-overlay adm-forgot-overlay';
  overlay.innerHTML = `
    <div class="adm-modal" role="dialog" aria-modal="true" aria-label="Pemulihan Akun Admin">
      <div class="adm-modal__header">
        <h3>Lupa Akun — Pemulihan OTP Email</h3>
        <button type="button" class="adm-icon-btn" data-close>&times;</button>
      </div>
      <div class="adm-modal__body">
        ${
          adapter.isDemo
            ? `<div class="adm-alert-demo"><strong>MODE DEMO:</strong> Kode OTP disimulasikan di layar dan tidak dikirim lewat server email nyata.</div>`
            : `<p class="adm-hint">Kode OTP 6 digit dibuat, di-hash, dan diverifikasi sepenuhnya di server (Edge Function).</p>`
        }

        <div class="adm-card">
          <div class="adm-card__title">Langkah 1 — Kirim Kode OTP</div>
          <div class="adm-field">
            <label for="otp-identifier">Username Admin atau Email Pemulihan</label>
            <input type="text" id="otp-identifier" data-identifier placeholder="Masukkan username atau email pemulihan" autocomplete="username">
          </div>
          <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-send-otp>Kirim Kode OTP</button>
          <div class="form-feedback" data-step1-feedback role="status" aria-live="polite"></div>
        </div>

        <form class="adm-card" data-verify-form>
          <div class="adm-card__title">Langkah 2 — Verifikasi OTP &amp; Password Baru</div>
          <div class="adm-field-row">
            <div class="adm-field">
              <label for="otp-code-input">Kode OTP (6 Digit)</label>
              <input type="text" id="otp-code-input" name="code" inputmode="numeric" maxlength="6" placeholder="000000" required>
            </div>
            <div class="adm-field">
              <label for="otp-new-pass">Password Baru (Min 8)</label>
              <input type="password" id="otp-new-pass" name="newPassword" minlength="8" placeholder="Minimal 8 karakter" required>
            </div>
          </div>
          <button type="submit" class="adm-btn adm-btn--blue adm-btn--sm">Verifikasi &amp; Reset Password</button>
          <div class="form-feedback" data-step2-feedback role="status" aria-live="polite"></div>
        </form>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-back-login>&larr; Kembali ke Login</button>
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-open-face-recovery>Opsi B: Scan Wajah &rarr;</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const idInput = overlay.querySelector('[data-identifier]');
  const sendBtn = overlay.querySelector('[data-send-otp]');
  const fb1 = overlay.querySelector('[data-step1-feedback]');
  const fb2 = overlay.querySelector('[data-step2-feedback]');
  const verifyForm = overlay.querySelector('[data-verify-form]');
  let cooldownTimer = null;

  function startCooldown(sec) {
    let left = Math.max(1, Number(sec) || 60);
    sendBtn.disabled = true;
    sendBtn.textContent = `Kirim Ulang (${left} dtk)`;
    window.clearInterval(cooldownTimer);
    cooldownTimer = window.setInterval(() => {
      left -= 1;
      if (left <= 0) {
        window.clearInterval(cooldownTimer);
        sendBtn.disabled = false;
        sendBtn.textContent = 'Kirim Ulang Kode OTP';
      } else {
        sendBtn.textContent = `Kirim Ulang (${left} dtk)`;
      }
    }, 1000);
  }

  sendBtn.addEventListener('click', async () => {
    const identifier = idInput.value.trim();
    if (!identifier) {
      fb1.className = 'form-feedback is-visible form-feedback--error';
      fb1.textContent = 'Masukkan username atau email pemulihan terlebih dahulu.';
      return;
    }
    sendBtn.disabled = true;
    sendBtn.textContent = 'Mengirim...';
    const res = await adapter.sendOtp({ identifier, purpose: 'password_reset' });
    fb1.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    fb1.textContent = res.ok ? res.message : res.error || 'Gagal mengirim OTP.';
    if (res.ok || res.cooldownSec) {
      startCooldown(res.cooldownSec || 60);
    } else {
      sendBtn.disabled = false;
      sendBtn.textContent = 'Kirim Kode OTP';
    }
  });

  verifyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const identifier = idInput.value.trim();
    const code = verifyForm.code.value.trim();
    const newPassword = verifyForm.newPassword.value;

    const res = await adapter.verifyOtpAndResetPassword({ identifier, code, newPassword });
    fb2.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    if (res.ok) {
      fb2.textContent = `${res.message}${res.usernameHint ? ` Hint username Anda: ${res.usernameHint}` : ''}`;
      verifyForm.reset();
    } else {
      fb2.textContent = res.error || 'Kode OTP tidak valid.';
    }
  });

  const cleanup = () => {
    window.clearInterval(cooldownTimer);
    overlay.remove();
  };

  overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', cleanup));
  overlay.querySelector('[data-back-login]')?.addEventListener('click', () => {
    cleanup();
    onBackToLogin?.();
  });
  overlay.querySelector('[data-open-face-recovery]')?.addEventListener('click', () => {
    cleanup();
    openFaceRecoveryModal({ adapter, onBackToLogin });
  });
}

/**
 * Merender Tab "Email" lengkap pada Panel Samping Admin (Pengirim, Penerima, Templat, Log).
 */
export async function renderEmailTab({ body, adapter, showToast, state }) {
  if (!state.emailSubTab) state.emailSubTab = 'sender'; // sender | recipients | templates | logs

  body.innerHTML = `
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
      <button type="button" class="adm-btn ${state.emailSubTab === 'sender' ? 'adm-btn--blue' : 'adm-btn--outline'} adm-btn--sm" data-esub="sender">Pengirim</button>
      <button type="button" class="adm-btn ${state.emailSubTab === 'recipients' ? 'adm-btn--blue' : 'adm-btn--outline'} adm-btn--sm" data-esub="recipients">Penerima</button>
      <button type="button" class="adm-btn ${state.emailSubTab === 'templates' ? 'adm-btn--blue' : 'adm-btn--outline'} adm-btn--sm" data-esub="templates">Templat</button>
      <button type="button" class="adm-btn ${state.emailSubTab === 'logs' ? 'adm-btn--blue' : 'adm-btn--outline'} adm-btn--sm" data-esub="logs">Log</button>
    </div>
    <div id="adm-email-subbody" style="display:grid;gap:0.85rem;"></div>
  `;

  body.querySelectorAll('[data-esub]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.emailSubTab = btn.getAttribute('data-esub');
      renderEmailTab({ body, adapter, showToast, state });
    });
  });

  const subBody = body.querySelector('#adm-email-subbody');
  if (state.emailSubTab === 'sender') {
    await renderSenderSubTab(subBody, adapter, showToast);
  } else if (state.emailSubTab === 'recipients') {
    await renderRecipientsSubTab(subBody, adapter, showToast, () =>
      renderEmailTab({ body, adapter, showToast, state })
    );
  } else if (state.emailSubTab === 'templates') {
    await renderTemplatesSubTab(subBody, adapter, showToast, state);
  } else {
    await renderLogsSubTab(subBody, adapter, state);
  }
}

async function renderSenderSubTab(container, adapter, showToast) {
  const cfg = (await adapter.getMailSettings()) || {};
  const isSmtp = cfg.provider === 'smtp' || cfg.provider === 'gmail_smtp';

  container.innerHTML = `
    ${
      adapter.isDemo
        ? `<div class="adm-alert-demo"><strong>Mode Demo:</strong> Pengaturan disimpan lokal &amp; email hanya dicatat di log. Hubungkan Supabase agar enkripsi AES-GCM &amp; pengiriman nyata aktif.</div>`
        : ''
    }
    <form class="adm-card" data-mail-sender-form>
      <div class="adm-card__title">Pengaturan Pengirim Email</div>
      <div class="adm-field">
        <label>Penyedia Layanan Email</label>
        <select name="provider" data-provider-sel>
          <option value="resend" ${cfg.provider === 'resend' ? 'selected' : ''}>Resend (API Key + Domain Terverifikasi)</option>
          <option value="brevo" ${cfg.provider === 'brevo' ? 'selected' : ''}>Brevo (API Key + Domain/Pengirim Terverifikasi)</option>
          <option value="gmail_smtp" ${cfg.provider === 'gmail_smtp' ? 'selected' : ''}>Gmail SMTP (App Password)</option>
          <option value="smtp" ${cfg.provider === 'smtp' ? 'selected' : ''}>SMTP Umum (Hosting / Bisnis)</option>
        </select>
      </div>
      <div class="adm-field">
        <label>Nama Pengirim</label>
        <input type="text" name="from_name" value="${escapeHtml(cfg.from_name || 'PT Izbiken Matahari Abadi')}" required>
      </div>
      <div class="adm-field">
        <label>Alamat Email Pengirim</label>
        <input type="email" name="from_email" value="${escapeHtml(cfg.from_email || '')}" placeholder="noreply@domainanda.co.id" required>
        <span class="adm-hint">Wajib sesuai domain terverifikasi penyedia (untuk Gmail SMTP wajib sama dengan akun Gmail).</span>
      </div>

      <div data-smtp-fields style="display:${isSmtp ? 'grid' : 'none'};gap:0.6rem;">
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Host SMTP</label>
            <input type="text" name="smtp_host" value="${escapeHtml(cfg.provider === 'gmail_smtp' ? 'smtp.gmail.com' : cfg.smtp_host || '')}" placeholder="smtp.domain.com">
          </div>
          <div class="adm-field">
            <label>Port SMTP</label>
            <input type="number" name="smtp_port" value="${Number(cfg.smtp_port) || 587}">
          </div>
        </div>
        <div class="adm-field">
          <label>Username SMTP / Akun Gmail</label>
          <input type="text" name="smtp_user" value="${escapeHtml(cfg.smtp_user || '')}" placeholder="akun@gmail.com">
        </div>
        <label class="adm-field-inline">
          <span>Gunakan SSL/TLS Langsung (Port 465)</span>
          <input type="checkbox" name="smtp_secure" ${cfg.smtp_secure ? 'checked' : ''}>
        </label>
      </div>

      <div class="adm-field">
        <label>Kredensial (API Key / App Password / Password SMTP)</label>
        ${
          cfg.secret_masked
            ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;padding:0.45rem 0.65rem;background:#FFFFFF;border:1px solid #CBD5E1;border-radius:8px;">
                <code style="font-weight:700;">${escapeHtml(cfg.secret_masked)}</code>
                <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-reveal-secret>Ganti</button>
              </div>
              <input type="password" name="secret" data-secret-input style="display:none;margin-top:0.35rem;" placeholder="Masukkan API Key / Password baru" autocomplete="new-password">`
            : `<input type="password" name="secret" data-secret-input placeholder="Masukkan API Key / App Password" autocomplete="new-password">`
        }
        <span class="adm-hint">Kredensial dienkripsi di server dan tidak pernah dikirim balik ke browser.</span>
      </div>

      <div class="adm-card__title" style="margin-top:0.4rem;">Aturan Keamanan OTP</div>
      <div class="adm-field-row">
        <div class="adm-field"><label>Berlaku (5–15 mnt)</label><input type="number" min="5" max="15" name="otp_expiry_minutes" value="${Number(cfg.otp_expiry_minutes) || 10}"></div>
        <div class="adm-field"><label>Maks Salah (3–10)</label><input type="number" min="3" max="10" name="otp_max_attempts" value="${Number(cfg.otp_max_attempts) || 5}"></div>
      </div>
      <div class="adm-field-row">
        <div class="adm-field"><label>Jeda Kirim Ulang (dtk)</label><input type="number" min="30" max="300" name="otp_resend_cooldown_sec" value="${Number(cfg.otp_resend_cooldown_sec) || 60}"></div>
        <div class="adm-field">
          <label>Masa Tunggu Ganti OTP</label>
          <select name="otp_change_wait_hours">
            <option value="24" ${Number(cfg.otp_change_wait_hours ?? 24) === 24 ? 'selected' : ''}>24 Jam (Disarankan)</option>
            <option value="0" ${Number(cfg.otp_change_wait_hours ?? 24) === 0 ? 'selected' : ''}>Langsung Aktif</option>
          </select>
        </div>
      </div>

      <div class="form-feedback" data-mail-save-fb role="status"></div>
      <button type="submit" class="adm-btn adm-btn--primary adm-btn--sm">Simpan Pengaturan Email</button>
    </form>

    <form class="adm-card" data-test-email-form>
      <div class="adm-card__title">Kirim Email Tes</div>
      <div class="adm-field">
        <label>Alamat Email Tujuan Tes</label>
        <input type="email" name="to" placeholder="email-anda@contoh.com" required>
      </div>
      <div class="form-feedback" data-test-email-fb role="status"></div>
      <button type="submit" class="adm-btn adm-btn--blue adm-btn--sm">Kirim Email Tes</button>
    </form>
  `;

  const form = container.querySelector('[data-mail-sender-form]');
  const provSel = form.querySelector('[data-provider-sel]');
  const smtpBox = form.querySelector('[data-smtp-fields]');
  const saveFb = form.querySelector('[data-mail-save-fb]');

  provSel.addEventListener('change', () => {
    const v = provSel.value;
    smtpBox.style.display = v === 'smtp' || v === 'gmail_smtp' ? 'grid' : 'none';
    if (v === 'gmail_smtp') {
      form.smtp_host.value = 'smtp.gmail.com';
      form.smtp_port.value = '465';
      form.smtp_secure.checked = true;
    }
  });

  form.querySelector('[data-reveal-secret]')?.addEventListener('click', () => {
    const inp = form.querySelector('[data-secret-input]');
    if (inp) {
      inp.style.display = 'block';
      inp.focus();
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await adapter.saveMailSettings({
      provider: form.provider.value,
      from_name: form.from_name.value,
      from_email: form.from_email.value,
      smtp_host: form.smtp_host.value,
      smtp_port: Number(form.smtp_port.value),
      smtp_secure: form.smtp_secure.checked,
      smtp_user: form.smtp_user.value,
      secret: form.querySelector('[data-secret-input]')?.value || '',
      otp_expiry_minutes: Number(form.otp_expiry_minutes.value),
      otp_max_attempts: Number(form.otp_max_attempts.value),
      otp_resend_cooldown_sec: Number(form.otp_resend_cooldown_sec.value),
      otp_change_wait_hours: Number(form.otp_change_wait_hours.value),
    });

    saveFb.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    saveFb.textContent = res.ok ? res.message : res.error;
    if (res.ok) {
      showToast('Pengaturan email disimpan.');
      renderSenderSubTab(container, adapter, showToast);
    }
  });

  const testForm = container.querySelector('[data-test-email-form]');
  const testFb = testForm.querySelector('[data-test-email-fb]');
  testForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    testFb.className = 'form-feedback is-visible form-feedback--info';
    testFb.textContent = 'Mengirim email tes...';
    const res = await adapter.sendTestEmail(testForm.to.value.trim());
    testFb.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    testFb.textContent = res.ok ? res.message : res.error;
  });
}

async function renderRecipientsSubTab(container, adapter, showToast, refreshAll) {
  const recipients = await adapter.listRecipients();
  const activeOtpCount = recipients.filter(
    (r) => r.purpose === 'otp_recovery' && r.verified && new Date(r.active_after).getTime() <= Date.now()
  ).length;

  const groups = ['otp_recovery', 'security_alert', 'contact_form'];

  container.innerHTML = `
    <form class="adm-card" data-add-rec-form>
      <div class="adm-card__title">Tambah Penerima Email Baru</div>
      <div class="adm-field">
        <label>Kategori Email</label>
        <select name="purpose" data-rec-purpose>
          <option value="otp_recovery">OTP Pemulihan Akun Admin (Risiko Tinggi)</option>
          <option value="security_alert">Notifikasi Keamanan</option>
          <option value="contact_form">Pesan Form Kontak Website</option>
        </select>
      </div>
      <div class="adm-field">
        <label>Alamat Email Penerima Baru</label>
        <input type="email" name="email" placeholder="nama@domain.com" required>
      </div>

      <div data-otp-guard style="display:grid;gap:0.55rem;padding:0.6rem;background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;">
        <span class="adm-hint" style="color:#991B1B;"><strong>Pengamanan Penerima OTP:</strong> Wajib masukkan ulang password admin${activeOtpCount > 0 ? ' dan konfirmasi OTP yang dikirim ke penerima OTP LAMA' : ''}.</span>
        <div class="adm-field">
          <label>Password Admin Saat Ini *</label>
          <input type="password" name="currentPassword" placeholder="Masukkan ulang password admin">
        </div>
        ${
          activeOtpCount > 0
            ? `<div style="display:flex;gap:0.4rem;align-items:flex-end;">
                <div class="adm-field" style="flex:1;">
                  <label>Kode OTP dari Penerima Lama *</label>
                  <input type="text" name="oldOtpCode" maxlength="6" placeholder="6 digit">
                </div>
                <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-send-old-otp>Kirim OTP Lama</button>
              </div>`
            : ''
        }
      </div>

      <div class="form-feedback" data-rec-fb role="status"></div>
      <button type="submit" class="adm-btn adm-btn--primary adm-btn--sm">Tambah &amp; Kirim Kode Verifikasi</button>
    </form>

    ${groups
      .map((g) => {
        const list = recipients.filter((r) => r.purpose === g);
        return `
          <div class="adm-card">
            <div class="adm-card__title">${PURPOSE_LABELS[g]} (${list.length})</div>
            ${
              list.length
                ? `<div class="adm-list-stack">
                    ${list
                      .map((r) => {
                        const waiting = r.verified && new Date(r.active_after).getTime() > Date.now();
                        const badge = !r.verified
                          ? '<span class="adm-lock-badge" style="background:#FEF08A;">Belum Verifikasi</span>'
                          : waiting
                          ? `<span class="adm-lock-badge" style="background:#BFDBFE;">Masa Tunggu s/d ${new Date(r.active_after).toLocaleString('id-ID')}</span>`
                          : '<span class="adm-lock-badge" style="background:#BBF7D0;">Aktif</span>';
                        return `
                          <div class="adm-list-row">
                            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                              <strong style="font-size:0.78rem;word-break:break-all;">${escapeHtml(r.email)}</strong>
                              ${badge}
                            </div>
                            ${
                              !r.verified
                                ? `<div style="display:flex;gap:0.35rem;">
                                    <input type="text" maxlength="6" placeholder="Kode 6 digit" data-verify-input="${escapeHtml(r.id)}" style="flex:1;padding:0.28rem 0.45rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.76rem;">
                                    <button type="button" class="adm-btn adm-btn--blue adm-btn--sm" data-verify-btn="${escapeHtml(r.id)}">Verifikasi</button>
                                  </div>`
                                : ''
                            }
                            <div style="display:flex;justify-content:flex-end;">
                              <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" style="color:#D9363E;" data-del-rec="${escapeHtml(r.id)}" data-rec-purpose-val="${escapeHtml(r.purpose)}" data-rec-verified="${r.verified ? '1' : '0'}">Hapus</button>
                            </div>
                          </div>`;
                      })
                      .join('')}
                  </div>`
                : '<p class="adm-hint">Belum ada penerima terdaftar untuk kategori ini.</p>'
            }
          </div>`;
      })
      .join('')}
  `;

  const form = container.querySelector('[data-add-rec-form]');
  const purposeSel = form.querySelector('[data-rec-purpose]');
  const guardBox = form.querySelector('[data-otp-guard]');
  const fb = form.querySelector('[data-rec-fb]');

  purposeSel.addEventListener('change', () => {
    guardBox.style.display = purposeSel.value === 'otp_recovery' ? 'grid' : 'none';
  });

  form.querySelector('[data-send-old-otp]')?.addEventListener('click', async () => {
    const res = await adapter.sendOtp({ purpose: 'change_otp_recipient' });
    fb.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    fb.textContent = res.ok ? res.message : res.error;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const res = await adapter.manageRecipient({
      action: 'add',
      purpose: form.purpose.value,
      email: form.email.value.trim(),
      currentPassword: form.currentPassword?.value || '',
      oldOtpCode: form.oldOtpCode?.value || '',
    });
    fb.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
    fb.textContent = res.ok ? res.message : res.error;
    if (res.ok) {
      showToast('Kode verifikasi dikirim ke alamat penerima baru.');
      setTimeout(refreshAll, 300);
    }
  });

  container.querySelectorAll('[data-verify-btn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-verify-btn');
      const code = container.querySelector(`[data-verify-input="${id}"]`)?.value.trim() || '';
      const res = await adapter.manageRecipient({ action: 'confirm', recipientId: id, code });
      if (!res.ok) {
        alert(res.error);
        return;
      }
      showToast(res.message);
      refreshAll();
    });
  });

  container.querySelectorAll('[data-del-rec]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.getAttribute('data-del-rec');
      const purpose = btn.getAttribute('data-rec-purpose-val');
      const verified = btn.getAttribute('data-rec-verified') === '1';

      let currentPassword = '';
      let oldOtpCode = '';
      if (purpose === 'otp_recovery' && verified) {
        currentPassword = window.prompt('Masukkan password admin saat ini untuk menghapus penerima OTP:') || '';
        if (!currentPassword) return;
        oldOtpCode = window.prompt('Masukkan kode OTP konfirmasi (6 digit) yang dikirim ke penerima OTP aktif:') || '';
        if (!oldOtpCode) return;
      } else if (!window.confirm('Hapus penerima email ini?')) {
        return;
      }

      const res = await adapter.manageRecipient({
        action: 'delete',
        recipientId: id,
        currentPassword,
        oldOtpCode,
      });
      if (!res.ok) {
        alert(res.error);
        return;
      }
      showToast(res.message);
      refreshAll();
    });
  });
}

async function renderTemplatesSubTab(container, adapter, showToast, state) {
  const templates = await adapter.getEmailTemplates();
  const activeTplKey = state.activeTemplateKey || 'otp_recovery';
  const cur = templates[activeTplKey] || { subject: '', body_html: '' };

  function buildPreviewHtml(rawHtml) {
    const sample = {
      '{kode}': '482910',
      '{nama_perusahaan}': 'PT Izbiken Matahari Abadi',
      '{berlaku_menit}': '10',
      '{waktu}': new Date().toLocaleString('id-ID') + ' WIB',
      '{perkiraan_lokasi}': 'Karawang, ID (127.0.0.1)',
    };
    let out = String(rawHtml || '');
    for (const [k, v] of Object.entries(sample)) out = out.split(k).join(v);
    return sanitizeCustomHtml(out);
  }

  container.innerHTML = `
    <div class="adm-card">
      <div class="adm-card__title">Editor Templat Email</div>
      <div class="adm-field">
        <label>Pilih Jenis Templat</label>
        <select data-tpl-select>
          <option value="otp_recovery" ${activeTplKey === 'otp_recovery' ? 'selected' : ''}>OTP Pemulihan Akun</option>
          <option value="security_alert" ${activeTplKey === 'security_alert' ? 'selected' : ''}>Notifikasi Keamanan</option>
          <option value="contact_form" ${activeTplKey === 'contact_form' ? 'selected' : ''}>Notifikasi Form Kontak</option>
        </select>
      </div>
      <div class="adm-field">
        <label>Subjek Email</label>
        <input type="text" data-tpl-subject value="${escapeHtml(cur.subject)}">
      </div>
      <div class="adm-field">
        <label>Variabel (klik untuk menyisipkan ke isi)</label>
        <div style="display:flex;flex-wrap:wrap;gap:4px;">
          ${TEMPLATE_VARIABLES.map(
            (v) => `<button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-insert-var="${v}">${v}</button>`
          ).join('')}
        </div>
      </div>
      <div class="adm-field">
        <label>Isi Email (HTML disanitasi)</label>
        <textarea data-tpl-body style="min-height:130px;font-family:monospace;font-size:0.75rem;">${escapeHtml(cur.body_html)}</textarea>
      </div>
      <div style="display:flex;gap:0.45rem;">
        <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-tpl-save style="flex:1;">Simpan Templat</button>
        <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-tpl-reset>Kembalikan ke Bawaan</button>
      </div>
    </div>

    <div class="adm-card">
      <div class="adm-card__title">Pratinjau Email</div>
      <div style="background:#FFFFFF;border:1px solid #CBD5E1;border-radius:10px;padding:0.85rem;font-size:0.8rem;" data-tpl-preview>
        ${buildPreviewHtml(cur.body_html)}
      </div>
    </div>
  `;

  const sel = container.querySelector('[data-tpl-select]');
  const subInp = container.querySelector('[data-tpl-subject]');
  const bodyInp = container.querySelector('[data-tpl-body]');
  const previewBox = container.querySelector('[data-tpl-preview]');

  sel.addEventListener('change', () => {
    state.activeTemplateKey = sel.value;
    renderTemplatesSubTab(container, adapter, showToast, state);
  });

  bodyInp.addEventListener('input', () => {
    previewBox.innerHTML = buildPreviewHtml(bodyInp.value);
  });

  container.querySelectorAll('[data-insert-var]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const token = btn.getAttribute('data-insert-var');
      const start = bodyInp.selectionStart ?? bodyInp.value.length;
      const end = bodyInp.selectionEnd ?? bodyInp.value.length;
      bodyInp.value = bodyInp.value.slice(0, start) + token + bodyInp.value.slice(end);
      previewBox.innerHTML = buildPreviewHtml(bodyInp.value);
      bodyInp.focus();
    });
  });

  container.querySelector('[data-tpl-save]')?.addEventListener('click', async () => {
    const res = await adapter.saveEmailTemplate(activeTplKey, {
      subject: subInp.value.trim(),
      body_html: sanitizeCustomHtml(bodyInp.value),
    });
    showToast(res.ok ? res.message : res.error);
  });

  container.querySelector('[data-tpl-reset]')?.addEventListener('click', async () => {
    if (!window.confirm('Kembalikan templat ini ke teks bawaan Bahasa Indonesia?')) return;
    await adapter.resetEmailTemplate(activeTplKey);
    showToast('Templat dikembalikan ke bawaan.');
    renderTemplatesSubTab(container, adapter, showToast, state);
  });
}

async function renderLogsSubTab(container, adapter, state) {
  const logs = await adapter.getEmailLogs();
  const filterPurpose = state.logFilterPurpose || 'all';
  const filterStatus = state.logFilterStatus || 'all';

  const filtered = logs.filter((l) => {
    const okP = filterPurpose === 'all' || l.purpose === filterPurpose;
    const okS = filterStatus === 'all' || l.status === filterStatus;
    return okP && okS;
  });

  container.innerHTML = `
    <div class="adm-card">
      <div class="adm-card__title">Log Pengiriman Email (${filtered.length})</div>
      <div class="adm-field-row">
        <select data-log-purpose>
          <option value="all" ${filterPurpose === 'all' ? 'selected' : ''}>Semua Jenis</option>
          <option value="otp_recovery" ${filterPurpose === 'otp_recovery' ? 'selected' : ''}>OTP Pemulihan</option>
          <option value="security_alert" ${filterPurpose === 'security_alert' ? 'selected' : ''}>Keamanan</option>
          <option value="contact_form" ${filterPurpose === 'contact_form' ? 'selected' : ''}>Form Kontak</option>
          <option value="test_email" ${filterPurpose === 'test_email' ? 'selected' : ''}>Email Tes</option>
          <option value="verify_recipient" ${filterPurpose === 'verify_recipient' ? 'selected' : ''}>Verifikasi</option>
        </select>
        <select data-log-status>
          <option value="all" ${filterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
          <option value="sent" ${filterStatus === 'sent' ? 'selected' : ''}>Berhasil</option>
          <option value="failed" ${filterStatus === 'failed' ? 'selected' : ''}>Gagal</option>
        </select>
      </div>
      <div class="adm-list-stack">
        ${
          filtered.length
            ? filtered
                .map(
                  (l) => `
                  <div class="adm-list-row">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
                      <strong style="font-size:0.75rem;">${escapeHtml(PURPOSE_LABELS[l.purpose] || l.purpose)}</strong>
                      <span class="adm-lock-badge" style="background:${l.status === 'sent' ? '#BBF7D0' : '#FECACA'};">${l.status === 'sent' ? 'Berhasil' : 'Gagal'}</span>
                    </div>
                    <div class="adm-hint">Ke: ${escapeHtml(l.recipient_masked)} &bull; ${new Date(l.created_at).toLocaleString('id-ID')}</div>
                    ${l.reason ? `<div style="font-size:0.74rem;color:#334155;">${escapeHtml(l.reason)}</div>` : ''}
                  </div>`
                )
                .join('')
            : '<p class="adm-hint">Belum ada riwayat pengiriman email yang sesuai filter.</p>'
        }
      </div>
    </div>
  `;

  container.querySelector('[data-log-purpose]')?.addEventListener('change', (e) => {
    state.logFilterPurpose = e.target.value;
    renderLogsSubTab(container, adapter, state);
  });
  container.querySelector('[data-log-status]')?.addEventListener('change', (e) => {
    state.logFilterStatus = e.target.value;
    renderLogsSubTab(container, adapter, state);
  });
}
