/**
 * CONTROLLER MODE ADMIN WYSIWYG — PT IZBIKEN MATAHARI ABADI (TAHAP 2)
 * -------------------------------------------------------------------
 * Seluruh operasi edit memodifikasi objek JSON `siteContent` (draft),
 * lalu me-render ulang tampilan secara konsisten.
 *
 * Fitur lengkap Tahap 2:
 * 1. Login Demo PBKDF2 WebCrypto (dengan banner merah permanen MODE DEMO)
 * 2. Edit teks langsung (inline) + Mini-toolbar (B, I, Tautan, Ukuran, Warna, Rata)
 * 3. Klik gambar/logo -> Ganti (Unggah WebP maks 1600px / URL / Pustaka), Potong/Zoom, Alt, Hapus
 * 4. Ganti logo langsung ke Header, Footer, Favicon, dan Decal Helm 3D sekaligus
 * 5. Pengelola Menu (tambah, ubah, drag urutkan, sembunyikan, hapus, submenu dropdown)
 * 6. Tambah Section & Halaman Baru
 * 7. Pustaka 19 Widget
 * 8. Panel Pengaturan Tiap Widget & Section (isi, warna, padding, rata, span 1-4, animasi, desktop/HP, duplikat, kunci, hapus)
 * 9. Drag & Drop Section dan Widget (SortableJS) + tarik tepi resize lebar widget
 * 10. Undo / Redo (Ctrl+Z / Ctrl+Y) 50 langkah + Reset ke bawaan + Mode Pratinjau pengunjung
 * 11. Draft otomatis vs Terbitkan + Riwayat 10 versi terbitan dengan Kembalikan
 * 12. Tema & Pengaturan Helm 3D (tampil/sembunyi, panjang scroll, putaran, unggah GLB, decal)
 * 13. Pengaturan Situs + Pustaka Media (IndexedDB) + Ekspor Situs Statis ZIP (JSZip)
 * 14. Pengelola Akun Demo & log aktivitas lokal
 */

import { WIDGET_CATALOG, createWidget, createSection, createId } from './defaultContent.js';
import { deepClone } from './storageAdapter.js';
import { sanitizeInlineRichText, sanitizeUrl, escapeHtml } from './sanitizer.js';
import {
  validateImageFile,
  compressImageToWebP,
  openImageCropperModal,
  formatBytes,
} from './mediaTools.js';
import { exportStaticSiteZip } from './exporter.js';
import { openForgotAccountOtpModal, renderEmailTab } from './adminEmailTab.js';
import { openFaceEnrollModal } from './faceRecovery.js';
import { getWidgetPreviewSvg } from './widgetPreviews.js';

const MAX_UNDO_STEPS = 50;

/**
 * Helper membaca/menulis nilai nested di objek JSON berdasarkan path titik (mis. "sections.0.widgets.1.data.title").
 */
function setByPath(obj, path, value) {
  const parts = String(path).split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const key = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i];
    if (cur[key] === undefined || cur[key] === null) return false;
    cur = cur[key];
  }
  const last = /^\d+$/.test(parts[parts.length - 1]) ? Number(parts[parts.length - 1]) : parts[parts.length - 1];
  cur[last] = value;
  return true;
}

function getByPath(obj, path) {
  const parts = String(path).split('.');
  let cur = obj;
  for (const p of parts) {
    if (cur === undefined || cur === null) return undefined;
    cur = cur[/^\d+$/.test(p) ? Number(p) : p];
  }
  return cur;
}

export class AdminController {
  constructor({ adapter, app }) {
    this.adapter = adapter;
    this.app = app;

    this.isActive = false;
    this.previewMode = false;
    this.sidebarCollapsed = false;
    this.sidebarWide = false;
    this.activeTab = 'editor'; // editor | menu | theme | site | media | email | history | account
    this.emailTabState = {};
    this.auditFilter = 'all';

    this.draft = null;
    this.isDirty = false;
    this.selectedSectionId = null;
    this.selectedWidgetId = null;
    this.selectedHero = false;

    this.undoStack = [];
    this.redoStack = [];
    this.sortables = [];
    this.activeInlineEl = null;
    this.savedSelectionRange = null;

    this.topbarEl = null;
    this.sidebarEl = null;
    this.richToolbarEl = null;
    this.previewPillEl = null;
    this.heroEditPillEl = null;

    this._boundKeydown = this._onKeydown.bind(this);
    this._boundCanvasClick = this._onCanvasClick.bind(this);
    this._boundInlineFocus = this._onInlineFocus.bind(this);
    this._boundInlineBlur = this._onInlineBlur.bind(this);
    this._boundResizeStart = this._onResizePointerDown.bind(this);
    this._boundActivity = () => this.adapter.touchSession();
  }

  /**
   * Membuka alur masuk Mode Admin: jika sudah ada sesi aktif langsung masuk, jika belum tampilkan modal login.
   */
  async openEntry() {
    const session = await this.adapter.getSession();
    if (session) {
      await this.enterAdminMode();
      return;
    }
    await this.showLoginModal();
  }

