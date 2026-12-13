/**
 * ORKESTRATOR UTAMA APLIKASI — PT IZBIKEN MATAHARI ABADI
 * ------------------------------------------------------
 * Menghubungkan:
 * - StorageAdapter (LocalAdapter Mode Demo / SupabaseAdapter Produksi)
 * - Renderer dinamis JSON `siteContent`
 * - Hero Full-Bleed Gambar Latar / Slideshow otomatis (1 gambar = diam; 2+ gambar = berganti otomatis)
 * - Smooth Scroll Lenis + Animasi masuk fade-up 24px GSAP ScrollTrigger
 * - Mode Admin WYSIWYG (terbuka lewat tautan "Admin" di footer atau pintasan Ctrl+Shift+A)
 */

import { createStorageAdapter, createLocalDemoAdapter } from './storageAdapter.js';
import {
  applyThemeVariables,
  applySiteMeta,
  renderNavigation,
  renderBrandLogoElements,
  renderHeroContent,
  renderSections,
  renderFooter,
} from './renderer.js';
import { AdminController } from './admin.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let adapter = createStorageAdapter();
let lenisInstance = null;
let adminController = null;
let currentContent = null;
let activePageSlug = '';
let toastTimer = null;

function showToast(message) {
  const toastEl = document.getElementById('app-toast');
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.classList.remove('is-visible');
  }, 3400);
}

let openingPlayed = false;

/**
 * Animasi muncul langsung saat website dibuka (TANPA loading screen):
 * Header, latar Hero, garis aksen, judul (clip-mask), subjudul, tombol aksi,
 * dan kontrol bawah masuk secara berurutan, dinamis, dan tidak flat.
 */
function playInitialEntranceAnimation() {
  if (openingPlayed) return;
  openingPlayed = true;

  if (prefersReducedMotion || typeof window.gsap === 'undefined') return;

  const gsap = window.gsap;
  const headerEl = document.getElementById('site-header');
  const navItems = Array.from(document.querySelectorAll('#desktop-nav-list > li, .site-header .lang-switch'));
  const isHomeHero = !activePageSlug && !document.getElementById('hero')?.hidden;

  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

  // 1. Header masuk mulus dari atas + item menu masuk berurutan
  if (headerEl) {
    tl.fromTo(
      headerEl,
      { y: -26, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.65, clearProps: 'transform,opacity' },
      0
    );
  }
  if (navItems.length) {
    tl.fromTo(
      navItems,
      { y: -12, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.48, stagger: 0.045, clearProps: 'transform,opacity' },
      0.12
    );
  }

  // 2. Hero Beranda langsung tampil hidup dengan zoom-settle latar + clip-reveal tipografi
  if (isHomeHero) {
    const bgLayer = document.getElementById('hero-bg-layer');
    const accentBar = document.querySelector('.hero-ambient__accent-bar');
    const badgeEl = document.querySelector('.hero-badge');
    const badgeRule = document.querySelector('.hero-badge__accent');
    const titleEl = document.getElementById('hero-title');
    const subEl = document.getElementById('hero-subtitle');
    const ctaWrap = document.querySelector('.hero-cta-wrap');
    const scrollCue = document.getElementById('hero-scroll-cue');
    const sliderCtrl = document.getElementById('hero-slider-controls');

    if (bgLayer) {
      tl.fromTo(
        bgLayer,
        { scale: 1.12, filter: 'brightness(0.8)' },
        { scale: 1, filter: 'brightness(1)', duration: 1.25, ease: 'power3.out', clearProps: 'transform,filter' },
        0
      );
    }
    if (accentBar) {
      tl.fromTo(
        accentBar,
        { scaleX: 0, transformOrigin: 'left center' },
        { scaleX: 1, duration: 0.85, ease: 'expo.out', clearProps: 'transform' },
        0.08
      );
    }
    if (badgeEl) {
      tl.fromTo(
        badgeEl,
        { opacity: 0, x: -24 },
        { opacity: 1, x: 0, duration: 0.55, clearProps: 'transform,opacity' },
        0.14
      );
    }
    if (badgeRule) {
      tl.fromTo(
        badgeRule,
        { scaleX: 0, transformOrigin: 'left center' },
        { scaleX: 1, duration: 0.5, clearProps: 'transform' },
        0.18
      );
    }
    if (titleEl) {
      tl.fromTo(
        titleEl,
        { opacity: 0, y: 46, clipPath: 'inset(0 0 100% 0)' },
        { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.92, ease: 'power4.out', clearProps: 'transform,opacity,clipPath' },
        0.22
      );
    }
    if (subEl) {
      tl.fromTo(
        subEl,
        { opacity: 0, y: 28 },
        { opacity: 1, y: 0, duration: 0.7, clearProps: 'transform,opacity' },
        0.4
      );
    }
    if (ctaWrap) {
      tl.fromTo(
        ctaWrap,
        { opacity: 0, y: 22, scale: 0.94 },
        { opacity: 1, y: 0, scale: 1, duration: 0.62, ease: 'back.out(1.45)', clearProps: 'transform,opacity' },
        0.54
      );
    }
    if (scrollCue) {
      tl.fromTo(
        scrollCue,
        { opacity: 0, x: -18 },
        { opacity: 1, x: 0, duration: 0.52, clearProps: 'transform,opacity' },
        0.66
      );
    }
    if (sliderCtrl && !sliderCtrl.hidden) {
      tl.fromTo(
        sliderCtrl,
        { opacity: 0, y: 16 },
        { opacity: 1, y: 0, duration: 0.52, clearProps: 'transform,opacity' },
        0.66
      );
    }
  } else {
    // Jika langsung membuka sub-halaman (#page/...)
    playSubpageEntrance();
  }
}

/**
 * Animasi transisi dinamis setiap kali membuka sub-halaman (#page/...) atau kembali ke beranda.
 */
function playSubpageEntrance() {
  if (prefersReducedMotion || typeof window.gsap === 'undefined') return;
  const gsap = window.gsap;

  const subBanner = document.querySelector('.subpage-banner');
  if (subBanner) {
    const backLink = subBanner.querySelector('.subpage-back-link');
    const heading = subBanner.querySelector('.section-title');
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    if (backLink) {
      tl.fromTo(backLink, { opacity: 0, x: -16 }, { opacity: 1, x: 0, duration: 0.45, clearProps: 'transform,opacity' }, 0);
    }
    if (heading) {
      tl.fromTo(
        heading,
        { opacity: 0, y: 34, clipPath: 'inset(0 0 100% 0)' },
        { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.75, ease: 'power4.out', clearProps: 'transform,opacity,clipPath' },
        0.08
      );
    }
    return;
  }

  // Jika kembali ke Beranda dari sub-halaman, hidupkan ulang konten Hero
  const heroCopy = document.getElementById('hero-copy-primary');
  if (heroCopy && !document.getElementById('hero')?.hidden) {
    gsap.fromTo(
      heroCopy.children,
      { opacity: 0, y: 26 },
      { opacity: 1, y: 0, duration: 0.65, stagger: 0.08, ease: 'power3.out', clearProps: 'transform,opacity' }
    );
  }
}

/**
 * Efek sorotan kinetik halus ketika pengguna mengklik menu untuk membuka suatu bagian di halaman.
 */
function pulseSectionArrival(targetEl) {
  if (!targetEl || prefersReducedMotion || typeof window.gsap === 'undefined') return;
  const gsap = window.gsap;
  targetEl.classList.remove('is-nav-arrived');
  void targetEl.offsetWidth;
  targetEl.classList.add('is-nav-arrived');

  const rule = targetEl.querySelector('.accent-rule');
  if (rule) {
    gsap.fromTo(
      rule,
      { scaleX: 0.25, transformOrigin: 'left center' },
      { scaleX: 1, duration: 0.55, ease: 'expo.out', clearProps: 'transform' }
    );
  }
  const heading = targetEl.querySelector('.section-title, .w-heading');
  if (heading) {
    gsap.fromTo(
      heading,
      { y: 12, opacity: 0.72 },
      { y: 0, opacity: 1, duration: 0.48, ease: 'power2.out', clearProps: 'transform,opacity' }
    );
  }
}