  /**
   * Menampilkan layar login Mode Admin (otomatis menampilkan petunjuk login selama
   * username & password bawaan belum diubah di Mode Admin -> Tab Akun).
   */
  async showLoginModal() {
    document.querySelector('.adm-login-overlay')?.remove();

    const hint = (await this.adapter.getLoginHint?.()) || { show: false };

    let hintHtml = '';
    if (this.adapter.isDemo) {
      hintHtml = `
        <div class="adm-alert-demo">
          <strong>MODE DEMO, TIDAK AMAN, JANGAN DIPAKAI PUBLIK.</strong><br>
          ${this.adapter.fallbackReason ? `${escapeHtml(this.adapter.fallbackReason)}<br>` : 'Data disimpan lokal di browser (localStorage &amp; IndexedDB).'}
          ${
            hint.show
              ? `<div style="margin-top:0.55rem;padding-top:0.55rem;border-top:1px solid #FECACA;display:grid;gap:0.35rem;">
                  <strong>Petunjuk Login Sementara (Admin Awal):</strong>
                  <div>Username: <code>${escapeHtml(hint.username)}</code> &nbsp;|&nbsp; Password: <code>${escapeHtml(hint.password)}</code></div>
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-top:2px;">
                    <span style="font-size:0.71rem;opacity:0.9;">Otomatis hilang setelah username/password diubah di Tab <strong>Akun</strong>.</span>
                    <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-fill-default-login>Isi Otomatis</button>
                  </div>
                </div>`
              : ''
          }
        </div>`;
    } else if (hint.show) {
      hintHtml = `
        <div class="adm-card" style="background:#EFF6FF;border-color:#BFDBFE;color:#1E3A8A;font-size:0.78rem;line-height:1.55;">
          <strong>Petunjuk Login Awal (Mode Supabase):</strong>
          <span>Username awal: <code>${escapeHtml(hint.username || 'admin_izbiken')}</code> &mdash; gunakan password akun admin yang Anda buat di Supabase Auth.</span>
          <span style="font-size:0.72rem;color:#3B5998;">Petunjuk ini otomatis disembunyikan setelah Anda mengubah username atau password melalui Tab <strong>Akun</strong> di Mode Admin.</span>
        </div>`;
    }

    const overlay = document.createElement('div');
    overlay.className = 'adm-modal-overlay adm-login-overlay';
    overlay.innerHTML = `
      <div class="adm-modal" role="dialog" aria-modal="true" aria-label="Masuk Mode Admin">
        <div class="adm-modal__header">
          <h3>Masuk Mode Admin</h3>
          <button type="button" class="adm-icon-btn" data-close aria-label="Tutup">&times;</button>
        </div>
        <form class="adm-modal__body" data-login-form>
          ${hintHtml}
          <div class="adm-field">
            <label for="adm-login-user">Username</label>
            <input type="text" id="adm-login-user" name="username" required autocomplete="username" value="${hint.show && hint.username ? escapeHtml(hint.username) : ''}" placeholder="Masukkan username admin">
          </div>
          <div class="adm-field">
            <label for="adm-login-pass">Password</label>
            <input type="password" id="adm-login-pass" name="password" required autocomplete="current-password" placeholder="Masukkan password admin">
          </div>
          <div class="form-feedback" data-login-error role="alert"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-forgot-demo>Lupa akun? (OTP / Wajah)</button>
            <button type="submit" class="adm-btn adm-btn--primary">Masuk ke Mode Edit</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);

    const form = overlay.querySelector('[data-login-form]');
    const errEl = overlay.querySelector('[data-login-error]');
    const passInput = overlay.querySelector('#adm-login-pass');
    passInput?.focus();

    overlay.querySelector('[data-fill-default-login]')?.addEventListener('click', () => {
      if (hint.username) form.username.value = hint.username;
      if (hint.password) form.password.value = hint.password;
      passInput?.focus();
    });

    overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => overlay.remove()));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    overlay.querySelector('[data-forgot-demo]')?.addEventListener('click', () => {
      overlay.remove();
      openForgotAccountOtpModal({
        adapter: this.adapter,
        onBackToLogin: () => this.showLoginModal(),
      });
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = form.username.value.trim();
      const password = form.password.value;
      const res = await this.adapter.login(username, password);
      if (!res.ok) {
        errEl.className = 'form-feedback is-visible form-feedback--error';
        errEl.textContent = res.error || 'Username atau password salah.';
        return;
      }
      overlay.remove();
      await this.enterAdminMode();
    });
  }

  /**
   * Memasuki Mode Edit Langsung (WYSIWYG).
   */
  async enterAdminMode() {
    if (this.isActive) return;
    this.isActive = true;
    this.previewMode = false;
    this.draft = deepClone(await this.adapter.getDraft());
    this.isDirty = await this.adapter.hasUnpublishedChanges();
    this.undoStack = [];
    this.redoStack = [];
    this.selectedSectionId = null;
    this.selectedWidgetId = null;
    this.selectedHero = false;

    document.body.classList.add('is-admin-editing');
    this.mountAdminChrome();
    this.bindGlobalListeners();

    await this.app.render({
      content: this.draft,
      editMode: true,
      previewMode: false,
      selectedSectionId: this.selectedSectionId,
      selectedWidgetId: this.selectedWidgetId,
    });
    this.initDragAndDrop();
    this.renderTopbar();
    this.renderSidebar();
    this.app.showToast('Mode Admin WYSIWYG aktif. Klik teks atau gambar untuk mengedit langsung.');
  }

  /**
   * Keluar dari Mode Admin kembali ke tampilan pengunjung publik (memuat konten terbitan).
   */
  async exitAdminMode({ logout = false } = {}) {
    if (!this.isActive) return;
    if (logout) {
      await this.adapter.logout();
    }
    this.isActive = false;
    this.previewMode = false;
    this.destroySortables();
    this.unbindGlobalListeners();
    this.unmountAdminChrome();
    document.body.classList.remove('is-admin-editing', 'adm-sidebar-collapsed');

    const published = await this.adapter.getPublished();
    await this.app.render({
      content: published,
      editMode: false,
      previewMode: false,
    });
    this.app.showToast(logout ? 'Anda telah keluar dari Mode Admin.' : 'Kembali ke tampilan publik.');
  }

  /**
   * Memasang elemen UI Mode Admin (toolbar atas, panel samping, mini-toolbar teks, tombol edit hero).
   */
  mountAdminChrome() {
    this.unmountAdminChrome();

    this.topbarEl = document.createElement('div');
    this.topbarEl.className = 'adm-topbar';
    document.body.appendChild(this.topbarEl);

    this.sidebarEl = document.createElement('aside');
    this.sidebarEl.className = 'adm-sidebar';
    this.sidebarEl.setAttribute('aria-label', 'Panel Editor Admin');
    document.body.appendChild(this.sidebarEl);

    // Mini-toolbar format teks melayang (lengkap dengan palet warna cepat & color picker yang bekerja pasti!)
    this.richToolbarEl = document.createElement('div');
    this.richToolbarEl.className = 'adm-rich-toolbar';
    this.richToolbarEl.innerHTML = `
      <button type="button" class="adm-rich-btn" data-cmd="bold" title="Tebal"><strong>B</strong></button>
      <button type="button" class="adm-rich-btn" data-cmd="italic" title="Miring"><em>I</em></button>
      <button type="button" class="adm-rich-btn" data-cmd="link" title="Sisipkan Tautan">&#128279;</button>
      <span class="adm-rich-sep"></span>
      <button type="button" class="adm-rich-btn" data-size="0.88em" title="Ukuran Kecil">A-</button>
      <button type="button" class="adm-rich-btn" data-size="1.22em" title="Ukuran Besar">A+</button>
      <span class="adm-rich-sep"></span>
      <button type="button" class="adm-swatch-btn" data-swatch="#0B2A5B" style="background:#0B2A5B;" title="Navy"></button>
      <button type="button" class="adm-swatch-btn" data-swatch="#F26B1D" style="background:#F26B1D;" title="Oranye"></button>
      <button type="button" class="adm-swatch-btn" data-swatch="#1F5FBF" style="background:#1F5FBF;" title="Biru"></button>
      <button type="button" class="adm-swatch-btn" data-swatch="#D9363E" style="background:#D9363E;" title="Merah"></button>
      <button type="button" class="adm-swatch-btn" data-swatch="#475569" style="background:#475569;" title="Abu"></button>
      <button type="button" class="adm-swatch-btn" data-swatch="#FFFFFF" style="background:#FFFFFF;" title="Putih"></button>
      <input type="color" class="adm-rich-color" data-color value="#F26B1D" title="Pilih Warna Teks Lain">
      <span class="adm-rich-sep"></span>
      <button type="button" class="adm-rich-btn" data-align="left" title="Rata Kiri">&#8676;</button>
      <button type="button" class="adm-rich-btn" data-align="center" title="Rata Tengah">&#8596;</button>
      <button type="button" class="adm-rich-btn" data-align="right" title="Rata Kanan">&#8677;</button>
    `;
    this.richToolbarEl.addEventListener('mousedown', (e) => {
      // Simpan seleksi teks saat ini sebelum tombol/color picker diklik
      this._saveCurrentSelection();
      if (e.target.tagName !== 'INPUT') e.preventDefault();
    });
    this.richToolbarEl.addEventListener('click', (e) => this._handleRichToolbarClick(e));
    this.richToolbarEl.querySelector('[data-color]')?.addEventListener('input', (e) => {
      this._applyInlineTextColor(e.target.value);
    });
    document.body.appendChild(this.richToolbarEl);

    // Tombol pintas pengaturan Hero & Gambar Latar (karena Hero terkunci #1)
    const heroStage = document.getElementById('hero-stage');
    if (heroStage) {
      this.heroEditPillEl = document.createElement('div');
      this.heroEditPillEl.className = 'adm-hero-edit-pill';
      this.heroEditPillEl.innerHTML = `
        <button type="button" class="adm-btn adm-btn--dark" data-edit-hero-btn>&#9881; Atur Teks &amp; Gambar Latar Hero</button>
      `;
      this.heroEditPillEl.querySelector('[data-edit-hero-btn]')?.addEventListener('click', () => {
        this.selectedHero = true;
        this.selectedSectionId = null;
        this.selectedWidgetId = null;
        this.activeTab = 'editor';
        this.renderSidebar();
      });
      heroStage.appendChild(this.heroEditPillEl);
    }
  }

  unmountAdminChrome() {
    this.topbarEl?.remove();
    this.sidebarEl?.remove();
    this.richToolbarEl?.remove();
    this.previewPillEl?.remove();
    this.heroEditPillEl?.remove();
    this.topbarEl = null;
    this.sidebarEl = null;
    this.richToolbarEl = null;
    this.previewPillEl = null;
    this.heroEditPillEl = null;
  }

  bindGlobalListeners() {
    document.addEventListener('keydown', this._boundKeydown);
    document.addEventListener('click', this._boundCanvasClick);
    document.addEventListener('focusin', this._boundInlineFocus);
    document.addEventListener('focusout', this._boundInlineBlur);
    document.addEventListener('pointerdown', this._boundResizeStart);
    window.addEventListener('mousemove', this._boundActivity, { passive: true });
    window.addEventListener('keydown', this._boundActivity, { passive: true });
  }

  unbindGlobalListeners() {
    document.removeEventListener('keydown', this._boundKeydown);
    document.removeEventListener('click', this._boundCanvasClick);
    document.removeEventListener('focusin', this._boundInlineFocus);
    document.removeEventListener('focusout', this._boundInlineBlur);
    document.removeEventListener('pointerdown', this._boundResizeStart);
    window.removeEventListener('mousemove', this._boundActivity);
    window.removeEventListener('keydown', this._boundActivity);
  }

  /**
   * Merekam snapshot sebelum mutasi JSON agar Undo/Redo bekerja hingga 50 langkah.
   */
  pushUndoSnapshot() {
    this.undoStack.push(deepClone(this.draft));
    if (this.undoStack.length > MAX_UNDO_STEPS) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  /**
   * Memodifikasi JSON `draft`, menyimpan otomatis ke adapter, lalu me-render ulang tampilan & panel.
   */
  async mutateDraft(mutatorFn, { rerenderCanvas = true, rerenderSidebar = true, recordUndo = true } = {}) {
    if (recordUndo) this.pushUndoSnapshot();
    mutatorFn(this.draft);
    this.isDirty = true;
    await this.adapter.saveDraft(this.draft);
    this.renderTopbar();

    if (rerenderCanvas) {
      await this.refreshCanvas();
    }
    if (rerenderSidebar) {
      this.renderSidebar();
    }
  }

  async refreshCanvas() {
    this.destroySortables();
    await this.app.render({
      content: this.draft,
      editMode: this.isActive,
      previewMode: this.previewMode,
      selectedSectionId: this.selectedSectionId,
      selectedWidgetId: this.selectedWidgetId,
    });
    if (this.isActive && !this.previewMode) {
      this.initDragAndDrop();
    }
  }

  async undo() {
    if (!this.undoStack.length) return;
    this.redoStack.push(deepClone(this.draft));
    this.draft = this.undoStack.pop();
    this.isDirty = true;
    await this.adapter.saveDraft(this.draft);
    await this.refreshCanvas();
    this.renderTopbar();
    this.renderSidebar();
    this.app.showToast('Perubahan dibatalkan (Undo).');
  }

  async redo() {
    if (!this.redoStack.length) return;
    this.undoStack.push(deepClone(this.draft));
    this.draft = this.redoStack.pop();
    this.isDirty = true;
    await this.adapter.saveDraft(this.draft);
    await this.refreshCanvas();
    this.renderTopbar();
    this.renderSidebar();
    this.app.showToast('Perubahan diulangi (Redo).');
  }

  /**
   * Mendapatkan array sections aktif (beranda atau halaman tambahan yang sedang dibuka).
   */
  getActiveSectionsRef() {
    const slug = this.app.getActivePageSlug();
    if (slug) {
      const page = (this.draft.pages || []).find((p) => p.slug === slug);
      if (page) return page.sections;
    }
    return this.draft.sections;
  }

  /**
   * Mengaktifkan/menonaktifkan mode Pratinjau sebagai pengunjung.
   */
  async togglePreviewMode(nextState) {
    this.previewMode = Boolean(nextState);
    if (this.previewMode) {
      this.destroySortables();
      document.body.classList.remove('is-admin-editing');
      if (this.topbarEl) this.topbarEl.style.display = 'none';
      if (this.sidebarEl) this.sidebarEl.style.display = 'none';
      if (this.richToolbarEl) this.richToolbarEl.classList.remove('is-open');
      if (this.heroEditPillEl) this.heroEditPillEl.style.display = 'none';

      this.previewPillEl?.remove();
      this.previewPillEl = document.createElement('div');
      this.previewPillEl.className = 'adm-preview-pill';
      this.previewPillEl.innerHTML = `
        <span>Mode Pratinjau Pengunjung</span>
        <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-exit-preview>Kembali ke Edit</button>
      `;
      this.previewPillEl.querySelector('[data-exit-preview]')?.addEventListener('click', () => {
        this.togglePreviewMode(false);
      });
      document.body.appendChild(this.previewPillEl);
    } else {
      this.previewPillEl?.remove();
      this.previewPillEl = null;
      document.body.classList.add('is-admin-editing');
      if (this.topbarEl) this.topbarEl.style.display = 'flex';
      if (this.sidebarEl) this.sidebarEl.style.display = 'flex';
      if (this.heroEditPillEl) this.heroEditPillEl.style.display = 'flex';
    }
    await this.refreshCanvas();
  }

  // ==================== TOOLBAR ATAS ====================
  renderTopbar() {
    if (!this.topbarEl) return;
    const activeSlug = this.app.getActivePageSlug();
    const pages = this.draft?.pages || [];

    this.topbarEl.innerHTML = `
      <div class="adm-topbar__group">
        <span class="adm-brand-pill">MODE ADMIN</span>
        <span class="adm-status-dot ${this.isDirty ? 'is-dirty' : ''}"></span>
        <span class="adm-status-text">${this.isDirty ? 'Draft belum terbit' : 'Tersinkronisasi'}</span>
        <select class="adm-page-select" data-top-page-select title="Pilih halaman yang diedit">
          <option value="" ${!activeSlug ? 'selected' : ''}>Halaman: Beranda</option>
          ${pages
            .map(
              (p) =>
                `<option value="${escapeHtml(p.slug)}" ${activeSlug === p.slug ? 'selected' : ''}>Halaman: ${escapeHtml(p.title)}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="adm-topbar__group">
        <button type="button" class="adm-btn adm-btn--dark" data-top-undo ${this.undoStack.length ? '' : 'disabled'} title="Undo (Ctrl+Z)">&#8630; Undo (${this.undoStack.length})</button>
        <button type="button" class="adm-btn adm-btn--dark" data-top-redo ${this.redoStack.length ? '' : 'disabled'} title="Redo (Ctrl+Y)">&#8631; Redo</button>
        <button type="button" class="adm-btn adm-btn--dark" data-top-preview>Pratinjau</button>
        <button type="button" class="adm-btn adm-btn--primary" data-top-publish>Terbitkan</button>
        <button type="button" class="adm-btn adm-btn--blue" data-top-export title="Unduh situs statis ZIP">Unduh ZIP</button>
        <button type="button" class="adm-btn adm-btn--dark" data-top-reset title="Kembalikan ke bawaan">Reset</button>
        <button type="button" class="adm-btn adm-btn--dark" data-top-wide-sidebar title="Perluas lebar panel editor">${this.sidebarWide ? 'Panel Normal' : 'Panel Luas'}</button>
        <button type="button" class="adm-btn adm-btn--dark" data-top-toggle-sidebar title="Tampilkan/Sembunyikan Panel">${this.sidebarCollapsed ? 'Buka Panel' : 'Lipat'}</button>
        <button type="button" class="adm-btn adm-btn--danger" data-top-logout>Keluar</button>
      </div>
    `;

    this.topbarEl.querySelector('[data-top-page-select]')?.addEventListener('change', async (e) => {
      const slug = e.target.value;
      window.location.hash = slug ? `#page/${slug}` : '#hero';
      await this.app.setActivePageSlug(slug);
      this.selectedSectionId = null;
      this.selectedWidgetId = null;
      await this.refreshCanvas();
      this.renderSidebar();
    });

    this.topbarEl.querySelector('[data-top-undo]')?.addEventListener('click', () => this.undo());
    this.topbarEl.querySelector('[data-top-redo]')?.addEventListener('click', () => this.redo());
    this.topbarEl.querySelector('[data-top-preview]')?.addEventListener('click', () => this.togglePreviewMode(true));

    this.topbarEl.querySelector('[data-top-publish]')?.addEventListener('click', async () => {
      const note = window.prompt('Catatan singkat versi terbitan (opsional):', 'Pembaruan konten') ?? null;
      if (note === null) return;
      await this.adapter.publish(this.draft, note || 'Terbitan manual');
      this.isDirty = false;
      this.renderTopbar();
      if (this.activeTab === 'history') this.renderSidebar();
      this.app.showToast('Konten berhasil diterbitkan untuk pengunjung publik.');
    });

    this.topbarEl.querySelector('[data-top-export]')?.addEventListener('click', async () => {
      this.app.showToast('Menyiapkan paket situs statis ZIP...');
      try {
        const published = await this.adapter.getPublished();
        const res = await exportStaticSiteZip({ content: published, adapter: this.adapter });
        this.app.showToast(`Situs statis berhasil diunduh (${res.filename}).`);
      } catch (err) {
        alert('Gagal mengekspor situs ZIP: ' + err.message);
      }
    });

    this.topbarEl.querySelector('[data-top-reset]')?.addEventListener('click', async () => {
      const ok = window.confirm(
        'Reset seluruh draft ke konten bawaan PT Izbiken Matahari Abadi? Perubahan yang belum diterbitkan akan diganti (Anda masih bisa Undo sebelum keluar).'
      );
      if (!ok) return;
      this.pushUndoSnapshot();
      this.draft = await this.adapter.resetToDefault();
      this.isDirty = true;
      this.selectedSectionId = null;
      this.selectedWidgetId = null;
      await this.refreshCanvas();
      this.renderTopbar();
      this.renderSidebar();
      this.app.showToast('Draft dikembalikan ke konten bawaan.');
    });

    this.topbarEl.querySelector('[data-top-wide-sidebar]')?.addEventListener('click', () => {
      this.sidebarWide = !this.sidebarWide;
      document.body.classList.toggle('adm-sidebar-wide', this.sidebarWide);
      this.renderTopbar();
    });

    this.topbarEl.querySelector('[data-top-toggle-sidebar]')?.addEventListener('click', () => {
      this.sidebarCollapsed = !this.sidebarCollapsed;
      document.body.classList.toggle('adm-sidebar-collapsed', this.sidebarCollapsed);
      this.renderTopbar();
    });

    this.topbarEl.querySelector('[data-top-logout]')?.addEventListener('click', () => {
      this.exitAdminMode({ logout: true });
    });
  }

  // ==================== INTERAKSI KANVAS & SHORTCUTS ====================
  _onKeydown(e) {
    if (!this.isActive || this.previewMode) return;
    const isMod = e.ctrlKey || e.metaKey;
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    const inEditable = document.activeElement?.isContentEditable;

    if (isMod && !inInput && !inEditable && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      this.undo();
    } else if (isMod && !inInput && !inEditable && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
      e.preventDefault();
      this.redo();
    }
  }

  async _onCanvasClick(e) {
    if (!this.isActive || this.previewMode) return;
    if (e.target.closest('.adm-sidebar, .adm-topbar, .adm-modal-overlay, .adm-rich-toolbar')) return;

    // 1. Aksi tombol chrome admin di kanvas
    const actionBtn = e.target.closest('[data-admin-action]');
    if (actionBtn) {
      e.preventDefault();
      e.stopPropagation();
      const action = actionBtn.getAttribute('data-admin-action');
      const secId = actionBtn.getAttribute('data-section-id');
      const widId = actionBtn.getAttribute('data-widget-id');
      const insertIdx = Number(actionBtn.getAttribute('data-insert-index'));

      if (action === 'add-section') {
        await this.mutateDraft((d) => {
          const list = this.getActiveSectionsRef();
          const newSec = createSection({ name: `Section ${list.length + 1}` });
          list.splice(Number.isNaN(insertIdx) ? list.length : insertIdx, 0, newSec);
          this.selectedSectionId = newSec.id;
          this.selectedWidgetId = null;
          this.selectedHero = false;
          this.activeTab = 'editor';
        });
      } else if (action === 'select-section') {
        this.selectedHero = false;
        this.selectedSectionId = secId;
        this.selectedWidgetId = null;
        this.activeTab = 'editor';
        await this.refreshCanvas();
        this.renderSidebar();
      } else if (action === 'duplicate-section') {
        await this.mutateDraft(() => {
          const list = this.getActiveSectionsRef();
          const idx = list.findIndex((s) => s.id === secId);
          if (idx < 0) return;
          const copy = deepClone(list[idx]);
          copy.id = createId('sec');
          copy.anchor = `${copy.anchor}-salinan`;
          copy.name = `${copy.name} (Salinan)`;
          copy.locked = false;
          copy.widgets = (copy.widgets || []).map((w) => ({ ...w, id: createId('w') }));
          list.splice(idx + 1, 0, copy);
        });
      } else if (action === 'delete-section') {
        if (!window.confirm('Hapus section ini beserta seluruh widget di dalamnya?')) return;
        await this.mutateDraft(() => {
          const list = this.getActiveSectionsRef();
          const idx = list.findIndex((s) => s.id === secId);
          if (idx >= 0 && !list[idx].locked) list.splice(idx, 1);
          if (this.selectedSectionId === secId) {
            this.selectedSectionId = null;
            this.selectedWidgetId = null;
          }
        });
      } else if (action === 'open-widget-picker') {
        this.openWidgetPickerModal(secId);
      } else if (action === 'select-widget') {
        this.selectedHero = false;
        this.selectedSectionId = secId;
        this.selectedWidgetId = widId;
        this.activeTab = 'editor';
        await this.refreshCanvas();
        this.renderSidebar();
      } else if (action === 'duplicate-widget') {
        await this.mutateDraft(() => {
          const sec = this.getActiveSectionsRef().find((s) => s.id === secId);
          if (!sec) return;
          const idx = sec.widgets.findIndex((w) => w.id === widId);
          if (idx < 0) return;
          const copy = deepClone(sec.widgets[idx]);
          copy.id = createId('w');
          copy.locked = false;
          sec.widgets.splice(idx + 1, 0, copy);
        });
      } else if (action === 'delete-widget') {
        await this.mutateDraft(() => {
          const sec = this.getActiveSectionsRef().find((s) => s.id === secId);
          if (!sec) return;
          const idx = sec.widgets.findIndex((w) => w.id === widId);
          if (idx >= 0 && !sec.widgets[idx].locked) sec.widgets.splice(idx, 1);
          if (this.selectedWidgetId === widId) this.selectedWidgetId = null;
        });
      }
      return;
    }

    // 2. Klik gambar / logo untuk Ganti, Potong/Zoom, Alt, Hapus
    const imgTarget = e.target.closest('[data-image-action]');
    if (imgTarget && !e.target.closest('[data-inline-edit]') && !e.target.closest('[data-admin-chrome]')) {
      e.preventDefault();
      e.stopPropagation();
      const kind = imgTarget.getAttribute('data-image-action');
      const widgetPath = imgTarget.getAttribute('data-widget-path');
      const itemIndex = imgTarget.getAttribute('data-item-index');
      this.openImageManagerModal({ kind, widgetPath, itemIndex: itemIndex !== null ? Number(itemIndex) : null });
      return;
    }

    // 3. Klik area widget memilih widget tersebut di panel samping
    const wShell = e.target.closest('.widget-shell');
    if (wShell) {
      const sId = wShell.getAttribute('data-section-id');
      const wId = wShell.getAttribute('data-widget-id');
      if (this.selectedWidgetId !== wId) {
        this.selectedHero = false;
        this.selectedSectionId = sId;
        this.selectedWidgetId = wId;
        this.activeTab = 'editor';
        document.querySelectorAll('.widget-shell.is-admin-selected').forEach((el) => el.classList.remove('is-admin-selected'));
        wShell.classList.add('is-admin-selected');
        this.renderSidebar();
      }
    }
  }

  // ==================== EDIT TEKS LANGSUNG + MINI-TOOLBAR ====================
  _onInlineFocus(e) {
    if (!this.isActive || this.previewMode) return;
    const el = e.target.closest('[data-inline-edit]');
    if (!el) return;
    this.activeInlineEl = el;
    this._positionRichToolbar(el);
  }

  _onInlineBlur(e) {
    if (!this.isActive || this.previewMode) return;
    const el = e.target.closest('[data-inline-edit]');
    if (!el) return;
    this._commitInlineText(el, true);
    window.setTimeout(() => {
      if (!document.activeElement?.closest('[data-inline-edit]') && !document.activeElement?.closest('.adm-rich-toolbar')) {
        this.richToolbarEl?.classList.remove('is-open');
      }
    }, 150);
  }

  _positionRichToolbar(el) {
    if (!this.richToolbarEl || !el) return;
    const rect = el.getBoundingClientRect();
    this.richToolbarEl.classList.add('is-open');
    const tbW = this.richToolbarEl.offsetWidth || 320;
    const top = Math.max(62, rect.top - 44);
    const left = Math.min(window.innerWidth - tbW - 16, Math.max(12, rect.left));
    this.richToolbarEl.style.top = `${top}px`;
    this.richToolbarEl.style.left = `${left}px`;
  }

  _saveCurrentSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && this.activeInlineEl && this.activeInlineEl.contains(sel.anchorNode)) {
      this.savedSelectionRange = sel.getRangeAt(0).cloneRange();
    }
  }