function getPageSlugFromHash() {
  const m = window.location.hash.match(/^#page\/([a-z0-9-]+)$/i);
  return m ? m[1] : '';
}

function initDemoBanner() {
  const banner = document.getElementById('demo-mode-banner');
  if (!banner) return;
  if (adapter.isDemo) {
    banner.hidden = false;
    document.body.classList.add('has-demo-banner');
    if (adapter.fallbackReason) {
      banner.textContent = `⚠ MODE DEMO SEMENTARA — ${adapter.fallbackReason}`;
    }
  } else {
    banner.hidden = true;
    document.body.classList.remove('has-demo-banner');
  }
}

function initHeaderAndProgress() {
  const header = document.getElementById('site-header');
  const progressBar = document.getElementById('scroll-progress-bar');

  function updateOnScroll() {
    const scrollY = window.scrollY || window.pageYOffset || 0;
    header?.classList.toggle('is-scrolled', scrollY > 40);
    if (progressBar) {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      progressBar.style.transform = `scaleX(${Math.min(1, Math.max(0, scrollY / maxScroll))})`;
    }
  }

  window.addEventListener('scroll', updateOnScroll, { passive: true });
  window.addEventListener('resize', updateOnScroll, { passive: true });
  updateOnScroll();
}

function initDrawerAndLanguage() {
  const toggleBtn = document.getElementById('menu-toggle');
  const drawer = document.getElementById('mobile-drawer');
  const backdrop = document.getElementById('mobile-drawer-backdrop');

  function setDrawerOpen(open) {
    if (!toggleBtn || !drawer || !backdrop) return;
    toggleBtn.setAttribute('aria-expanded', String(open));
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', String(!open));
    backdrop.classList.toggle('is-open', open);
  }

  toggleBtn?.addEventListener('click', () => {
    setDrawerOpen(toggleBtn.getAttribute('aria-expanded') !== 'true');
  });
  backdrop?.addEventListener('click', () => setDrawerOpen(false));

  document.addEventListener('click', (e) => {
    if (adminController?.isActive && !adminController.previewMode && e.target.closest('[data-inline-edit]')) {
      return;
    }

    if (e.target.closest('[data-mobile-link]')) {
      setDrawerOpen(false);
    }

    const socialBtn = e.target.closest('[data-social-placeholder]');
    if (socialBtn) {
      const platform = socialBtn.getAttribute('data-social-placeholder');
      showToast(`Tautan ${platform} belum diisi. Atur melalui Mode Admin → Situs.`);
      return;
    }

    const anchor = e.target.closest('a[href^="#"]');
    if (!anchor) return;
    const href = anchor.getAttribute('href');
    if (!href || href === '#' || href.startsWith('#page/')) return;
    if (activePageSlug) return;

    const target = document.querySelector(href);
    if (!target) return;
    e.preventDefault();
    if (lenisInstance && !prefersReducedMotion) {
      lenisInstance.scrollTo(target, {
        offset: -72,
        duration: 1.0,
        onComplete: () => pulseSectionArrival(target),
      });
    } else {
      target.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
      window.setTimeout(() => pulseSectionArrival(target), 420);
    }
  });

  const langButtons = document.querySelectorAll('[data-lang]');
  langButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const chosen = btn.getAttribute('data-lang');
      langButtons.forEach((other) => {
        const match = other.getAttribute('data-lang') === chosen;
        other.classList.toggle('is-active', match);
        other.setAttribute('aria-pressed', String(match));
      });
      showToast(
        chosen === 'EN'
          ? 'Saklar ID/EN bersifat tampilan. Konten situs saat ini berbahasa Indonesia.'
          : 'Bahasa aktif: Indonesia (ID).'
      );
    });
  });
}

function initSmoothScroll() {
  if (prefersReducedMotion || typeof window.Lenis !== 'function' || typeof window.gsap === 'undefined') {
    return;
  }
  if (window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }
  lenisInstance = new window.Lenis({
    duration: 1.08,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.4,
  });
  if (window.ScrollTrigger) {
    lenisInstance.on('scroll', window.ScrollTrigger.update);
  }
  window.gsap.ticker.add((time) => {
    if (lenisInstance) lenisInstance.raf(time * 1000);
  });
  window.gsap.ticker.lagSmoothing(0);
}

/**
 * Animasi muncul dinamis untuk setiap bagian & elemen saat di-scroll via GSAP ScrollTrigger.
 * Menggabungkan parallax Hero, clip-reveal judul & foto, stagger kartu/widget, hingga footer.
 */
function rebuildScrollAnimations({ editMode = false, previewMode = false } = {}) {
  if (typeof window.gsap === 'undefined' || typeof window.ScrollTrigger === 'undefined') return;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  ScrollTrigger.getAll().forEach((st) => st.kill());

  const isEditingCanvas = editMode && !previewMode;
  if (prefersReducedMotion || isEditingCanvas) {
    return;
  }

  // 1. Parallax kedalaman berlapis pada Hero saat pengguna mulai menggulir ke bawah
  const heroEl = document.getElementById('hero');
  const heroBg = document.getElementById('hero-bg-layer');
  const heroCopy = document.getElementById('hero-copy-primary');
  if (heroEl && !heroEl.hidden) {
    if (heroBg) {
      gsap.to(heroBg, {
        yPercent: 16,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }
    if (heroCopy) {
      gsap.to(heroCopy, {
        y: -42,
        opacity: 0.42,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    }
  }

  // 2. Animasi masuk dinamis per section & grid widget (stagger + lift/scale tidak flat)
  document.querySelectorAll('.dynamic-grid').forEach((grid) => {
    const items = Array.from(grid.querySelectorAll(':scope > [data-anim]'));
    if (!items.length) return;

    items.forEach((el, idx) => {
      const anim = el.getAttribute('data-anim');
      const wType = el.getAttribute('data-widget-type') || '';

      if (wType === 'heading') {
        const headingEl = el.querySelector('.section-title, .w-heading');
        const eyebrowEl = el.querySelector('.eyebrow');
        const subEl = el.querySelector('.section-lead');
        const tl = gsap.timeline({
          scrollTrigger: { trigger: el, start: 'top 89%', once: true },
        });
        if (eyebrowEl) {
          tl.fromTo(eyebrowEl, { opacity: 0, x: -20 }, { opacity: 1, x: 0, duration: 0.5, ease: 'power3.out', clearProps: 'transform,opacity' }, 0);
        }
        if (headingEl) {
          tl.fromTo(
            headingEl,
            { opacity: 0, y: 30, clipPath: 'inset(0 0 100% 0)' },
            { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.78, ease: 'power4.out', clearProps: 'transform,opacity,clipPath' },
            0.08
          );
        }
        if (subEl) {
          tl.fromTo(subEl, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out', clearProps: 'transform,opacity' }, 0.22);
        }
        return;
      }

      const fromVars =
        anim === 'zoom-in'
          ? { opacity: 0, scale: 0.92, y: 22 }
          : anim === 'fade-in'
          ? { opacity: 0, y: 18 }
          : { opacity: 0, y: 38, scale: 0.975 };

      gsap.fromTo(el, fromVars, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.78,
        delay: (idx % 4) * 0.085,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: el,
          start: 'top 90%',
          once: true,
        },
      });
    });
  });

  // 3. Efek bukaan editorial (curtain clip + zoom-settle) pada gambar & media proyek
  document.querySelectorAll('.w-image__frame, .project-card__media.has-image, .w-video__frame').forEach((frame) => {
    const img = frame.querySelector('img');
    gsap.fromTo(
      frame,
      { clipPath: 'inset(8% 0% 8% 0%)', opacity: 0.7 },
      {
        clipPath: 'inset(0% 0% 0% 0%)',
        opacity: 1,
        duration: 0.9,
        ease: 'power3.out',
        clearProps: 'clipPath,opacity',
        scrollTrigger: {
          trigger: frame,
          start: 'top 88%',
          once: true,
        },
      }
    );
    if (img) {
      gsap.fromTo(
        img,
        { scale: 1.12 },
        {
          scale: 1,
          duration: 1.1,
          ease: 'power3.out',
          clearProps: 'transform',
          scrollTrigger: {
            trigger: frame,
            start: 'top 88%',
            once: true,
          },
        }
      );
    }
  });

  // 4. Stagger elemen internal (Timeline, FAQ, Statistik, Logo Klien) saat masuk layar
  document.querySelectorAll('.w-timeline, .w-faq, .w-stats, .w-logo-strip__grid').forEach((group) => {
    const children = Array.from(group.children);
    if (!children.length) return;
    gsap.fromTo(
      children,
      { opacity: 0, y: 24 },
      {
        opacity: 1,
        y: 0,
        duration: 0.62,
        stagger: 0.075,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: group,
          start: 'top 88%',
          once: true,
        },
      }
    );
  });

  // 5. Garis aksen oranye pada header section memanjang halus dari kiri ke kanan
  document.querySelectorAll('.accent-rule').forEach((rule) => {
    gsap.fromTo(
      rule,
      { scaleX: 0, transformOrigin: 'left center' },
      {
        scaleX: 1,
        duration: 0.7,
        ease: 'expo.out',
        clearProps: 'transform',
        scrollTrigger: {
          trigger: rule,
          start: 'top 90%',
          once: true,
        },
      }
    );
  });

  // 6. Kolom Footer masuk berurutan saat pengguna menggulir ke bawah
  const footerGrid = document.querySelector('.footer-grid');
  if (footerGrid && footerGrid.children.length) {
    gsap.fromTo(
      Array.from(footerGrid.children),
      { opacity: 0, y: 28 },
      {
        opacity: 1,
        y: 0,
        duration: 0.7,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#site-footer',
          start: 'top 90%',
          once: true,
        },
      }
    );
  }

  ScrollTrigger.refresh();
}

/**
 * Memastikan struktur `hero.background` selalu tersedia (kompatibel dengan data localStorage lama).
 */
function ensureHeroBackgroundSchema(content) {
  if (!content.hero) content.hero = {};
  if (!content.hero.background || !Array.isArray(content.hero.background.slides)) {
    content.hero.background = {
      slides: [],
      intervalSeconds: 5,
      overlayOpacity: 0.56,
      kenBurns: true,
    };
  }
}

/**
 * Merender seluruh halaman berdasarkan satu objek JSON `siteContent`.
 */
async function renderApp({
  content,
  editMode = false,
  previewMode = false,
  selectedSectionId = null,
  selectedWidgetId = null,
} = {}) {
  ensureHeroBackgroundSchema(content);
  currentContent = content;
  const activeEdit = Boolean(editMode && !previewMode);

  applyThemeVariables(content.theme);
  await applySiteMeta(content.site, adapter);
  renderNavigation(content, { activeEdit, activePageSlug });
  await renderBrandLogoElements(content.site, adapter, { activeEdit });
  await renderHeroContent(content, { adapter, activeEdit, isSubPage: Boolean(activePageSlug) });

  await renderSections(content, {
    container: document.getElementById('dynamic-sections'),
    adapter,
    editMode,
    previewMode,
    selectedSectionId,
    selectedWidgetId,
    activePageSlug,
    onContactSubmit: async (payload) => {
      return await adapter.saveContactMessage(payload);
    },
  });

  renderFooter(content, { activeEdit });
  rebuildScrollAnimations({ editMode, previewMode });
}

function initPrivacyAndAdminTriggers() {
  const modal = document.getElementById('app-modal');
  const modalTitle = document.getElementById('app-modal-title');
  const modalBody = document.getElementById('app-modal-body');
  const closeBtn = document.getElementById('app-modal-close');

  function openPrivacy() {
    if (!modal || !modalTitle || !modalBody) return;
    modalTitle.textContent = 'Kebijakan Privasi';
    modalBody.textContent = '';
    const text = currentContent?.site?.privacyPolicy || '';
    text.split(/\n{2,}/).forEach((para) => {
      const p = document.createElement('p');
      p.textContent = para.trim();
      if (p.textContent) modalBody.appendChild(p);
    });
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    closeBtn?.focus();
  }

  function closeModal() {
    modal?.classList.remove('is-open');
    modal?.setAttribute('aria-hidden', 'true');
  }

  closeBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.getElementById('btn-privacy-policy')?.addEventListener('click', openPrivacy);
  document.getElementById('btn-admin-entry')?.addEventListener('click', () => adminController?.openEntry());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
      e.preventDefault();
      adminController?.openEntry();
    }
  });
}