  _restoreSavedSelection() {
    if (!this.savedSelectionRange || !this.activeInlineEl) return false;
    try {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(this.savedSelectionRange);
      return !sel.isCollapsed;
    } catch {
      return false;
    }
  }

  _applyInlineTextColor(hexColor) {
    if (!this.activeInlineEl) return;
    this.activeInlineEl.focus();
    const hadSelection = this._restoreSavedSelection();

    if (hadSelection) {
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('foreColor', false, hexColor);
      } catch {
        // fallback di bawah
      }
    } else {
      // Jika tidak ada kata tertentu yang diblok, ubah warna SELURUH teks pada elemen yang sedang diklik
      const cleanInner = this.activeInlineEl.innerHTML;
      this.activeInlineEl.innerHTML = `<span style="color:${hexColor}">${cleanInner}</span>`;
    }
    this._commitInlineText(this.activeInlineEl, true);
  }

  _handleRichToolbarClick(e) {
    const btn = e.target.closest('button');
    if (!btn || !this.activeInlineEl) return;

    const swatch = btn.getAttribute('data-swatch');
    if (swatch) {
      this._applyInlineTextColor(swatch);
      return;
    }

    const cmd = btn.getAttribute('data-cmd');
    const size = btn.getAttribute('data-size');
    const align = btn.getAttribute('data-align');

    this.activeInlineEl.focus();
    const hadSelection = this._restoreSavedSelection();

    if (cmd === 'bold') {
      if (!hadSelection) document.execCommand('selectAll');
      document.execCommand('bold');
    } else if (cmd === 'italic') {
      if (!hadSelection) document.execCommand('selectAll');
      document.execCommand('italic');
    } else if (cmd === 'link') {
      const url = window.prompt('Masukkan URL tautan (https://... atau #bagian):', 'https://');
      if (url) {
        const safe = sanitizeUrl(url);
        if (!hadSelection) document.execCommand('selectAll');
        document.execCommand('createLink', false, safe);
      }
    } else if (size) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const span = document.createElement('span');
        span.style.fontSize = size;
        span.textContent = sel.toString();
        const range = sel.getRangeAt(0);
        range.deleteContents();
        range.insertNode(span);
      } else {
        this.activeInlineEl.innerHTML = `<span style="font-size:${size}">${this.activeInlineEl.innerHTML}</span>`;
      }
    } else if (align) {
      this.activeInlineEl.style.textAlign = align;
      const wShell = this.activeInlineEl.closest('.widget-shell');
      if (wShell) {
        const sec = this.getActiveSectionsRef().find((s) => s.id === wShell.getAttribute('data-section-id'));
        const w = sec?.widgets?.find((item) => item.id === wShell.getAttribute('data-widget-id'));
        if (w) w.style.align = align;
      }
    }

    this._commitInlineText(this.activeInlineEl, true);
  }

  async _commitInlineText(el, recordUndo) {
    if (!el) return;
    const path = el.getAttribute('data-inline-edit');
    if (!path) return;
    const cleanHtml = sanitizeInlineRichText(el.innerHTML);
    const prevVal = getByPath(this.draft, path);
    if (prevVal === cleanHtml) return;

    if (recordUndo) this.pushUndoSnapshot();
    setByPath(this.draft, path, cleanHtml);
    el.innerHTML = cleanHtml;
    this.isDirty = true;
    await this.adapter.saveDraft(this.draft);
    this.renderTopbar();
  }

  // ==================== DRAG & DROP (SORTABLEJS) + RESIZE LEBAR ====================
  destroySortables() {
    this.sortables.forEach((s) => s.destroy());
    this.sortables = [];
  }

  initDragAndDrop() {
    this.destroySortables();
    if (typeof window.Sortable !== 'function') return;

    const sectionsContainer = document.getElementById('dynamic-sections');
    if (sectionsContainer) {
      const secSortable = window.Sortable.create(sectionsContainer, {
        draggable: '.section-sortable-item',
        handle: '[data-section-drag-handle]',
        animation: 180,
        ghostClass: 'adm-sortable-ghost',
        chosenClass: 'adm-sortable-chosen',
        touchStartThreshold: 5,
        onEnd: async () => {
          const orderedIds = Array.from(sectionsContainer.querySelectorAll('.section-sortable-item')).map((el) =>
            el.getAttribute('data-section-wrapper')
          );
          await this.mutateDraft(
            () => {
              const list = this.getActiveSectionsRef();
              const byId = new Map(list.map((s) => [s.id, s]));
              const next = orderedIds.map((id) => byId.get(id)).filter(Boolean);
              list.splice(0, list.length, ...next);
            },
            { rerenderSidebar: false }
          );
        },
      });
      this.sortables.push(secSortable);
    }

    // Drag & drop widget di dalam dan antar section
    document.querySelectorAll('[data-widget-list]').forEach((gridEl) => {
      const wSortable = window.Sortable.create(gridEl, {
        group: 'izbiken-widgets',
        draggable: '.widget-shell:not(.is-locked)',
        handle: '[data-widget-drag-handle]',
        animation: 160,
        ghostClass: 'adm-sortable-ghost',
        chosenClass: 'adm-sortable-chosen',
        touchStartThreshold: 5,
        onEnd: async (evt) => {
          const fromSecId = evt.from.getAttribute('data-widget-list');
          const toSecId = evt.to.getAttribute('data-widget-list');
          const movedId = evt.item.getAttribute('data-widget-id');
          const toIndex = evt.newIndex;

          await this.mutateDraft(() => {
            const list = this.getActiveSectionsRef();
            const fromSec = list.find((s) => s.id === fromSecId);
            const toSec = list.find((s) => s.id === toSecId);
            if (!fromSec || !toSec) return;
            const oldIdx = fromSec.widgets.findIndex((w) => w.id === movedId);
            if (oldIdx < 0) return;
            const [moved] = fromSec.widgets.splice(oldIdx, 1);
            // Sesuaikan colSpan agar tidak melampaui jumlah kolom section tujuan
            moved.style.colSpan = Math.min(moved.style.colSpan || 1, toSec.columns || 4);
            toSec.widgets.splice(toIndex, 0, moved);
            this.selectedSectionId = toSecId;
            this.selectedWidgetId = moved.id;
          });
        },
      });
      this.sortables.push(wSortable);
    });
  }

  /**
   * Tarik tepi kanan widget untuk mengubah lebar kolom (colSpan) secara langsung.
   */
  _onResizePointerDown(e) {
    if (!this.isActive || this.previewMode) return;
    const edge = e.target.closest('[data-resize-widget]');
    if (!edge) return;

    e.preventDefault();
    const widgetId = edge.getAttribute('data-resize-widget');
    const secId = edge.getAttribute('data-section-id');
    const shell = edge.closest('.widget-shell');
    const grid = shell?.parentElement;
    if (!shell || !grid) return;

    const maxCols = Number(grid.getAttribute('data-max-cols')) || 4;
    const sec = this.getActiveSectionsRef().find((s) => s.id === secId);
    const widget = sec?.widgets?.find((w) => w.id === widgetId);
    if (!widget || widget.locked) return;

    const startX = e.clientX;
    const startSpan = widget.style.colSpan || 1;
    const colWidth = Math.max(80, grid.clientWidth / maxCols);
    let targetSpan = startSpan;
    edge.classList.add('is-resizing');

    const onMove = (mv) => {
      const deltaCols = Math.round((mv.clientX - startX) / colWidth);
      targetSpan = Math.max(1, Math.min(maxCols, startSpan + deltaCols));
      shell.style.setProperty('--w-span', String(targetSpan));
      const tag = shell.querySelector('.adm-widget-tag');
      if (tag) tag.textContent = `${widget.type} (${targetSpan}/${maxCols})`;
    };

    const onUp = async () => {
      edge.classList.remove('is-resizing');
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (targetSpan !== startSpan) {
        await this.mutateDraft(() => {
          widget.style.colSpan = targetSpan;
        });
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }

  // ==================== MODAL PUSTAKA 19 WIDGET ====================
  openWidgetPickerModal(sectionId) {
    const overlay = document.createElement('div');
    overlay.className = 'adm-modal-overlay';

    const renderTiles = (filterText = '') => {
      const q = filterText.trim().toLowerCase();
      const filtered = WIDGET_CATALOG.filter(
        (w) =>
          !q ||
          w.label.toLowerCase().includes(q) ||
          w.category.toLowerCase().includes(q) ||
          w.desc.toLowerCase().includes(q)
      );
      return filtered
        .map(
          (w) => `
          <button type="button" class="adm-widget-tile" data-pick-widget="${w.type}">
            <div class="adm-widget-tile__preview">${getWidgetPreviewSvg(w.type)}</div>
            <span class="adm-widget-tile__name">${escapeHtml(w.label)}</span>
            <span class="adm-widget-tile__desc">${escapeHtml(w.desc)}</span>
          </button>`
        )
        .join('');
    };

    overlay.innerHTML = `
      <div class="adm-modal adm-modal--lg" role="dialog" aria-modal="true" aria-label="Pustaka Widget">
        <div class="adm-modal__header">
          <h3>Pustaka Widget (19 Jenis)</h3>
          <button type="button" class="adm-icon-btn" data-close>&times;</button>
        </div>
        <div class="adm-modal__body">
          <div class="adm-field">
            <input type="text" placeholder="Cari widget (contoh: galeri, FAQ, tabel, statistik, peta, HTML)..." data-search-widget>
          </div>
          <div class="adm-widget-grid" data-widget-grid>${renderTiles()}</div>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const gridEl = overlay.querySelector('[data-widget-grid]');
    const searchEl = overlay.querySelector('[data-search-widget]');
    searchEl?.focus();

    searchEl?.addEventListener('input', () => {
      gridEl.innerHTML = renderTiles(searchEl.value);
    });

    gridEl.addEventListener('click', async (e) => {
      const tile = e.target.closest('[data-pick-widget]');
      if (!tile) return;
      const type = tile.getAttribute('data-pick-widget');
      overlay.remove();
      await this.mutateDraft(() => {
        const sec = this.getActiveSectionsRef().find((s) => s.id === sectionId);
        if (!sec) return;
        const w = createWidget(type);
        w.style.colSpan = Math.min(w.style.colSpan || 1, sec.columns || 4);
        sec.widgets.push(w);
        this.selectedSectionId = sec.id;
        this.selectedWidgetId = w.id;
        this.selectedHero = false;
        this.activeTab = 'editor';
      });
      this.app.showToast('Widget berhasil ditambahkan.');
    });

    overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => overlay.remove()));
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
  }

  // ==================== MODAL PENGELOLA GAMBAR & LOGO (UNGGAH, CROP/ZOOM, URL, PUSTAKA) ====================
  async openImageManagerModal({ kind, widgetPath = '', itemIndex = null }) {
    const mediaList = (await this.adapter.listMedia()).filter((m) => m.kind === 'image');

    let currentSrc = '';
    let currentMediaId = '';
    let currentAlt = '';
    let title = 'Kelola Gambar';
    let aspect = 4 / 3;

    if (kind === 'site-logo') {
      title = 'Ganti Logo Perusahaan (Header, Footer & Favicon)';
      currentSrc = this.draft.site.logoSrc || '';
      currentMediaId = this.draft.site.logoMediaId || '';
      currentAlt = `Logo ${this.draft.site.brandName}`;
      aspect = 1;
    } else if (kind === 'widget-image') {
      const w = getByPath(this.draft, widgetPath);
      currentSrc = w?.data?.src || '';
      currentMediaId = w?.data?.mediaId || '';
      currentAlt = w?.data?.alt || '';
    } else if (kind === 'project-image') {
      const w = getByPath(this.draft, widgetPath);
      currentSrc = w?.data?.imageSrc || '';
      currentMediaId = w?.data?.mediaId || '';
      currentAlt = w?.data?.imageAlt || '';
      aspect = 16 / 10;
    } else if (kind === 'gallery-item') {
      const item = getByPath(this.draft, `${widgetPath}.data.items.${itemIndex}`);
      currentSrc = item?.src || '';
      currentMediaId = item?.mediaId || '';
      currentAlt = item?.alt || '';
      aspect = 16 / 9;
    } else if (kind === 'logo-strip-item') {
      const item = getByPath(this.draft, `${widgetPath}.data.items.${itemIndex}`);
      currentSrc = item?.src || '';
      currentMediaId = item?.mediaId || '';
      currentAlt = item?.name || '';
      aspect = 2;
    }

    const resolvedCurrent = await this.adapter.resolveMediaUrl(currentMediaId, currentSrc);

    const overlay = document.createElement('div');
    overlay.className = 'adm-modal-overlay';
    overlay.innerHTML = `
      <div class="adm-modal adm-modal--lg" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="adm-modal__header">
          <h3>${escapeHtml(title)}</h3>
          <button type="button" class="adm-icon-btn" data-close>&times;</button>
        </div>
        <div class="adm-modal__body">
          <div class="adm-card">
            <div class="adm-card__title">Unggah dari Perangkat (Otomatis Kompres WebP maks 1600px)</div>
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-file-input>
              <label class="adm-field-inline"><input type="checkbox" data-crop-first checked> Buka Potong &amp; Zoom</label>
            </div>
            ${
              resolvedCurrent
                ? `<div style="display:flex;gap:0.5rem;align-items:center;margin-top:0.35rem;">
                    <img src="${escapeHtml(sanitizeUrl(resolvedCurrent, { allowDataImage: true }))}" alt="" style="height:56px;border-radius:8px;border:1px solid #CBD5E1;background:#F1F5F9;">
                    <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-crop-existing>Potong &amp; Zoom Gambar Saat Ini</button>
                    <button type="button" class="adm-btn adm-btn--danger-solid adm-btn--sm" data-remove-img>Hapus Gambar</button>
                  </div>`
                : ''
            }
          </div>

          <div class="adm-card">
            <div class="adm-card__title">Atau Masukkan URL Gambar &amp; Teks Alt</div>
            <div class="adm-field">
              <label>URL Gambar (https://... atau assets/...)</label>
              <input type="text" data-url-input value="${escapeHtml(currentSrc)}" placeholder="https://contoh.com/gambar.webp">
            </div>
            <div class="adm-field">
              <label>Teks Alt (Aksesibilitas &amp; SEO)</label>
              <input type="text" data-alt-input value="${escapeHtml(currentAlt)}" placeholder="Deskripsi singkat gambar">
            </div>
            ${
              kind === 'site-logo'
                ? `<label class="adm-field-inline"><input type="checkbox" data-sync-favicon checked> Terapkan juga ke Favicon tab browser</label>`
                : ''
            }
            <div>
              <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-apply-url>Terapkan URL &amp; Alt</button>
            </div>
          </div>

          ${
            mediaList.length
              ? `<div class="adm-card">
                  <div class="adm-card__title">Pilih dari Pustaka Media (${mediaList.length})</div>
                  <div class="adm-media-grid">
                    ${mediaList
                      .map(
                        (m) => `
                        <button type="button" class="adm-media-item" data-pick-media="${escapeHtml(m.id)}">
                          <div class="adm-media-item__thumb"><img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.name)}"></div>
                          <div class="adm-media-item__info">
                            <span class="adm-media-item__name">${escapeHtml(m.name)}</span>
                            <span class="adm-media-item__meta">${m.width}x${m.height} &bull; ${formatBytes(m.size)}</span>
                          </div>
                        </button>`
                      )
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const altInput = overlay.querySelector('[data-alt-input]');
    const urlInput = overlay.querySelector('[data-url-input]');
    const syncFavCheckbox = overlay.querySelector('[data-sync-favicon]');

    const applyImageTarget = async ({ src = '', mediaId = '', alt = '' }) => {
      await this.mutateDraft(() => {
        if (kind === 'site-logo') {
          this.draft.site.logoSrc = src;
          this.draft.site.logoMediaId = mediaId;
          if (syncFavCheckbox?.checked) {
            this.draft.site.faviconSrc = src;
            this.draft.site.faviconMediaId = mediaId;
          }
        } else if (kind === 'widget-image') {
          const w = getByPath(this.draft, widgetPath);
          if (w) {
            w.data.src = src;
            w.data.mediaId = mediaId;
            if (alt !== undefined) w.data.alt = alt;
          }
        } else if (kind === 'project-image') {
          const w = getByPath(this.draft, widgetPath);
          if (w) {
            w.data.imageSrc = src;
            w.data.mediaId = mediaId;
            if (alt !== undefined) w.data.imageAlt = alt;
          }
        } else if (kind === 'gallery-item') {
          const item = getByPath(this.draft, `${widgetPath}.data.items.${itemIndex}`);
          if (item) {
            item.src = src;
            item.mediaId = mediaId;
            if (alt !== undefined) item.alt = alt;
          }
        } else if (kind === 'logo-strip-item') {
          const item = getByPath(this.draft, `${widgetPath}.data.items.${itemIndex}`);
          if (item) {
            item.src = src;
            item.mediaId = mediaId;
            if (alt) item.name = alt;
          }
        }
      });

      overlay.remove();
      this.app.showToast('Gambar berhasil diperbarui.');
    };

    // Unggah file baru
    overlay.querySelector('[data-file-input]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const check = validateImageFile(file);
      if (!check.ok) {
        alert(check.error);
        return;
      }
      const wantCrop = overlay.querySelector('[data-crop-first]')?.checked;
      let processed;
      try {
        if (wantCrop) {
          processed = await openImageCropperModal(file, { aspectRatio: aspect });
          if (!processed) return;
        } else {
          processed = await compressImageToWebP(file);
        }
        const saved = await this.adapter.saveMedia({
          blob: processed.blob,
          name: file.name.replace(/\.[^.]+$/, '') + '.webp',
          mimeType: processed.mimeType,
          kind: 'image',
          width: processed.width,
          height: processed.height,
        });
        await applyImageTarget({ src: '', mediaId: saved.id, alt: altInput?.value.trim() || file.name });
      } catch (err) {
        alert('Gagal memproses gambar: ' + err.message);
      }
    });

    // Crop gambar saat ini
    overlay.querySelector('[data-crop-existing]')?.addEventListener('click', async () => {
      if (!resolvedCurrent) return;
      const cropped = await openImageCropperModal(resolvedCurrent, { aspectRatio: aspect });
      if (!cropped) return;
      const saved = await this.adapter.saveMedia({
        blob: cropped.blob,
        name: `cropped_${Date.now()}.webp`,
        mimeType: cropped.mimeType,
        kind: 'image',
        width: cropped.width,
        height: cropped.height,
      });
      await applyImageTarget({ src: '', mediaId: saved.id, alt: altInput?.value.trim() || currentAlt });
    });

    // Hapus gambar
    overlay.querySelector('[data-remove-img]')?.addEventListener('click', async () => {
      await applyImageTarget({ src: '', mediaId: '', alt: altInput?.value.trim() || '' });
    });

    // Terapkan URL
    overlay.querySelector('[data-apply-url]')?.addEventListener('click', async () => {
      const rawUrl = urlInput?.value.trim() || '';
      const safe = rawUrl ? sanitizeUrl(rawUrl, { allowDataImage: true }) : '';
      await applyImageTarget({
        src: safe,
        mediaId: rawUrl ? '' : currentMediaId,
        alt: altInput?.value.trim() || '',
      });
    });

    // Pilih dari pustaka media
    overlay.querySelectorAll('[data-pick-media]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const medId = btn.getAttribute('data-pick-media');
        await applyImageTarget({ src: '', mediaId: medId, alt: altInput?.value.trim() || currentAlt });
      });
    });

    overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => overlay.remove()));
  }

  // ==================== PANEL SAMPING (TABS & INSPECTOR) ====================
  async renderSidebar() {
    if (!this.sidebarEl) return;

    const tabs = [
      { id: 'editor', label: 'Editor' },
      { id: 'menu', label: 'Menu' },
      { id: 'theme', label: 'Tema/Hero' },
      { id: 'site', label: 'Situs' },
      { id: 'media', label: 'Media' },
      { id: 'email', label: 'Email' },
      { id: 'history', label: 'Riwayat' },
      { id: 'account', label: 'Akun' },
    ];

    this.sidebarEl.innerHTML = `
      <div class="adm-tabs">
        ${tabs
          .map(
            (t) =>
              `<button type="button" class="adm-tab-btn ${this.activeTab === t.id ? 'is-active' : ''}" data-tab="${t.id}">${t.label}</button>`
          )
          .join('')}
      </div>
      <div class="adm-sidebar__body" id="adm-sidebar-body"></div>
    `;

    this.sidebarEl.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.getAttribute('data-tab');
        this.renderSidebar();
      });
    });

    const body = this.sidebarEl.querySelector('#adm-sidebar-body');
    if (!body) return;

    if (this.activeTab === 'editor') this.renderEditorTab(body);
    else if (this.activeTab === 'menu') this.renderMenuAndPagesTab(body);
    else if (this.activeTab === 'theme') await this.renderThemeAndHeroTab(body);
    else if (this.activeTab === 'site') this.renderSiteSettingsTab(body);
    else if (this.activeTab === 'media') await this.renderMediaLibraryTab(body);
    else if (this.activeTab === 'email') {
      await renderEmailTab({
        body,
        adapter: this.adapter,
        showToast: (msg) => this.app.showToast(msg),
        state: this.emailTabState,
      });
    }
    else if (this.activeTab === 'history') await this.renderHistoryAndMessagesTab(body);
    else if (this.activeTab === 'account') await this.renderAccountTab(body);
  }

  // --- TAB 1: EDITOR KONTEKSTUAL (WIDGET / SECTION / HERO) ---
  renderEditorTab(body) {
    if (this.selectedHero) {
      const h = this.draft.hero;
      body.innerHTML = `
        <div class="adm-card">
          <div class="adm-card__title">Pengaturan Teks &amp; Tampilan Hero (Terkunci #1)</div>
          <p class="adm-hint">Ubah teks, warna, perataan, tinggi, serta gambar latar Hero langsung dari sini.</p>
          <div class="adm-field"><label>Label Kecil Atas</label><input type="text" data-hero="badge" value="${escapeHtml(h.badge || '')}"></div>
          <div class="adm-field"><label>Tagline / Judul Utama</label><textarea data-hero="title">${escapeHtml(h.title || '')}</textarea></div>
          <div class="adm-field"><label>Subjudul Pengantar</label><textarea data-hero="subtitle">${escapeHtml(h.subtitle || '')}</textarea></div>
          <div class="adm-field-row">
            <div class="adm-field"><label>Label Tombol Aksi</label><input type="text" data-hero="ctaLabel" value="${escapeHtml(h.ctaLabel || '')}"></div>
            <div class="adm-field"><label>Tujuan Tombol</label><input type="text" data-hero="ctaHref" value="${escapeHtml(h.ctaHref || '')}"></div>
          </div>
          <div class="adm-field-row">
            <div class="adm-field">
              <label>Perataan Teks Hero</label>
              <select data-hero="textAlign">
                <option value="left" ${h.textAlign !== 'center' ? 'selected' : ''}>Rata Kiri (Korporat)</option>
                <option value="center" ${h.textAlign === 'center' ? 'selected' : ''}>Rata Tengah</option>
              </select>
            </div>
            <div class="adm-field">
              <label>Tinggi Area Hero</label>
              <select data-hero="heightMode">
                <option value="full" ${h.heightMode !== 'compact' ? 'selected' : ''}>Penuh (1 Layar)</option>
                <option value="compact" ${h.heightMode === 'compact' ? 'selected' : ''}>Sedang (Ringkas)</option>
              </select>
            </div>
          </div>
          <div class="adm-field-row">
            <div class="adm-field">
              <label>Warna Teks Hero</label>
              <div class="adm-color-row">
                <input type="color" data-hero="textColor" value="${escapeHtml(h.textColor || '#FFFFFF')}">
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-hero-clear="textColor">Reset</button>
              </div>
            </div>
            <div class="adm-field">
              <label>Warna Tombol CTA</label>
              <div class="adm-color-row">
                <input type="color" data-hero="ctaColor" value="${escapeHtml(h.ctaColor || '#F26B1D')}">
                <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-hero-clear="ctaColor">Reset</button>
              </div>
            </div>
          </div>
          <button type="button" class="adm-btn adm-btn--primary adm-btn--full" data-goto-hero-bg>Kelola Gambar Latar / Slideshow Hero &rarr;</button>
        </div>
      `;
      body.querySelectorAll('[data-hero]').forEach((inp) => {
        const evt = inp.type === 'color' ? 'input' : 'change';
        inp.addEventListener(evt, () => {
          const key = inp.getAttribute('data-hero');
          this.mutateDraft(
            (d) => {
              d.hero[key] = inp.value;
            },
            { rerenderSidebar: false, recordUndo: evt === 'change' }
          );
        });
      });
      body.querySelectorAll('[data-hero-clear]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const key = btn.getAttribute('data-hero-clear');
          this.mutateDraft((d) => {
            d.hero[key] = '';
          });
        });
      });
      body.querySelector('[data-goto-hero-bg]')?.addEventListener('click', () => {
        this.activeTab = 'theme';
        this.renderSidebar();
      });
      return;
    }

    const sections = this.getActiveSectionsRef();
    const sec = sections.find((s) => s.id === this.selectedSectionId);
    const widget = sec?.widgets?.find((w) => w.id === this.selectedWidgetId);

    if (sec && widget) {
      this.renderWidgetInspector(body, sec, widget);
      return;
    }

    if (sec) {
      this.renderSectionInspector(body, sec);
      return;
    }

    // Panduan cepat jika belum ada yang dipilih
    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">Editor Langsung (WYSIWYG)</div>
        <p class="adm-hint">
          &bull; <strong>Klik langsung teks mana pun</strong> di halaman untuk mengedit beserta mini-toolbar format.<br>
          &bull; <strong>Klik gambar atau logo</strong> untuk mengganti, potong/zoom, atau ubah teks alt.<br>
          &bull; <strong>Klik widget atau "Atur Section"</strong> untuk membuka pengaturannya di panel ini.<br>
          &bull; <strong>Tarik pegangan &#x2630;</strong> untuk memindahkan urutan, atau <strong>tarik tepi kanan widget</strong> untuk mengatur lebar kolom.
        </p>
        <button type="button" class="adm-btn adm-btn--outline" data-quick-hero>Atur Teks &amp; Gambar Latar Hero</button>
        <button type="button" class="adm-btn adm-btn--primary" data-quick-add-sec>+ Tambah Section Baru</button>
      </div>
    `;
    body.querySelector('[data-quick-hero]')?.addEventListener('click', () => {
      this.selectedHero = true;
      this.renderSidebar();
    });
    body.querySelector('[data-quick-add-sec]')?.addEventListener('click', () => {
      this.mutateDraft(() => {
        const list = this.getActiveSectionsRef();
        const ns = createSection({ name: `Section ${list.length + 1}` });
        list.push(ns);
        this.selectedSectionId = ns.id;
      });
    });
  }

  renderSectionInspector(body, sec) {
    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">
          <span>Pengaturan Section</span>
          <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-sec-add-w>+ Widget</button>
        </div>
        <div class="adm-field"><label>Nama Section</label><input type="text" data-sec-prop="name" value="${escapeHtml(sec.name)}"></div>
        <div class="adm-field"><label>Anchor ID (tautan #...)</label><input type="text" data-sec-prop="anchor" value="${escapeHtml(sec.anchor)}"></div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Jumlah Kolom (1-4)</label>
            <select data-sec-prop="columns">
              ${[1, 2, 3, 4].map((n) => `<option value="${n}" ${Number(sec.columns) === n ? 'selected' : ''}>${n} Kolom</option>`).join('')}
            </select>
          </div>
          <div class="adm-field">
            <label>Jarak Vertikal</label>
            <select data-sec-prop="paddingY">
              <option value="compact" ${sec.paddingY === 'compact' ? 'selected' : ''}>Ringkas</option>
              <option value="normal" ${sec.paddingY === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="spacious" ${sec.paddingY === 'spacious' ? 'selected' : ''}>Lapang</option>
            </select>
          </div>
        </div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Latar Section</label>
            <select data-sec-prop="bgVariant">
              <option value="white" ${sec.bgVariant === 'white' ? 'selected' : ''}>Putih</option>
              <option value="light" ${sec.bgVariant === 'light' ? 'selected' : ''}>Off-White</option>
              <option value="custom" ${sec.bgVariant === 'custom' ? 'selected' : ''}>Warna Kustom</option>
            </select>
          </div>
          <div class="adm-field">
            <label>Warna Kustom</label>
            <input type="color" data-sec-prop="customBg" value="${escapeHtml(sec.customBg || '#F7F8FA')}">
          </div>
        </div>
        <label class="adm-field-inline">
          <span>Tampilkan Section di Publik</span>
          <input type="checkbox" data-sec-check="visible" ${sec.visible !== false ? 'checked' : ''}>
        </label>
        <label class="adm-field-inline">
          <span>Kunci Section (Cegah Hapus)</span>
          <input type="checkbox" data-sec-check="locked" ${sec.locked ? 'checked' : ''}>
        </label>
      </div>
    `;

    body.querySelector('[data-sec-add-w]')?.addEventListener('click', () => this.openWidgetPickerModal(sec.id));
    body.querySelectorAll('[data-sec-prop]').forEach((el) => {
      el.addEventListener('change', () => {
        const prop = el.getAttribute('data-sec-prop');
        const val = prop === 'columns' ? Number(el.value) : el.value;
        this.mutateDraft(() => {
          sec[prop] = val;
          if (prop === 'columns') {
            sec.widgets.forEach((w) => {
              w.style.colSpan = Math.min(w.style.colSpan || 1, val);
            });
          }
        });
      });
    });
    body.querySelectorAll('[data-sec-check]').forEach((el) => {
      el.addEventListener('change', () => {
        const prop = el.getAttribute('data-sec-check');
        this.mutateDraft(() => {
          sec[prop] = el.checked;
        });
      });
    });
  }

  renderWidgetInspector(body, sec, widget) {
    const st = widget.style || {};
    const maxCols = Number(sec.columns) || 4;
    const d = widget.data || {};
    const secIdx = this.getActiveSectionsRef().findIndex((s) => s.id === sec.id);
    const wIdx = sec.widgets.findIndex((w) => w.id === widget.id);
    const activeSlug = this.app.getActivePageSlug();
    const pIdx = activeSlug ? (this.draft.pages || []).findIndex((p) => p.slug === activeSlug) : -1;
    const widgetPath = pIdx >= 0 ? `pages.${pIdx}.sections.${secIdx}.widgets.${wIdx}` : `sections.${secIdx}.widgets.${wIdx}`;

    const paletteQuick = ['#0B2A5B', '#F26B1D', '#1F5FBF', '#D9363E', '#475569', '#FFFFFF', '#F4F6F9'];

    // Form isi lengkap & jelas untuk SEMUA 19 tipe widget
    let specificHtml = '';
    if (widget.type === 'heading') {
      specificHtml = `
        <div class="adm-field"><label>Label Kecil Atas (Eyebrow)</label><input type="text" data-w-data="eyebrow" value="${escapeHtml(d.eyebrow || '')}"></div>
        <div class="adm-field"><label>Judul Utama</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Subjudul / Pengantar</label><textarea data-w-data="lead">${escapeHtml(d.lead || '')}</textarea></div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Tingkat Judul</label>
            <select data-w-data="level">
              ${['h1', 'h2', 'h3', 'h4'].map((lv) => `<option value="${lv}" ${(d.level || 'h2') === lv ? 'selected' : ''}>${lv.toUpperCase()}</option>`).join('')}
            </select>
          </div>
          <label class="adm-field-inline" style="align-self:end;padding-bottom:6px;">
            <span>Garis Aksen Oranye</span>
            <input type="checkbox" data-w-datacheck="showRule" ${d.showRule !== false ? 'checked' : ''}>
          </label>
        </div>`;
    } else if (widget.type === 'text') {
      specificHtml = `
        <div class="adm-field"><label>Judul Kotak Teks (Opsional)</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Isi Teks (bisa juga klik langsung di halaman untuk format tebal/warna)</label><textarea data-w-data="html" style="min-height:110px;">${escapeHtml(d.html || '')}</textarea></div>`;
    } else if (widget.type === 'image') {
      specificHtml = `
        <button type="button" class="adm-btn adm-btn--primary adm-btn--full" data-open-w-img="widget-image">Ganti / Unggah / Potong Foto</button>
        <div class="adm-field"><label>Keterangan Foto (Caption)</label><input type="text" data-w-data="caption" value="${escapeHtml(d.caption || '')}"></div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Teks Alt (SEO)</label><input type="text" data-w-data="alt" value="${escapeHtml(d.alt || '')}"></div>
          <div class="adm-field">
            <label>Rasio Bingkai</label>
            <select data-w-data="aspectRatio">
              <option value="4 / 3" ${(d.aspectRatio || '4 / 3') === '4 / 3' ? 'selected' : ''}>4 : 3 (Standar)</option>
              <option value="16 / 9" ${d.aspectRatio === '16 / 9' ? 'selected' : ''}>16 : 9 (Lebar)</option>
              <option value="3 / 2" ${d.aspectRatio === '3 / 2' ? 'selected' : ''}>3 : 2 (Foto)</option>
              <option value="1 / 1" ${d.aspectRatio === '1 / 1' ? 'selected' : ''}>1 : 1 (Persegi)</option>
            </select>
          </div>
        </div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Judul Pojok Bawah (Opsional)</label><input type="text" data-w-data="cornerTitle" value="${escapeHtml(d.cornerTitle || '')}"></div>
          <div class="adm-field"><label>Lencana Pojok (Opsional)</label><input type="text" data-w-data="cornerBadge" value="${escapeHtml(d.cornerBadge || '')}"></div>
        </div>`;
    } else if (widget.type === 'service_card') {
      specificHtml = `
        <div class="adm-field-row">
          <div class="adm-field"><label>Nomor Urut</label><input type="text" data-w-data="number" value="${escapeHtml(d.number || '01')}"></div>
          <div class="adm-field">
            <label>Ikon Kartu</label>
            <select data-w-data="icon">
              <option value="helmet" ${d.icon === 'helmet' ? 'selected' : ''}>Helm Proyek</option>
              <option value="wrench" ${d.icon === 'wrench' ? 'selected' : ''}>Teknik / Mekanikal</option>
              <option value="building" ${d.icon === 'building' ? 'selected' : ''}>Gedung / Sipil</option>
              <option value="shield" ${d.icon === 'shield' ? 'selected' : ''}>Perisai / Keselamatan</option>
              <option value="gear" ${d.icon === 'gear' ? 'selected' : ''}>Industri / Operasional</option>
              <option value="bolt" ${d.icon === 'bolt' ? 'selected' : ''}>Energi / Elektrikal</option>
            </select>
          </div>
        </div>
        <div class="adm-field"><label>Judul Layanan / Keunggulan</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Deskripsi</label><textarea data-w-data="description">${escapeHtml(d.description || '')}</textarea></div>`;
    } else if (widget.type === 'project_card') {
      specificHtml = `
        <button type="button" class="adm-btn adm-btn--primary adm-btn--full" data-open-w-img="project-image">Ganti / Unggah / Potong Foto Proyek</button>
        <div class="adm-field-row">
          <div class="adm-field"><label>Kategori</label><input type="text" data-w-data="category" value="${escapeHtml(d.category || '')}"></div>
          <div class="adm-field"><label>Lokasi / Tahun</label><input type="text" data-w-data="metaRight" value="${escapeHtml(d.metaRight || '')}"></div>
        </div>
        <div class="adm-field"><label>Nama Proyek</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Ringkasan Lingkup Pekerjaan</label><textarea data-w-data="description">${escapeHtml(d.description || '')}</textarea></div>`;
    } else if (widget.type === 'testimonial') {
      specificHtml = `
        <div class="adm-field"><label>Kutipan Testimoni</label><textarea data-w-data="quote">${escapeHtml(d.quote || '')}</textarea></div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Nama Narasumber</label><input type="text" data-w-data="author" value="${escapeHtml(d.author || '')}"></div>
          <div class="adm-field"><label>Jabatan / Instansi</label><input type="text" data-w-data="role" value="${escapeHtml(d.role || '')}"></div>
        </div>`;
    } else if (widget.type === 'banner') {
      specificHtml = `
        <div class="adm-field"><label>Judul Banner</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Deskripsi Banner</label><textarea data-w-data="description">${escapeHtml(d.description || '')}</textarea></div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Label Tombol CTA</label><input type="text" data-w-data="ctaLabel" value="${escapeHtml(d.ctaLabel || '')}"></div>
          <div class="adm-field"><label>Tujuan CTA</label><input type="text" data-w-data="ctaHref" value="${escapeHtml(d.ctaHref || '')}"></div>
        </div>
        <div class="adm-list-stack">
          <label style="font-size:0.76rem;font-weight:700;color:#334155;">Daftar Info Samping</label>
          ${(d.metaItems || [])
            .map(
              (m, i) => `
              <div class="adm-list-row">
                <div class="adm-field-row">
                  <input type="text" data-w-arr="metaItems.${i}.label" value="${escapeHtml(m.label || '')}" placeholder="Label">
                  <input type="text" data-w-arr="metaItems.${i}.value" value="${escapeHtml(m.value || '')}" placeholder="Nilai">
                </div>
              </div>`
            )
            .join('')}
        </div>`;
    } else if (widget.type === 'contact_form') {
      specificHtml = `
        <div class="adm-field"><label>Judul Formulir</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Subjudul Formulir</label><textarea data-w-data="subtitle">${escapeHtml(d.subtitle || '')}</textarea></div>
        <div class="adm-field"><label>Label Tombol Kirim</label><input type="text" data-w-data="submitLabel" value="${escapeHtml(d.submitLabel || 'Kirim Pesan')}"></div>`;
    } else if (widget.type === 'button') {
      specificHtml = `
        <div class="adm-field"><label>Label Tombol</label><input type="text" data-w-data="label" value="${escapeHtml(d.label || '')}"></div>
        <div class="adm-field"><label>Tautan (URL / #section)</label><input type="text" data-w-data="href" value="${escapeHtml(d.href || '')}"></div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Gaya Tombol</label>
            <select data-w-data="variant">
              <option value="primary" ${d.variant !== 'outline' ? 'selected' : ''}>Utama (Oranye)</option>
              <option value="outline" ${d.variant === 'outline' ? 'selected' : ''}>Garis Luar</option>
            </select>
          </div>
          <label class="adm-field-inline" style="align-self:end;padding-bottom:6px;">
            <span>Buka Tab Baru</span>
            <input type="checkbox" data-w-datacheck="openNewTab" ${d.openNewTab ? 'checked' : ''}>
          </label>
        </div>`;
    } else if (widget.type === 'video') {
      specificHtml = `
        <div class="adm-field"><label>Judul Video</label><input type="text" data-w-data="title" value="${escapeHtml(d.title || '')}"></div>
        <div class="adm-field"><label>Tautan Video YouTube</label><input type="url" data-w-data="youtubeUrl" value="${escapeHtml(d.youtubeUrl || '')}" placeholder="https://www.youtube.com/watch?v=..."></div>
        <div class="adm-field"><label>Keterangan Video</label><input type="text" data-w-data="caption" value="${escapeHtml(d.caption || '')}"></div>`;
    } else if (widget.type === 'map') {
      specificHtml = `
        <label class="adm-field-inline"><span>Tampilkan Kartu Info Kontak Perusahaan</span><input type="checkbox" data-w-datacheck="showCompanyContactCard" ${d.showCompanyContactCard ? 'checked' : ''}></label>
        <p class="adm-hint">Alamat, nomor WhatsApp, dan email perusahaan diubah lewat Tab <strong>Situs</strong>.</p>
        <div class="adm-field"><label>Alamat / Query Google Maps</label><textarea data-w-data="query">${escapeHtml(d.query || '')}</textarea></div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Tinggi Peta (px)</label><input type="number" min="180" max="600" data-w-data="height" value="${Number(d.height) || 280}"></div>
          <div class="adm-field"><label>Label Tombol</label><input type="text" data-w-data="buttonLabel" value="${escapeHtml(d.buttonLabel || 'Buka Google Maps')}"></div>
        </div>`;
    } else if (widget.type === 'spacer') {
      specificHtml = `
        <div class="adm-field"><label>Tinggi Spacer (px)</label><input type="number" min="8" max="200" data-w-data="height" value="${Number(d.height) || 36}"></div>
        <label class="adm-field-inline"><span>Tampilkan Garis Pembatas</span><input type="checkbox" data-w-datacheck="showLine" ${d.showLine ? 'checked' : ''}></label>`;
    } else if (widget.type === 'custom_html') {
      specificHtml = `
        <div class="adm-field">
          <label>Kode HTML Kustom (Disanitasi DOMPurify)</label>
          <textarea data-w-data="html" style="min-height:150px;font-family:monospace;">${escapeHtml(d.html || '')}</textarea>
        </div>`;
    } else if (widget.type === 'stat_counter') {
      specificHtml = `
        <div class="adm-list-stack">
          ${(d.items || [])
            .map(
              (it, i) => `
              <div class="adm-list-row">
                <div class="adm-field-row">
                  <div class="adm-field"><label>Angka</label><input type="number" data-w-arr="items.${i}.value" value="${Number(it.value) || 0}"></div>
                  <div class="adm-field"><label>Akhiran</label><input type="text" data-w-arr="items.${i}.suffix" value="${escapeHtml(it.suffix || '')}" placeholder="+ / %"></div>
                </div>
                <div class="adm-field"><label>Label</label><input type="text" data-w-arr="items.${i}.label" value="${escapeHtml(it.label || '')}"></div>
              </div>`
            )
            .join('')}
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-add-list-item="stat">+ Tambah</button>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-pop-list-item>Hapus Terakhir</button>
          </div>
        </div>`;
    } else if (widget.type === 'faq') {
      specificHtml = `
        <div class="adm-list-stack">
          ${(d.items || [])
            .map(
              (it, i) => `
              <div class="adm-list-row">
                <div class="adm-field"><label>Pertanyaan #${i + 1}</label><input type="text" data-w-arr="items.${i}.question" value="${escapeHtml(it.question || '')}"></div>
                <div class="adm-field"><label>Jawaban</label><textarea data-w-arr="items.${i}.answer">${escapeHtml(it.answer || '')}</textarea></div>
              </div>`
            )
            .join('')}
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-add-list-item="faq">+ Tambah FAQ</button>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-pop-list-item>Hapus Terakhir</button>
          </div>
        </div>`;
    } else if (widget.type === 'timeline') {
      specificHtml = `
        <div class="adm-list-stack">
          ${(d.items || [])
            .map(
              (it, i) => `
              <div class="adm-list-row">
                <div class="adm-field-row">
                  <div class="adm-field"><label>Tahun</label><input type="text" data-w-arr="items.${i}.year" value="${escapeHtml(it.year || '')}"></div>
                  <div class="adm-field"><label>Judul</label><input type="text" data-w-arr="items.${i}.title" value="${escapeHtml(it.title || '')}"></div>
                </div>
                <div class="adm-field"><label>Deskripsi</label><textarea data-w-arr="items.${i}.description">${escapeHtml(it.description || '')}</textarea></div>
              </div>`
            )
            .join('')}
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-add-list-item="timeline">+ Tambah Linimasa</button>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-pop-list-item>Hapus Terakhir</button>
          </div>
        </div>`;
    } else if (widget.type === 'gallery' || widget.type === 'logo_strip') {
      const imgKind = widget.type === 'gallery' ? 'gallery-item' : 'logo-strip-item';
      const labelField = widget.type === 'gallery' ? 'caption' : 'name';
      specificHtml = `
        <div class="adm-list-stack">
          ${(d.items || [])
            .map(
              (it, i) => `
              <div class="adm-list-row">
                <div style="display:flex;gap:0.4rem;align-items:center;">
                  <input type="text" data-w-arr="items.${i}.${labelField}" value="${escapeHtml(it[labelField] || '')}" placeholder="Nama / Keterangan" style="flex:1;">
                  <button type="button" class="adm-btn adm-btn--blue adm-btn--sm" data-open-item-img="${imgKind}" data-item-idx="${i}">Foto</button>
                </div>
              </div>`
            )
            .join('')}
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-add-list-item="${widget.type}">+ Tambah Item</button>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-pop-list-item>Hapus Terakhir</button>
          </div>
        </div>`;
    } else if (widget.type === 'table') {
      specificHtml = `
        <div class="adm-field"><label>Judul Tabel</label><input type="text" data-w-data="caption" value="${escapeHtml(d.caption || '')}"></div>
        <p class="adm-hint">Klik sel tabel langsung di halaman untuk mengedit isi tiap kolom &amp; baris.</p>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-tbl-add-row>+ Baris</button>
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-tbl-add-col>+ Kolom</button>
        </div>`;
    }

    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">
          <span>Isi Widget: ${escapeHtml(widget.type)}</span>
          <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-back-sec>&larr; Section</button>
        </div>
        ${specificHtml}
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Tata Letak, Ukuran &amp; Warna</div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Lebar Kolom (1-${maxCols})</label>
            <select data-w-style="colSpan">
              ${Array.from({ length: maxCols }, (_, i) => i + 1)
                .map((n) => `<option value="${n}" ${Number(st.colSpan || 1) === n ? 'selected' : ''}>${n} dari ${maxCols} kolom</option>`)
                .join('')}
            </select>
          </div>
          <div class="adm-field">
            <label>Padding Dalam</label>
            <select data-w-style="padding">
              <option value="none" ${st.padding === 'none' ? 'selected' : ''}>Tanpa</option>
              <option value="sm" ${st.padding === 'sm' ? 'selected' : ''}>Kecil</option>
              <option value="md" ${st.padding === 'md' ? 'selected' : ''}>Sedang</option>
              <option value="lg" ${st.padding === 'lg' ? 'selected' : ''}>Besar</option>
            </select>
          </div>
        </div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Perataan Teks</label>
            <select data-w-style="align">
              <option value="left" ${st.align === 'left' ? 'selected' : ''}>Kiri</option>
              <option value="center" ${st.align === 'center' ? 'selected' : ''}>Tengah</option>
              <option value="right" ${st.align === 'right' ? 'selected' : ''}>Kanan</option>
            </select>
          </div>
          <div class="adm-field">
            <label>Ukuran Teks</label>
            <select data-w-style="fontSize">
              <option value="sm" ${st.fontSize === 'sm' ? 'selected' : ''}>Kecil</option>
              <option value="normal" ${(st.fontSize || 'normal') === 'normal' ? 'selected' : ''}>Normal</option>
              <option value="lg" ${st.fontSize === 'lg' ? 'selected' : ''}>Besar</option>
            </select>
          </div>
        </div>
        <div class="adm-field">
          <label>Animasi Masuk Saat Di-Scroll</label>
          <select data-w-style="animation">
            <option value="fade-up" ${st.animation === 'fade-up' ? 'selected' : ''}>Fade Up (Halus)</option>
            <option value="fade-in" ${st.animation === 'fade-in' ? 'selected' : ''}>Fade In</option>
            <option value="zoom-in" ${st.animation === 'zoom-in' ? 'selected' : ''}>Zoom In</option>
            <option value="none" ${st.animation === 'none' ? 'selected' : ''}>Tanpa Animasi</option>
          </select>
        </div>

        <div class="adm-field">
          <label>Warna Teks Widget</label>
          <div class="adm-color-row">
            <input type="color" data-w-color="textColor" value="${escapeHtml(st.textColor || '#0B2A5B')}">
            <div class="adm-color-presets">
              ${paletteQuick.map((c) => `<button type="button" class="adm-color-chip" data-quick-wcolor="textColor" data-hex="${c}" style="background:${c};" title="${c}"></button>`).join('')}
            </div>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-clear-color="textColor">Reset</button>
          </div>
        </div>

        <div class="adm-field">
          <label>Warna Latar Widget</label>
          <div class="adm-color-row">
            <input type="color" data-w-color="bgColor" value="${escapeHtml(st.bgColor || '#FFFFFF')}">
            <div class="adm-color-presets">
              ${paletteQuick.map((c) => `<button type="button" class="adm-color-chip" data-quick-wcolor="bgColor" data-hex="${c}" style="background:${c};" title="${c}"></button>`).join('')}
            </div>
            <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-clear-color="bgColor">Reset</button>
          </div>
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Visibilitas &amp; Aksi</div>
        <label class="adm-field-inline"><span>Sembunyikan di Desktop</span><input type="checkbox" data-w-stylecheck="hideDesktop" ${st.hideDesktop ? 'checked' : ''}></label>
        <label class="adm-field-inline"><span>Sembunyikan di HP</span><input type="checkbox" data-w-stylecheck="hideMobile" ${st.hideMobile ? 'checked' : ''}></label>
        <label class="adm-field-inline"><span>Kunci Widget</span><input type="checkbox" data-w-lock ${widget.locked ? 'checked' : ''}></label>
        <div style="display:flex;gap:0.5rem;margin-top:0.35rem;">
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-w-dup style="flex:1;">Duplikat</button>
          <button type="button" class="adm-btn adm-btn--danger-solid adm-btn--sm" data-w-del ${widget.locked ? 'disabled' : ''} style="flex:1;">Hapus</button>
        </div>
      </div>
    `;

    body.querySelector('[data-open-w-img]')?.addEventListener('click', (e) => {
      const kind = e.target.getAttribute('data-open-w-img');
      this.openImageManagerModal({ kind, widgetPath });
    });

    body.querySelectorAll('[data-open-item-img]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openImageManagerModal({
          kind: btn.getAttribute('data-open-item-img'),
          widgetPath,
          itemIndex: Number(btn.getAttribute('data-item-idx')),
        });
      });
    });

    body.querySelectorAll('[data-quick-wcolor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-quick-wcolor');
        const hex = btn.getAttribute('data-hex');
        const shell = document.querySelector(`.widget-shell[data-widget-id="${widget.id}"]`);
        if (shell) {
          if (k === 'textColor') {
            shell.style.setProperty('--w-text-color', hex);
            shell.classList.add('has-custom-text-color');
          } else {
            shell.style.setProperty('--w-bg-color', hex);
            shell.classList.add('has-custom-bg-color');
          }
        }
        this.mutateDraft(
          () => {
            widget.style[k] = hex;
          },
          { rerenderCanvas: false, rerenderSidebar: true }
        );
      });
    });

    body.querySelector('[data-back-sec]')?.addEventListener('click', () => {
      this.selectedWidgetId = null;
      this.renderSidebar();
    });

    body.querySelectorAll('[data-w-data]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-w-data');
        this.mutateDraft(() => {
          widget.data[k] = el.type === 'number' ? Number(el.value) : el.value;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-w-datacheck]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-w-datacheck');
        this.mutateDraft(() => {
          widget.data[k] = el.checked;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-w-arr]').forEach((el) => {
      el.addEventListener('change', () => {
        const p = el.getAttribute('data-w-arr');
        this.mutateDraft(() => {
          setByPath(widget.data, p, el.type === 'number' ? Number(el.value) : el.value);
        }, { rerenderSidebar: false });
      });
    });

    body.querySelector('[data-add-list-item]')?.addEventListener('click', (e) => {
      const kind = e.target.getAttribute('data-add-list-item');
      this.mutateDraft(() => {
        if (!Array.isArray(widget.data.items)) widget.data.items = [];
        if (kind === 'stat') widget.data.items.push({ value: 0, suffix: '', label: '[ISI: Metrik Baru]' });
        else if (kind === 'faq') widget.data.items.push({ question: '[ISI: Pertanyaan Baru?]', answer: '[ISI: Jawaban baru.]' });
        else if (kind === 'timeline') widget.data.items.push({ year: '[ISI: Tahun]', title: '[ISI: Tonggak Baru]', description: '[ISI: Deskripsi singkat.]' });
        else if (kind === 'gallery') widget.data.items.push({ src: '', mediaId: '', alt: '[ISI: Foto Baru]', caption: '[ISI: Keterangan foto baru]' });
        else if (kind === 'logo_strip') widget.data.items.push({ name: '[ISI: Mitra Baru]', src: '', mediaId: '' });
      });
    });

    body.querySelector('[data-pop-list-item]')?.addEventListener('click', () => {
      this.mutateDraft(() => {
        if (Array.isArray(widget.data.items) && widget.data.items.length > 1) {
          widget.data.items.pop();
        }
      });
    });

    body.querySelector('[data-tbl-add-row]')?.addEventListener('click', () => {
      this.mutateDraft(() => {
        const cols = (widget.data.headers || []).length || 3;
        widget.data.rows.push(Array.from({ length: cols }, () => '[ISI: Data]'));
      });
    });

    body.querySelector('[data-tbl-add-col]')?.addEventListener('click', () => {
      this.mutateDraft(() => {
        widget.data.headers.push('[ISI: Kolom]');
        widget.data.rows.forEach((r) => r.push('[ISI: Data]'));
      });
    });

    body.querySelectorAll('[data-w-style]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-w-style');
        this.mutateDraft(() => {
          widget.style[k] = k === 'colSpan' ? Number(el.value) : el.value;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-w-color]').forEach((el) => {
      const applyLiveWidgetColor = (recordUndo) => {
        const k = el.getAttribute('data-w-color');
        const val = el.value;
        // Terapkan langsung pada DOM agar tidak menutup color picker, lalu simpan ke JSON draft
        const shell = document.querySelector(`.widget-shell[data-widget-id="${widget.id}"]`);
        if (shell) {
          if (k === 'textColor') {
            shell.style.setProperty('--w-text-color', val);
            shell.classList.add('has-custom-text-color');
          } else if (k === 'bgColor') {
            shell.style.setProperty('--w-bg-color', val);
            shell.classList.add('has-custom-bg-color');
          }
        }
        this.mutateDraft(
          () => {
            widget.style[k] = val;
          },
          { rerenderCanvas: false, rerenderSidebar: false, recordUndo }
        );
      };
      el.addEventListener('input', () => applyLiveWidgetColor(false));
      el.addEventListener('change', () => applyLiveWidgetColor(true));
    });

    body.querySelectorAll('[data-clear-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.getAttribute('data-clear-color');
        this.mutateDraft(() => {
          widget.style[k] = '';
        });
      });
    });

    body.querySelectorAll('[data-w-stylecheck]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-w-stylecheck');
        this.mutateDraft(() => {
          widget.style[k] = el.checked;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelector('[data-w-lock]')?.addEventListener('change', (e) => {
      this.mutateDraft(() => {
        widget.locked = e.target.checked;
      });
    });

    body.querySelector('[data-w-dup]')?.addEventListener('click', () => {
      this.mutateDraft(() => {
        const idx = sec.widgets.findIndex((w) => w.id === widget.id);
        const copy = deepClone(widget);
        copy.id = createId('w');
        copy.locked = false;
        sec.widgets.splice(idx + 1, 0, copy);
        this.selectedWidgetId = copy.id;
      });
    });

    body.querySelector('[data-w-del]')?.addEventListener('click', () => {
      if (widget.locked) return;
      this.mutateDraft(() => {
        const idx = sec.widgets.findIndex((w) => w.id === widget.id);
        if (idx >= 0) sec.widgets.splice(idx, 1);
        this.selectedWidgetId = null;
      });
    });
  }

  // --- TAB 2: PENGELOLA MENU (TERMASUK SUBMENU DROPDOWN) & HALAMAN BARU ---
  renderMenuAndPagesTab(body) {
    const menus = this.draft.menus || [];
    const pages = this.draft.pages || [];

    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">
          <span>Pengelola Menu (Tarik &#x2630; untuk Urutkan)</span>
          <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-add-menu>+ Menu</button>
        </div>
        <div class="adm-list-stack" id="adm-menu-sortable">
          ${menus
            .map(
              (m, idx) => `
              <div class="adm-list-row" data-menu-id="${escapeHtml(m.id)}">
                <div class="adm-list-row__top">
                  <span class="adm-drag-handle" data-menu-drag style="background:#E2E8F0;color:#0F172A;">&#x2630;</span>
                  <input type="text" value="${escapeHtml(m.label)}" data-menu-field="label" data-idx="${idx}" style="flex:1;padding:0.3rem 0.45rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.78rem;">
                  <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-menu-vis="${idx}" title="Tampil/Sembunyi">${m.visible !== false ? 'Tampil' : 'Sembunyi'}</button>
                  <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-menu-del="${idx}" style="color:#D9363E;">&times;</button>
                </div>
                <div class="adm-field-row">
                  <select data-menu-field="type" data-idx="${idx}" style="padding:0.3rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.75rem;">
                    <option value="section" ${m.type === 'section' ? 'selected' : ''}>Section (#id)</option>
                    <option value="page" ${m.type === 'page' ? 'selected' : ''}>Halaman Baru</option>
                    <option value="url" ${m.type === 'url' ? 'selected' : ''}>URL Eksternal</option>
                  </select>
                  <input type="text" value="${escapeHtml(m.target)}" data-menu-field="target" data-idx="${idx}" placeholder="#tentang-kami / slug" style="padding:0.3rem 0.45rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.75rem;">
                </div>
                <div class="adm-submenu-box">
                  ${(m.children || [])
                    .map(
                      (sub, sIdx) => `
                      <div style="display:flex;gap:0.3rem;align-items:center;">
                        <input type="text" value="${escapeHtml(sub.label)}" data-sub-field="label" data-idx="${idx}" data-sidx="${sIdx}" placeholder="Nama submenu" style="flex:1;padding:0.25rem 0.4rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.73rem;">
                        <input type="text" value="${escapeHtml(sub.target)}" data-sub-field="target" data-idx="${idx}" data-sidx="${sIdx}" placeholder="#anchor / url" style="flex:1;padding:0.25rem 0.4rem;border:1px solid #CBD5E1;border-radius:6px;font-size:0.73rem;">
                        <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-sub-del="${idx}:${sIdx}" style="color:#D9363E;">&times;</button>
                      </div>`
                    )
                    .join('')}
                  <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-add-sub="${idx}" style="justify-self:start;">+ Submenu Dropdown</button>
                </div>
              </div>`
            )
            .join('')}
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">
          <span>Halaman Tambahan (${pages.length})</span>
          <button type="button" class="adm-btn adm-btn--blue adm-btn--sm" data-add-page>+ Halaman Baru</button>
        </div>
        ${
          pages.length
            ? `<div class="adm-list-stack">
                ${pages
                  .map(
                    (p, idx) => `
                    <div class="adm-list-row">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;">
                        <div><strong>${escapeHtml(p.title)}</strong><div class="adm-hint">#page/${escapeHtml(p.slug)}</div></div>
                        <div style="display:flex;gap:0.3rem;">
                          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-open-page="${escapeHtml(p.slug)}">Edit</button>
                          <button type="button" class="adm-btn adm-btn--danger-solid adm-btn--sm" data-del-page="${idx}">&times;</button>
                        </div>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '<p class="adm-hint">Belum ada halaman tambahan. Klik "+ Halaman Baru" untuk membuat halaman di luar Beranda.</p>'
        }
      </div>
    `;

    // Drag & drop urutan menu via SortableJS
    const menuListEl = body.querySelector('#adm-menu-sortable');
    if (menuListEl && typeof window.Sortable === 'function') {
      window.Sortable.create(menuListEl, {
        handle: '[data-menu-drag]',
        animation: 150,
        onEnd: () => {
          const ids = Array.from(menuListEl.querySelectorAll('[data-menu-id]')).map((el) => el.getAttribute('data-menu-id'));
          this.mutateDraft((d) => {
            const byId = new Map(d.menus.map((m) => [m.id, m]));
            d.menus = ids.map((id) => byId.get(id)).filter(Boolean);
          });
        },
      });
    }

    body.querySelector('[data-add-menu]')?.addEventListener('click', () => {
      this.mutateDraft((d) => {
        d.menus.push({ id: createId('menu'), label: 'Menu Baru', type: 'section', target: '#kontak', visible: true, children: [] });
      });
    });

    body.querySelectorAll('[data-menu-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.getAttribute('data-idx'));
        const field = el.getAttribute('data-menu-field');
        this.mutateDraft((d) => {
          if (d.menus[idx]) d.menus[idx][field] = el.value;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-menu-vis]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-menu-vis'));
        this.mutateDraft((d) => {
          d.menus[idx].visible = d.menus[idx].visible === false;
        });
      });
    });

    body.querySelectorAll('[data-menu-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-menu-del'));
        this.mutateDraft((d) => {
          d.menus.splice(idx, 1);
        });
      });
    });

    body.querySelectorAll('[data-add-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-add-sub'));
        this.mutateDraft((d) => {
          if (!Array.isArray(d.menus[idx].children)) d.menus[idx].children = [];
          d.menus[idx].children.push({ id: createId('sub'), label: 'Submenu Baru', type: 'section', target: '#tentang-kami', visible: true });
        });
      });
    });

    body.querySelectorAll('[data-sub-field]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.getAttribute('data-idx'));
        const sIdx = Number(el.getAttribute('data-sidx'));
        const field = el.getAttribute('data-sub-field');
        this.mutateDraft((d) => {
          if (d.menus[idx]?.children?.[sIdx]) d.menus[idx].children[sIdx][field] = el.value;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-sub-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [idx, sIdx] = btn.getAttribute('data-sub-del').split(':').map(Number);
        this.mutateDraft((d) => {
          d.menus[idx]?.children?.splice(sIdx, 1);
        });
      });
    });

    body.querySelector('[data-add-page]')?.addEventListener('click', async () => {
      const title = window.prompt('Judul halaman baru (mis. Karir atau Sertifikasi):');
      if (!title || !title.trim()) return;
      const slug = title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || createId('hal');
      await this.mutateDraft((d) => {
        if (!Array.isArray(d.pages)) d.pages = [];
        d.pages.push({
          id: createId('page'),
          slug,
          title: title.trim(),
          sections: [createSection({ name: `Konten ${title.trim()}` })],
        });
        d.menus.push({ id: createId('menu'), label: title.trim(), type: 'page', target: slug, visible: true, children: [] });
      });
      await this.app.setActivePageSlug(slug);
      this.renderTopbar();
      await this.refreshCanvas();
      this.renderSidebar();
    });

    body.querySelectorAll('[data-open-page]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const slug = btn.getAttribute('data-open-page');
        window.location.hash = `#page/${slug}`;
        await this.app.setActivePageSlug(slug);
        this.renderTopbar();
        await this.refreshCanvas();
      });
    });

    body.querySelectorAll('[data-del-page]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Hapus halaman tambahan ini?')) return;
        const idx = Number(btn.getAttribute('data-del-page'));
        const slug = this.draft.pages[idx]?.slug;
        await this.mutateDraft((d) => {
          d.pages.splice(idx, 1);
        });
        if (this.app.getActivePageSlug() === slug) {
          await this.app.setActivePageSlug('');
          window.location.hash = '#hero';
        }
        this.renderTopbar();
      });
    });
  }

  // --- TAB 3: PENGATURAN GAMBAR LATAR HERO (DIAM / SLIDESHOW) & TEMA ---
  async renderThemeAndHeroTab(body) {
    const t = this.draft.theme || {};
    if (!this.draft.hero.background || !Array.isArray(this.draft.hero.background.slides)) {
      this.draft.hero.background = { slides: [], intervalSeconds: 5, overlayOpacity: 0.56, kenBurns: true };
    }
    const bg = this.draft.hero.background;
    const slides = bg.slides;

    const resolvedSlides = [];
    for (const s of slides) {
      const url = await this.adapter.resolveMediaUrl(s.mediaId, s.src || '');
      resolvedSlides.push({ ...s, url });
    }

    const modeBadge =
      slides.length === 0
        ? '<span class="adm-lock-badge" style="background:#E2E8F0;color:#334155;">0 Gambar (Latar Navy)</span>'
        : slides.length === 1
        ? '<span class="adm-lock-badge" style="background:#BFDBFE;color:#1E3A8A;">1 Gambar (Diam / Statis)</span>'
        : `<span class="adm-lock-badge" style="background:#BBF7D0;color:#065F46;">${slides.length} Gambar (Slideshow ${bg.intervalSeconds || 5} dtk)</span>`;

    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">
          <span>Gambar Latar Hero</span>
          ${modeBadge}
        </div>
        <p class="adm-hint">
          &bull; <strong>1 gambar</strong>: tampil diam (statis).<br>
          &bull; <strong>2 atau lebih gambar</strong>: berganti otomatis setiap beberapa detik.
        </p>

        <div class="adm-field">
          <label>Unggah Gambar Baru (boleh pilih 1 atau lebih sekaligus)</label>
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple data-hero-bg-upload>
        </div>

        <div style="display:flex;gap:0.4rem;">
          <input type="url" data-hero-bg-url placeholder="Atau tempel URL gambar (https://...)" style="flex:1;padding:0.4rem 0.55rem;border:1px solid #CBD5E1;border-radius:7px;font-size:0.78rem;">
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-hero-bg-add-url>+ URL</button>
        </div>

        ${
          resolvedSlides.length
            ? `<div class="adm-list-stack">
                ${resolvedSlides
                  .map(
                    (s, i) => `
                    <div class="adm-list-row" style="display:flex;align-items:center;gap:0.55rem;">
                      <img src="${escapeHtml(sanitizeUrl(s.url, { allowDataImage: true }))}" alt="" style="width:68px;height:44px;object-fit:cover;border-radius:6px;border:1px solid #CBD5E1;flex-shrink:0;">
                      <div style="flex:1;min-width:0;">
                        <strong style="font-size:0.76rem;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Gambar #${i + 1}</strong>
                        <span class="adm-hint">${escapeHtml(s.alt || 'Latar Hero')}</span>
                      </div>
                      <div style="display:flex;gap:3px;">
                        <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-slide-up="${i}" ${i === 0 ? 'disabled' : ''} title="Naik">&uarr;</button>
                        <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-slide-down="${i}" ${i === resolvedSlides.length - 1 ? 'disabled' : ''} title="Turun">&darr;</button>
                        <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-slide-del="${i}" style="color:#D9363E;" title="Hapus">&times;</button>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : ''
        }

        <div class="adm-field">
          <label>Durasi Ganti Gambar: <strong data-int-val>${bg.intervalSeconds || 5} detik</strong> (aktif saat &ge; 2 gambar)</label>
          <input type="range" min="2" max="15" step="1" data-hero-interval value="${bg.intervalSeconds || 5}">
        </div>

        <div class="adm-field">
          <label>Kegelapan Overlay Teks: <strong data-ov-val>${Math.round((bg.overlayOpacity ?? 0.56) * 100)}%</strong></label>
          <input type="range" min="10" max="85" step="2" data-hero-overlay value="${Math.round((bg.overlayOpacity ?? 0.56) * 100)}">
        </div>

        <label class="adm-field-inline">
          <span>Efek Zoom Halus saat Slideshow (&ge; 2 gambar)</span>
          <input type="checkbox" data-hero-kenburns ${bg.kenBurns !== false ? 'checked' : ''}>
        </label>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Palet Warna, Header, Footer &amp; Tipografi</div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Latar Header</label><input type="color" data-theme="headerBg" value="${escapeHtml(t.headerBg || '#FFFFFF')}"></div>
          <div class="adm-field"><label>Latar Footer</label><input type="color" data-theme="footerBg" value="${escapeHtml(t.footerBg || '#061835')}"></div>
          <div class="adm-field"><label>Latar Halaman</label><input type="color" data-theme="bg" value="${escapeHtml(t.bg || '#F4F6F9')}"></div>
          <div class="adm-field"><label>Permukaan Kartu</label><input type="color" data-theme="surface" value="${escapeHtml(t.surface || '#FFFFFF')}"></div>
          <div class="adm-field"><label>Teks Navy</label><input type="color" data-theme="navy" value="${escapeHtml(t.navy || '#0B2A5B')}"></div>
          <div class="adm-field"><label>Aksen Oranye</label><input type="color" data-theme="primary" value="${escapeHtml(t.primary || '#F26B1D')}"></div>
          <div class="adm-field"><label>Biru Sekunder</label><input type="color" data-theme="secondary" value="${escapeHtml(t.secondary || '#1F5FBF')}"></div>
          <div class="adm-field"><label>Amber Detail</label><input type="color" data-theme="amber" value="${escapeHtml(t.amber || '#F7A935')}"></div>
        </div>
        <div class="adm-field">
          <label>Font Utama</label>
          <select data-theme="fontFamily">
            <option value="'Plus Jakarta Sans', 'Inter', sans-serif" ${String(t.fontFamily).includes('Plus Jakarta') ? 'selected' : ''}>Plus Jakarta Sans (Bawaan)</option>
            <option value="'Inter', sans-serif" ${String(t.fontFamily).startsWith("'Inter'") ? 'selected' : ''}>Inter</option>
            <option value="system-ui, -apple-system, 'Segoe UI', sans-serif" ${String(t.fontFamily).startsWith('system-ui') ? 'selected' : ''}>System UI Bersih</option>
          </select>
        </div>
        <div class="adm-field-row">
          <div class="adm-field">
            <label>Radius Sudut</label>
            <select data-theme="radiusScale">
              <option value="sharp" ${t.radiusScale === 'sharp' ? 'selected' : ''}>Tegas</option>
              <option value="normal" ${t.radiusScale === 'normal' ? 'selected' : ''}>Korporat (Bawaan)</option>
              <option value="rounded" ${t.radiusScale === 'rounded' ? 'selected' : ''}>Membulat</option>
            </select>
          </div>
          <div class="adm-field">
            <label>Bayangan</label>
            <select data-theme="shadowScale">
              <option value="none" ${t.shadowScale === 'none' ? 'selected' : ''}>Datar</option>
              <option value="soft" ${t.shadowScale === 'soft' ? 'selected' : ''}>Halus (Bawaan)</option>
              <option value="elevated" ${t.shadowScale === 'elevated' ? 'selected' : ''}>Tegas</option>
            </select>
          </div>
        </div>
      </div>
    `;

    // Unggah 1 atau beberapa gambar latar sekaligus (otomatis kompres WebP maks 1600px)
    body.querySelector('[data-hero-bg-upload]')?.addEventListener('change', async (e) => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      const added = [];
      for (const file of files) {
        const check = validateImageFile(file);
        if (!check.ok) {
          alert(`${file.name}: ${check.error}`);
          continue;
        }
        try {
          const processed = await compressImageToWebP(file);
          const saved = await this.adapter.saveMedia({
            blob: processed.blob,
            name: file.name.replace(/\.[^.]+$/, '') + '.webp',
            mimeType: processed.mimeType,
            kind: 'image',
            width: processed.width,
            height: processed.height,
          });
          added.push({ id: createId('hbg'), src: '', mediaId: saved.id, alt: file.name.replace(/\.[^.]+$/, '') });
        } catch (err) {
          alert('Gagal memproses gambar: ' + err.message);
        }
      }
      if (added.length) {
        await this.mutateDraft((d) => {
          d.hero.background.slides.push(...added);
        });
        const total = this.draft.hero.background.slides.length;
        this.app.showToast(
          total === 1
            ? '1 gambar latar ditambahkan (tampil diam / statis).'
            : `${added.length} gambar ditambahkan — slideshow aktif tiap ${this.draft.hero.background.intervalSeconds || 5} detik.`
        );
      }
    });

    // Tambah gambar latar lewat URL
    body.querySelector('[data-hero-bg-add-url]')?.addEventListener('click', async () => {
      const inp = body.querySelector('[data-hero-bg-url]');
      const raw = inp?.value.trim() || '';
      if (!raw) return;
      const safe = sanitizeUrl(raw, { allowDataImage: true });
      if (safe === '#') {
        alert('URL gambar tidak valid.');
        return;
      }
      await this.mutateDraft((d) => {
        d.hero.background.slides.push({ id: createId('hbg'), src: safe, mediaId: '', alt: 'Gambar latar Hero' });
      });
    });

    // Urutkan & hapus slide gambar latar
    body.querySelectorAll('[data-slide-up]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-slide-up'));
        if (idx <= 0) return;
        this.mutateDraft((d) => {
          const arr = d.hero.background.slides;
          [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
        });
      });
    });

    body.querySelectorAll('[data-slide-down]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-slide-down'));
        const arr = this.draft.hero.background.slides;
        if (idx >= arr.length - 1) return;
        this.mutateDraft((d) => {
          [d.hero.background.slides[idx], d.hero.background.slides[idx + 1]] = [
            d.hero.background.slides[idx + 1],
            d.hero.background.slides[idx],
          ];
        });
      });
    });

    body.querySelectorAll('[data-slide-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-slide-del'));
        this.mutateDraft((d) => {
          d.hero.background.slides.splice(idx, 1);
        });
      });
    });

    // Durasi ganti gambar (detik)
    const intInput = body.querySelector('[data-hero-interval]');
    const intVal = body.querySelector('[data-int-val]');
    intInput?.addEventListener('input', () => {
      if (intVal) intVal.textContent = `${intInput.value} detik`;
    });
    intInput?.addEventListener('change', () => {
      this.mutateDraft((d) => {
        d.hero.background.intervalSeconds = Number(intInput.value) || 5;
      });
    });

    // Kegelapan overlay (pratinjau langsung!)
    const ovInput = body.querySelector('[data-hero-overlay]');
    const ovVal = body.querySelector('[data-ov-val]');
    ovInput?.addEventListener('input', () => {
      const ratio = Number(ovInput.value) / 100;
      if (ovVal) ovVal.textContent = `${ovInput.value}%`;
      const ovEl = document.getElementById('hero-bg-overlay');
      if (ovEl) ovEl.style.setProperty('--hero-overlay', String(ratio));
    });
    ovInput?.addEventListener('change', () => {
      const ratio = Number(ovInput.value) / 100;
      this.mutateDraft(
        (d) => {
          d.hero.background.overlayOpacity = ratio;
        },
        { rerenderCanvas: false, rerenderSidebar: false }
      );
    });

    body.querySelector('[data-hero-kenburns]')?.addEventListener('change', (e) => {
      this.mutateDraft((d) => {
        d.hero.background.kenBurns = e.target.checked;
      });
    });

    body.querySelectorAll('[data-theme]').forEach((el) => {
      const k = el.getAttribute('data-theme');
      if (el.type === 'color') {
        const applyLiveTheme = (recordUndo) => {
          const val = el.value;
          const root = document.documentElement;
          const cssVarMap = {
            headerBg: '--color-header-bg',
            footerBg: '--color-navy-deep',
            bg: '--color-bg',
            surface: '--color-surface',
            navy: '--color-navy',
            primary: '--color-primary',
            secondary: '--color-secondary',
            amber: '--color-amber',
          };
          if (cssVarMap[k]) root.style.setProperty(cssVarMap[k], val);
          if (k === 'navy') {
            root.style.setProperty('--color-text', val);
          }
          if (k === 'primary') {
            root.style.setProperty('--color-primary-hover', val);
          }
          this.mutateDraft(
            (d) => {
              d.theme[k] = val;
            },
            { rerenderCanvas: false, rerenderSidebar: false, recordUndo }
          );
        };
        el.addEventListener('input', () => applyLiveTheme(false));
        el.addEventListener('change', () => applyLiveTheme(true));
      } else {
        el.addEventListener('change', () => {
          this.mutateDraft(
            (d) => {
              d.theme[k] = el.value;
            },
            { rerenderSidebar: false, recordUndo: true }
          );
        });
      }
    });
  }

  // --- TAB 4: PENGATURAN SITUS ---
  renderSiteSettingsTab(body) {
    const s = this.draft.site || {};
    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">Identitas, Logo &amp; SEO</div>
        <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-site-logo-btn>Ganti Logo (Header, Footer &amp; Favicon)</button>
        <div class="adm-field"><label>Nama Perusahaan</label><input type="text" data-site="legalName" value="${escapeHtml(s.legalName || '')}"></div>
        <div class="adm-field"><label>Nama Merek</label><input type="text" data-site="brandName" value="${escapeHtml(s.brandName || '')}"></div>
        <div class="adm-field"><label>Judul SEO (Tab Browser)</label><input type="text" data-site="seoTitle" value="${escapeHtml(s.seoTitle || '')}"></div>
        <div class="adm-field"><label>Deskripsi SEO</label><textarea data-site="seoDescription">${escapeHtml(s.seoDescription || '')}</textarea></div>
        <label class="adm-field-inline"><span>Tampilkan Saklar Bahasa ID / EN di Header</span><input type="checkbox" data-site-check="showLangSwitch" ${s.showLangSwitch !== false ? 'checked' : ''}></label>
        <div class="adm-field"><label>Deskripsi Footer</label><textarea data-site="footerNote">${escapeHtml(s.footerNote || '')}</textarea></div>
        <div class="adm-field"><label>Teks Hak Cipta Footer</label><input type="text" data-site="copyrightText" value="${escapeHtml(s.copyrightText || '')}"></div>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Kontak &amp; Lokasi</div>
        <div class="adm-field"><label>Alamat Lengkap</label><textarea data-site="address">${escapeHtml(s.address || '')}</textarea></div>
        <div class="adm-field-row">
          <div class="adm-field"><label>Telepon Tampilan</label><input type="text" data-site="phoneDisplay" value="${escapeHtml(s.phoneDisplay || '')}"></div>
          <div class="adm-field"><label>Nomor WhatsApp (62...)</label><input type="text" data-site="whatsappNumber" value="${escapeHtml(s.whatsappNumber || '')}"></div>
        </div>
        <div class="adm-field"><label>Email Resmi</label><input type="text" data-site="email" value="${escapeHtml(s.email || '')}"></div>
        <div class="adm-field"><label>Tautan Google Maps</label><input type="url" data-site="mapsUrl" value="${escapeHtml(s.mapsUrl || '')}"></div>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Tautan Media Sosial</div>
        ${(s.socials || [])
          .map(
            (soc, i) => `
            <div class="adm-field">
              <label>${escapeHtml(soc.platform)}</label>
              <input type="url" data-social-url="${i}" value="${escapeHtml(soc.url || '')}" placeholder="https://...">
            </div>`
          )
          .join('')}
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Kebijakan Privasi</div>
        <div class="adm-field">
          <textarea data-site="privacyPolicy" style="min-height:110px;">${escapeHtml(s.privacyPolicy || '')}</textarea>
        </div>
      </div>
    `;

    body.querySelector('[data-site-logo-btn]')?.addEventListener('click', () => {
      this.openImageManagerModal({ kind: 'site-logo' });
    });

    body.querySelectorAll('[data-site]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-site');
        this.mutateDraft((d) => {
          d.site[k] = el.value;
          if (k === 'whatsappNumber') {
            const digits = el.value.replace(/\D/g, '');
            if (digits) d.site.whatsappUrl = `https://wa.me/${digits}`;
          }
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-site-check]').forEach((el) => {
      el.addEventListener('change', () => {
        const k = el.getAttribute('data-site-check');
        this.mutateDraft((d) => {
          d.site[k] = el.checked;
        }, { rerenderSidebar: false });
      });
    });

    body.querySelectorAll('[data-social-url]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.getAttribute('data-social-url'));
        this.mutateDraft((d) => {
          if (d.site.socials[idx]) d.site.socials[idx].url = el.value.trim();
        }, { rerenderSidebar: false });
      });
    });
  }

  // --- TAB 5: PUSTAKA MEDIA (INDEXEDDB) ---
  async renderMediaLibraryTab(body) {
    const items = await this.adapter.listMedia();
    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">Unggah Media Baru</div>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-lib-upload>
        <p class="adm-hint">Gambar otomatis dikompres ke WebP (maks 1600px) dan disimpan di IndexedDB (Mode Demo).</p>
      </div>
      <div class="adm-card">
        <div class="adm-card__title">Pustaka Media (${items.length})</div>
        ${
          items.length
            ? `<div class="adm-media-grid">
                ${items
                  .map(
                    (m) => `
                    <div class="adm-media-item">
                      <div class="adm-media-item__thumb">
                        ${m.kind === 'image' ? `<img src="${escapeHtml(m.url)}" alt="${escapeHtml(m.name)}">` : '<strong>3D GLB</strong>'}
                      </div>
                      <div class="adm-media-item__info">
                        <span class="adm-media-item__name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
                        <span class="adm-media-item__meta">${formatBytes(m.size)}</span>
                        <div style="display:flex;gap:0.3rem;">
                          ${
                            m.kind === 'image'
                              ? `<button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-use-as-hero="${escapeHtml(m.id)}" title="Tambah ke latar Hero">+ Hero</button>
                                 <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-use-as-logo="${escapeHtml(m.id)}">Logo</button>`
                              : ''
                          }
                          <button type="button" class="adm-btn adm-btn--danger-solid adm-btn--sm" data-del-media="${escapeHtml(m.id)}">&times;</button>
                        </div>
                      </div>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '<p class="adm-hint">Belum ada gambar atau model 3D yang diunggah.</p>'
        }
      </div>
    `;

    body.querySelector('[data-lib-upload]')?.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      const check = validateImageFile(file);
      if (!check.ok) {
        alert(check.error);
        return;
      }
      const res = await compressImageToWebP(file);
      await this.adapter.saveMedia({
        blob: res.blob,
        name: file.name.replace(/\.[^.]+$/, '') + '.webp',
        mimeType: res.mimeType,
        kind: 'image',
        width: res.width,
        height: res.height,
      });
      this.app.showToast('Gambar tersimpan di Pustaka Media.');
      this.renderSidebar();
    });

    body.querySelectorAll('[data-use-as-hero]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const medId = btn.getAttribute('data-use-as-hero');
        await this.mutateDraft((d) => {
          if (!d.hero.background) d.hero.background = { slides: [], intervalSeconds: 5, overlayOpacity: 0.56, kenBurns: true };
          d.hero.background.slides.push({ id: createId('hbg'), src: '', mediaId: medId, alt: 'Latar Hero' });
        });
        const total = this.draft.hero.background.slides.length;
        this.app.showToast(
          total === 1
            ? 'Ditambahkan ke latar Hero (1 gambar — tampil diam).'
            : `Ditambahkan ke latar Hero (${total} gambar — slideshow otomatis aktif).`
        );
      });
    });

    body.querySelectorAll('[data-use-as-logo]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const medId = btn.getAttribute('data-use-as-logo');
        await this.mutateDraft((d) => {
          d.site.logoMediaId = medId;
          d.site.logoSrc = '';
          d.site.faviconMediaId = medId;
          d.site.faviconSrc = '';
        });
        this.app.showToast('Logo & favicon berhasil diperbarui.');
      });
    });

    body.querySelectorAll('[data-del-media]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!window.confirm('Hapus file ini dari Pustaka Media?')) return;
        await this.adapter.deleteMedia(btn.getAttribute('data-del-media'));
        this.renderSidebar();
      });
    });
  }

  // --- TAB 6: RIWAYAT 10 VERSI TERBITAN & PESAN FORM KONTAK ---
  async renderHistoryAndMessagesTab(body) {
    const history = await this.adapter.getHistory();
    const msgs = await this.adapter.getContactMessages();
    body.innerHTML = `
      <div class="adm-card">
        <div class="adm-card__title">Riwayat Versi Terbitan (Maks 10)</div>
        ${
          history.length
            ? `<div class="adm-list-stack">
                ${history
                  .map(
                    (v, i) => `
                    <div class="adm-list-row">
                      <div>
                        <strong>Versi #${history.length - i} — ${escapeHtml(v.note || 'Terbitan')}</strong>
                        <div class="adm-hint">${new Date(v.publishedAt).toLocaleString('id-ID')}</div>
                      </div>
                      <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-restore-ver="${escapeHtml(v.id)}">Kembalikan ke Draft</button>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '<p class="adm-hint">Belum ada riwayat terbitan. Tekan tombol "Terbitkan" di toolbar atas untuk menyimpan versi pertama.</p>'
        }
      </div>

      <div class="adm-card">
        <div class="adm-card__title">Pesan Masuk Form Kontak (${msgs.length})</div>
        ${
          msgs.length
            ? `<div class="adm-list-stack">
                ${msgs
                  .map(
                    (m) => `
                    <div class="adm-list-row">
                      <strong>${escapeHtml(m.name)} (${escapeHtml(m.contact)})</strong>
                      <div class="adm-hint">${escapeHtml(m.subject)} &bull; ${new Date(m.createdAt).toLocaleString('id-ID')}</div>
                      <p style="font-size:0.8rem;color:#334155;">${escapeHtml(m.message)}</p>
                    </div>`
                  )
                  .join('')}
              </div>`
            : '<p class="adm-hint">Belum ada pesan yang dikirim melalui formulir kontak.</p>'
        }
      </div>
    `;

    body.querySelectorAll('[data-restore-ver]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const verId = btn.getAttribute('data-restore-ver');
        this.pushUndoSnapshot();
        const restored = await this.adapter.restoreVersion(verId);
        if (!restored) return;
        this.draft = restored;
        this.isDirty = true;
        await this.refreshCanvas();
        this.renderTopbar();
        this.app.showToast('Versi lama dikembalikan ke Draft. Klik Terbitkan jika ingin menayangkannya.');
      });
    });
  }

  // --- TAB 8: AKUN ADMIN, PEMULIHAN WAJAH & LOG AUDIT ---
  async renderAccountTab(body) {
    const acc = await this.adapter.getAccountInfo();
    const faceStatus = await this.adapter.getFaceStatus();
    const logs = await this.adapter.getAuditLogs();

    const filterVal = this.auditFilter || 'all';
    const filteredLogs = logs.filter((l) => {
      if (filterVal === 'all') return true;
      const act = String(l.action || '').toLowerCase();
      if (filterVal === 'auth') return act.includes('login') || act.includes('logout') || act.includes('session') || act.includes('lock');
      if (filterVal === 'recovery') return act.includes('otp') || act.includes('face') || act.includes('password');
      if (filterVal === 'content') return act.includes('publish') || act.includes('restore') || act.includes('reset');
      if (filterVal === 'email') return act.includes('mail') || act.includes('recipient') || act.includes('account');
      return true;
    });

    body.innerHTML = `
      ${
        this.adapter.isDemo
          ? `<div class="adm-alert-demo">
              <strong>MODE DEMO (LocalAdapter)</strong><br>
              Password di-hash PBKDF2 di browser. Jangan gunakan untuk produksi publik. Isi <code>SUPABASE_URL</code> dan <code>SUPABASE_ANON_KEY</code> di <code>js/config.js</code> untuk mengaktifkan mode produksi aman.
            </div>`
          : `<div class="adm-card" style="background:#ECFDF5;border-color:#A7F3D0;">
              <strong style="color:#065F46;">Mode Produksi Supabase Aktif</strong>
              <span class="adm-hint" style="color:#047857;">RLS ketat, autentikasi server-side, OTP email, enkripsi AES-GCM, dan pemulihan wajah server-side aktif.</span>
            </div>`
      }

      <form class="adm-card" data-acc-form>
        <div class="adm-card__title">Pengelola Akun Admin</div>
        <div class="adm-field"><label>Username</label><input type="text" name="newUsername" value="${escapeHtml(acc?.username || '')}" required minlength="3"></div>
        ${
          this.adapter.isDemo
            ? `<div class="adm-field"><label>Email Pemulihan</label><input type="email" name="recoveryEmail" value="${escapeHtml(acc?.recoveryEmail || '')}"></div>`
            : `<p class="adm-hint">Email penerima OTP &amp; keamanan dikelola di tab <strong>Email &rarr; Penerima</strong>.</p>`
        }
        <div class="adm-field"><label>Password Baru (kosongkan jika tetap)</label><input type="password" name="newPassword" minlength="8" placeholder="Minimal 8 karakter"></div>
        <div class="adm-field"><label>Password Saat Ini (Wajib)</label><input type="password" name="currentPassword" required></div>
        <button type="submit" class="adm-btn adm-btn--primary adm-btn--sm">Simpan Perubahan Akun</button>
      </form>

      <div class="adm-card">
        <div class="adm-card__title">
          <span>Pemulihan Wajah (Opsional)</span>
          <span class="adm-lock-badge" style="background:${faceStatus.enabled ? '#BBF7D0' : '#E2E8F0'};color:${faceStatus.enabled ? '#065F46' : '#334155'};">${faceStatus.enabled ? 'Aktif' : 'Mati'}</span>
        </div>
        <p class="adm-hint">
          ${
            faceStatus.enrolled
              ? `Terdaftar (${faceStatus.sampleCount} sampel vektor terenkripsi, tanpa foto). Hanya mengizinkan reset password dengan liveness kedip &amp; toleh.`
              : 'Mati secara bawaan. Jika diaktifkan, hanya vektor descriptor terenkripsi yang disimpan (bukan foto).'
          }
        </p>
        ${
          faceStatus.enrolled
            ? `<label class="adm-field-inline">
                <span>Aktifkan Pemulihan Wajah</span>
                <input type="checkbox" data-face-toggle ${faceStatus.enabled ? 'checked' : ''}>
              </label>`
            : ''
        }
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" class="adm-btn adm-btn--blue adm-btn--sm" data-face-enroll style="flex:1;">${faceStatus.enrolled ? 'Daftar Ulang Wajah' : 'Daftarkan Wajah'}</button>
          ${
            faceStatus.enrolled
              ? `<button type="button" class="adm-btn adm-btn--danger-solid adm-btn--sm" data-face-delete>Hapus Data Wajah</button>`
              : ''
          }
        </div>
      </div>

      <div class="adm-card">
        <div class="adm-card__title">
          <span>Log Audit Keamanan (${filteredLogs.length})</span>
          <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-export-audit>Ekspor JSON</button>
        </div>
        <div class="adm-field">
          <select data-audit-filter>
            <option value="all" ${filterVal === 'all' ? 'selected' : ''}>Semua Aktivitas</option>
            <option value="auth" ${filterVal === 'auth' ? 'selected' : ''}>Login, Gagal &amp; Kunci Akun</option>
            <option value="recovery" ${filterVal === 'recovery' ? 'selected' : ''}>OTP, Scan Wajah &amp; Reset Password</option>
            <option value="content" ${filterVal === 'content' ? 'selected' : ''}>Terbitan &amp; Pemulihan Versi</option>
            <option value="email" ${filterVal === 'email' ? 'selected' : ''}>Pengaturan Email &amp; Akun</option>
          </select>
        </div>
        <div class="adm-list-stack">
          ${
            filteredLogs.length
              ? filteredLogs
                  .slice(0, 25)
                  .map(
                    (l) => `
                    <div class="adm-list-row">
                      <strong style="font-size:0.74rem;">${escapeHtml(l.action)}</strong>
                      <div class="adm-hint">${escapeHtml(l.detail)}<br>${new Date(l.timestamp).toLocaleString('id-ID')}</div>
                    </div>`
                  )
                  .join('')
              : '<p class="adm-hint">Belum ada catatan log audit pada kategori ini.</p>'
          }
        </div>
      </div>
    `;

    body.querySelector('[data-acc-form]')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const res = await this.adapter.updateDemoAccount({
        currentPassword: fd.get('currentPassword'),
        newUsername: fd.get('newUsername'),
        newPassword: fd.get('newPassword'),
        recoveryEmail: fd.get('recoveryEmail'),
      });
      if (!res.ok) {
        alert(res.error);
        return;
      }
      this.app.showToast('Pengaturan akun berhasil diperbarui.');
      this.renderSidebar();
    });

    body.querySelector('[data-face-enroll]')?.addEventListener('click', () => {
      openFaceEnrollModal({
        adapter: this.adapter,
        onComplete: (msg) => {
          this.app.showToast(msg || 'Pemulihan wajah berhasil didaftarkan.');
          this.renderSidebar();
        },
      });
    });

    body.querySelector('[data-face-toggle]')?.addEventListener('change', async (e) => {
      const res = await this.adapter.toggleFaceRecovery(e.target.checked);
      if (!res.ok) {
        alert(res.error);
        e.target.checked = !e.target.checked;
        return;
      }
      this.app.showToast(res.message);
      this.renderSidebar();
    });

    body.querySelector('[data-face-delete]')?.addEventListener('click', async () => {
      if (!window.confirm('Hapus seluruh data vektor biometrik wajah secara permanen?')) return;
      const res = await this.adapter.deleteFaceData();
      if (!res.ok) {
        alert(res.error);
        return;
      }
      this.app.showToast(res.message);
      this.renderSidebar();
    });

    body.querySelector('[data-audit-filter]')?.addEventListener('change', (e) => {
      this.auditFilter = e.target.value;
      this.renderSidebar();
    });

    body.querySelector('[data-export-audit]')?.addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(logs, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-log-izbiken-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    });
  }
}