async function bootstrap() {
  // Jika Supabase sudah diisi di config.js namun tabel schema.sql belum dijalankan,
  // fallback sementara ke Mode Demo Lokal agar Admin tetap bisa masuk dengan login awal.
  if (!adapter.isDemo && typeof adapter.checkBackendReady === 'function') {
    const ready = await adapter.checkBackendReady();
    if (!ready) {
      adapter = createLocalDemoAdapter(
        'Tabel Supabase (schema.sql) belum dijalankan — menggunakan Mode Demo Lokal sementara.'
      );
    }
  }

  initDemoBanner();
  initHeaderAndProgress();
  initDrawerAndLanguage();
  initSmoothScroll();
  initPrivacyAndAdminTriggers();

  const published = await adapter.getPublished();
  ensureHeroBackgroundSchema(published);
  activePageSlug = getPageSlugFromHash();

  const appBridge = {
    render: renderApp,
    showToast,
    getActivePageSlug: () => activePageSlug,
    setActivePageSlug: async (slug) => {
      activePageSlug = slug || '';
    },
  };

  adminController = new AdminController({ adapter, app: appBridge });

  await renderApp({ content: published, editMode: false, previewMode: false });
  playInitialEntranceAnimation();

  // Pemberitahuan otomatis bila koneksi internet terputus / kembali normal
  window.addEventListener('offline', () => {
    showToast('Koneksi internet terputus. Beberapa gambar eksternal mungkin tidak tampil.');
  });
  window.addEventListener('online', () => {
    showToast('Koneksi internet tersambung kembali.');
  });

  window.addEventListener('hashchange', async () => {
    const nextSlug = getPageSlugFromHash();
    if (nextSlug === activePageSlug) return;
    activePageSlug = nextSlug;
    window.scrollTo({ top: 0 });
    if (adminController?.isActive) {
      await adminController.refreshCanvas();
      adminController.renderTopbar();
      adminController.renderSidebar();
    } else {
      const pub = await adapter.getPublished();
      await renderApp({ content: pub, editMode: false, previewMode: false });
      playSubpageEntrance();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
