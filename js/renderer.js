/**
 * RENDERER DINAMIS JSON "siteContent" — PT IZBIKEN MATAHARI ABADI
 * ----------------------------------------------------------------
 * ARSITEKTUR INTI:
 * - Seluruh web publik dirender murni dari satu objek JSON `siteContent`.
 * - Mendukung seluruh 19 jenis widget, multi-halaman, submenu dropdown,
 *   pengaturan tema & helm 3D, serta sanitasi anti-XSS (DOMPurify).
 * - Ketika `editMode = true` dan `previewMode = false`, renderer menambahkan
 *   pegangan edit langsung (teks, gambar, drag & drop, resize kolom, tombol +).
 * - Pengunjung publik (`editMode = false`) tidak mendapatkan kontrol ubah apa pun.
 */

import {
  sanitizeInlineRichText,
  sanitizeCustomHtml,
  sanitizeUrl,
  extractYouTubeId,
  escapeHtml,
  stripHtmlToText,
} from './sanitizer.js';

// Koleksi ikon SVG monokrom bersih untuk widget Kartu Layanan
const SERVICE_ICONS = {
  helmet: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18a1 1 0 0 0 1 1h18a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v2z"/><path d="M10 10V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v5"/><path d="M4 15v-3a6 6 0 0 1 6-6h0"/><path d="M14 6h0a6 6 0 0 1 6 6v3"/></svg>`,
  wrench: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`,
  building: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V7l8-4v18"/><path d="M19 21V11l-6-4"/><path d="M9 9v.01"/><path d="M9 12v.01"/><path d="M9 15v.01"/><path d="M9 18v.01"/></svg>`,
  shield: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10"/><path d="m9 12 2 2 4-4"/></svg>`,
  gear: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z"/></svg>`,
  bolt: `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
};

const SOCIAL_ICONS = {
  LinkedIn: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>`,
  Instagram: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="20" x="2" y="2" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/></svg>`,
  Facebook: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>`,
  YouTube: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17"/><path d="m10 15 5-3-5-3z"/></svg>`,
};

/**
 * Menerapkan tema warna, font, radius, dan bayangan dari JSON `siteContent.theme` ke CSS variables.
 */
export function applyThemeVariables(theme = {}) {
  const root = document.documentElement;
  if (theme.bg) root.style.setProperty('--color-bg', theme.bg);
  if (theme.surface) root.style.setProperty('--color-surface', theme.surface);
  if (theme.headerBg) root.style.setProperty('--color-header-bg', theme.headerBg);
  if (theme.navy) {
    root.style.setProperty('--color-navy', theme.navy);
    root.style.setProperty('--color-text', theme.navy);
  }
  if (theme.footerBg) {
    root.style.setProperty('--color-navy-deep', theme.footerBg);
  } else if (theme.navy) {
    root.style.setProperty('--color-navy-deep', '#061835');
  }
  if (theme.primary) {
    root.style.setProperty('--color-primary', theme.primary);
    root.style.setProperty('--color-primary-hover', theme.primary);
  }
  if (theme.secondary) root.style.setProperty('--color-secondary', theme.secondary);
  if (theme.amber) root.style.setProperty('--color-amber', theme.amber);
  if (theme.red) root.style.setProperty('--color-red-accent', theme.red);
  if (theme.fontFamily) root.style.setProperty('--font-sans', theme.fontFamily);

  const radiusMap = {
    sharp: ['4px', '6px', '8px', '10px'],
    normal: ['8px', '14px', '20px', '28px'],
    rounded: ['12px', '18px', '26px', '34px'],
  };
  const rSet = radiusMap[theme.radiusScale] || radiusMap.normal;
  root.style.setProperty('--radius-sm', rSet[0]);
  root.style.setProperty('--radius-md', rSet[1]);
  root.style.setProperty('--radius-lg', rSet[2]);
  root.style.setProperty('--radius-xl', rSet[3]);

  const shadowMap = {
    none: ['none', 'none', 'none', 'none'],
    soft: [
      '0 2px 8px rgba(11, 42, 91, 0.04)',
      '0 6px 20px rgba(11, 42, 91, 0.06)',
      '0 14px 36px rgba(11, 42, 91, 0.08)',
      '0 24px 56px rgba(11, 42, 91, 0.11)',
    ],
    elevated: [
      '0 4px 12px rgba(11, 42, 91, 0.07)',
      '0 10px 28px rgba(11, 42, 91, 0.10)',
      '0 20px 44px rgba(11, 42, 91, 0.13)',
      '0 30px 68px rgba(11, 42, 91, 0.17)',
    ],
  };
  const sSet = shadowMap[theme.shadowScale] || shadowMap.soft;
  root.style.setProperty('--shadow-xs', sSet[0]);
  root.style.setProperty('--shadow-sm', sSet[1]);
  root.style.setProperty('--shadow-md', sSet[2]);
  root.style.setProperty('--shadow-lg', sSet[3]);
}

/**
 * Menerapkan metadata SEO (judul halaman, deskripsi meta, dan favicon).
 */
export async function applySiteMeta(site = {}, adapter = null) {
  document.title = stripHtmlToText(site.seoTitle || site.legalName || 'PT Izbiken Matahari Abadi');
  let metaDesc = document.querySelector('meta[name="description"]');
  if (!metaDesc) {
    metaDesc = document.createElement('meta');
    metaDesc.name = 'description';
    document.head.appendChild(metaDesc);
  }
  metaDesc.content = stripHtmlToText(site.seoDescription || '');

  const fallbackEmbeddedFavicon = window.CONFIG?.assets?.embeddedFaviconDataUri || '';
  const rawFavSrc =
    site.faviconSrc === 'assets/logo-badge.png' && fallbackEmbeddedFavicon ? fallbackEmbeddedFavicon : site.faviconSrc;
  const favUrl = adapter
    ? await adapter.resolveMediaUrl(site.faviconMediaId, rawFavSrc || fallbackEmbeddedFavicon || '')
    : rawFavSrc || fallbackEmbeddedFavicon || '';

  if (favUrl) {
    let link = document.querySelector('link[rel="icon"]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.head.appendChild(link);
    }
    link.href = sanitizeUrl(favUrl, { allowDataImage: true });
  }
}

/**
 * Helper atribut edit teks langsung ketika Mode Admin aktif (bukan pratinjau).
 */
function editableAttrs(editPath, activeEdit) {
  if (!activeEdit) return '';
  return ` data-inline-edit="${escapeHtml(editPath)}" contenteditable="true" spellcheck="false"`;
}

/**
 * Merender header navigasi + submenu dropdown & drawer mobile dari `siteContent.menus`.
 */
export function renderNavigation(content, { activeEdit = false, activePageSlug = '' } = {}) {
  const desktopList = document.getElementById('desktop-nav-list');
  const mobileList = document.getElementById('mobile-nav-list');
  const footerLinks = document.getElementById('footer-quick-links');
  const mobileWaBtn = document.getElementById('mobile-wa-btn');

  const rawMenus = content.menus || [];
  const menusWithIdx = rawMenus
    .map((item, origIdx) => ({ item, origIdx }))
    .filter(({ item }) => item.visible !== false);

  function resolveHref(item) {
    if (item.type === 'page') {
      const slug = String(item.target || '').replace(/^#?page\//, '').replace(/^\//, '');
      return `#page/${slug}`;
    }
    return sanitizeUrl(item.target || '#');
  }

  if (desktopList) {
    desktopList.innerHTML = menusWithIdx
      .map(({ item, origIdx }) => {
        const visibleChildren = (item.children || [])
          .map((sub, origSubIdx) => ({ sub, origSubIdx }))
          .filter(({ sub }) => sub.visible !== false);
        const href = resolveHref(item);
        const isActivePage = item.type === 'page' && activePageSlug && href === `#page/${activePageSlug}`;
        const labelHtml = sanitizeInlineRichText(item.label || 'Menu');

        if (visibleChildren.length > 0) {
          const subHtml = visibleChildren
            .map(
              ({ sub, origSubIdx }) => `
              <li>
                <a class="site-nav__dropdown-link" href="${escapeHtml(resolveHref(sub))}"${editableAttrs(`menus.${origIdx}.children.${origSubIdx}.label`, activeEdit)}>
                  ${sanitizeInlineRichText(sub.label || 'Submenu')}
                </a>
              </li>`
            )
            .join('');
          return `
            <li class="site-nav__item has-dropdown">
              <a class="site-nav__link ${isActivePage ? 'is-active' : ''}" href="${escapeHtml(href)}" data-nav-link${editableAttrs(`menus.${origIdx}.label`, activeEdit)}>
                ${labelHtml}
                <svg class="site-nav__caret" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg>
              </a>
              <ul class="site-nav__dropdown">${subHtml}</ul>
            </li>`;
        }

        return `
          <li class="site-nav__item">
            <a class="site-nav__link ${isActivePage ? 'is-active' : ''}" href="${escapeHtml(href)}" data-nav-link${editableAttrs(`menus.${origIdx}.label`, activeEdit)}>
              ${labelHtml}
            </a>
          </li>`;
      })
      .join('');
  }

  const menus = menusWithIdx.map(({ item }) => item);

  if (mobileList) {
    mobileList.innerHTML = menus
      .map((item) => {
        const visibleChildren = (item.children || []).filter((c) => c.visible !== false);
        const childrenHtml = visibleChildren.length
          ? `<ul class="mobile-drawer__sublist">${visibleChildren
              .map(
                (sub) =>
                  `<li><a class="mobile-drawer__sublink" href="${escapeHtml(resolveHref(sub))}" data-mobile-link>${escapeHtml(stripHtmlToText(sub.label))}</a></li>`
              )
              .join('')}</ul>`
          : '';
        return `<li><a class="mobile-drawer__link" href="${escapeHtml(resolveHref(item))}" data-mobile-link>${escapeHtml(stripHtmlToText(item.label))}</a>${childrenHtml}</li>`;
      })
      .join('');
  }

  if (footerLinks) {
    footerLinks.innerHTML = menus
      .map(
        (item) =>
          `<li><a href="${escapeHtml(resolveHref(item))}">${escapeHtml(stripHtmlToText(item.label))}</a></li>`
      )
      .join('');
  }

  if (mobileWaBtn && content.site) {
    mobileWaBtn.href = sanitizeUrl(content.site.whatsappUrl || 'https://wa.me/6285717274020');
    mobileWaBtn.textContent = `WhatsApp: ${content.site.phoneDisplay || '0857-1727-4020'}`;
  }

  // Tampil/sembunyi saklar bahasa ID/EN berdasarkan pengaturan Situs
  const showLang = content.site?.showLangSwitch !== false;
  document.querySelectorAll('.lang-switch').forEach((el) => {
    el.hidden = !showLang;
  });
}

/**
 * Merender logo pada header, footer, dan preloader secara langsung dari `siteContent.site`.
 */
export async function renderBrandLogoElements(site = {}, adapter = null, { activeEdit = false } = {}) {
  const fallbackEmbeddedLogo = window.CONFIG?.assets?.embeddedLogoDataUri || '';
  const rawLogoSrc = site.logoSrc === 'assets/logo.png' && fallbackEmbeddedLogo ? fallbackEmbeddedLogo : site.logoSrc;
  const logoUrl = adapter
    ? await adapter.resolveMediaUrl(site.logoMediaId, rawLogoSrc || fallbackEmbeddedLogo || 'assets/logo.png')
    : rawLogoSrc || fallbackEmbeddedLogo || 'assets/logo.png';

  const groups = document.querySelectorAll('[data-logo-group]');
  groups.forEach((group) => {
    const img = group.querySelector('[data-brand-logo]');
    const fallback = group.querySelector('[data-logo-fallback]');
    const wordmark = group.querySelector('.brand-logo__wordmark');
    if (wordmark && site.brandName) {
      wordmark.textContent = site.brandName;
    }

    if (activeEdit) {
      group.setAttribute('data-image-action', 'site-logo');
      group.title = 'Klik untuk mengganti logo (Header, Footer, Favicon & Decal Helm 3D)';
    } else {
      group.removeAttribute('data-image-action');
      group.removeAttribute('title');
    }

    if (!logoUrl) {
      if (img) img.hidden = true;
      if (fallback) fallback.hidden = false;
      return;
    }

    const probe = new Image();
    probe.onload = () => {
      if (img) {
        img.src = sanitizeUrl(logoUrl, { allowDataImage: true });
        img.alt = `Logo ${site.brandName || 'izbiken'}`;
        img.hidden = false;
        img.style.display = 'block';
      }
      if (fallback) {
        fallback.hidden = true;
        fallback.style.display = 'none';
      }
    };
    probe.onerror = () => {
      if (img) {
        img.hidden = true;
        img.style.display = 'none';
      }
      if (fallback) {
        fallback.hidden = false;
        fallback.style.display = 'inline-flex';
      }
    };
    probe.src = logoUrl;
  });

  return logoUrl;
}

let heroSlideshowTimer = null;

/**
 * Merender konten Hero (terkunci #1) + sistem gambar latar:
 * - 0 gambar: latar gradien korporat navy bersih
 * - 1 gambar: tampil diam/statis tanpa timer maupun tombol slide
 * - 2+ gambar: slideshow berganti otomatis setiap `intervalSeconds` detik
 */
export async function renderHeroContent(content, { adapter = null, activeEdit = false, isSubPage = false } = {}) {
  const heroSection = document.getElementById('hero');
  const header = document.getElementById('site-header');
  window.clearInterval(heroSlideshowTimer);
  heroSlideshowTimer = null;

  if (!heroSection) return;

  heroSection.hidden = Boolean(isSubPage);
  header?.classList.toggle('is-solid', Boolean(isSubPage));
  if (isSubPage) return;

  const h = content.hero || {};
  const bg = h.background || { slides: [], intervalSeconds: 5, overlayOpacity: 0.56, kenBurns: true };

  // Mode tinggi & perataan teks Hero yang bisa diatur di Mode Admin
  heroSection.classList.toggle('hero-section--compact', h.heightMode === 'compact');
  heroSection.classList.toggle('hero-section--center', h.textAlign === 'center');

  const badgeEl = document.getElementById('hero-badge-text');
  const titleEl = document.getElementById('hero-title');
  const subEl = document.getElementById('hero-subtitle');
  const ctaEl = document.getElementById('hero-cta');
  const ctaLabelEl = document.getElementById('hero-cta-label');

  const bindInline = (el, path, htmlVal) => {
    if (!el) return;
    el.innerHTML = sanitizeInlineRichText(htmlVal || '');
    if (activeEdit) {
      el.setAttribute('data-inline-edit', path);
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('spellcheck', 'false');
    } else {
      el.removeAttribute('data-inline-edit');
      el.removeAttribute('contenteditable');
    }
  };

  bindInline(badgeEl, 'hero.badge', h.badge);
  bindInline(titleEl, 'hero.title', h.title);
  bindInline(subEl, 'hero.subtitle', h.subtitle);
  bindInline(ctaLabelEl, 'hero.ctaLabel', h.ctaLabel);
  if (titleEl) titleEl.style.color = h.textColor || '';
  if (subEl) subEl.style.color = h.textColor || '';
  if (ctaEl) {
    ctaEl.setAttribute('href', sanitizeUrl(h.ctaHref || '#tentang-kami'));
    ctaEl.style.backgroundColor = h.ctaColor || '';
  }

  // Terapkan tingkat kegelapan overlay agar teks putih selalu terbaca tajam
  const overlayEl = document.getElementById('hero-bg-overlay');
  const overlayAlpha = Math.min(0.85, Math.max(0.1, Number(bg.overlayOpacity ?? 0.56)));
  if (overlayEl) {
    overlayEl.style.setProperty('--hero-overlay', String(overlayAlpha));
  }

  // Resolve URL semua slide gambar latar
  const rawSlides = Array.isArray(bg.slides) ? bg.slides : [];
  const resolvedSlides = [];
  for (const s of rawSlides) {
    const url = adapter ? await adapter.resolveMediaUrl(s.mediaId, s.src || '') : s.src || '';
    if (url) {
      resolvedSlides.push({ ...s, resolvedUrl: sanitizeUrl(url, { allowDataImage: true }) });
    }
  }

  const bgLayer = document.getElementById('hero-bg-layer');
  const controlsEl = document.getElementById('hero-slider-controls');
  const dotsEl = document.getElementById('hero-slider-dots');
  const prevBtn = document.getElementById('hero-slide-prev');
  const nextBtn = document.getElementById('hero-slide-next');

  if (!bgLayer) return;

  // Kasus 0 gambar: latar gradien korporat navy bawaan
  if (resolvedSlides.length === 0) {
    bgLayer.innerHTML = '';
    if (controlsEl) controlsEl.hidden = true;
    return;
  }

  // Kasus 1 gambar: DIAM (statis, tanpa animasi berganti, tanpa kontrol slide)
  if (resolvedSlides.length === 1) {
    bgLayer.innerHTML = `<div class="hero-bg-slide is-active is-static" style="background-image:url('${escapeHtml(resolvedSlides[0].resolvedUrl)}');" role="img" aria-label="${escapeHtml(resolvedSlides[0].alt || 'Latar utama perusahaan')}"></div>`;
    if (controlsEl) controlsEl.hidden = true;
    return;
  }

  // Kasus 2+ gambar: SLIDESHOW berganti otomatis tiap beberapa detik
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const useKenBurns = bg.kenBurns !== false && !reducedMotion;

  bgLayer.innerHTML = resolvedSlides
    .map(
      (s, i) =>
        `<div class="hero-bg-slide ${i === 0 ? 'is-active' : ''} ${useKenBurns ? 'has-kenburns' : ''}" data-hero-slide="${i}" style="background-image:url('${escapeHtml(s.resolvedUrl)}');" role="img" aria-label="${escapeHtml(s.alt || `Latar ${i + 1}`)}"></div>`
    )
    .join('');

  if (controlsEl && dotsEl) {
    controlsEl.hidden = false;
    dotsEl.innerHTML = resolvedSlides
      .map(
        (_, i) =>
          `<button type="button" class="hero-slider-dot ${i === 0 ? 'is-active' : ''}" data-hero-dot="${i}" aria-label="Tampilkan gambar ${i + 1}"></button>`
      )
      .join('');
  }

  const slideEls = Array.from(bgLayer.querySelectorAll('[data-hero-slide]'));
  const dotEls = dotsEl ? Array.from(dotsEl.querySelectorAll('[data-hero-dot]')) : [];
  let activeIdx = 0;

  function goToSlide(nextIndex) {
    if (!slideEls.length) return;
    activeIdx = (nextIndex + slideEls.length) % slideEls.length;
    slideEls.forEach((el, i) => el.classList.toggle('is-active', i === activeIdx));
    dotEls.forEach((el, i) => el.classList.toggle('is-active', i === activeIdx));
  }

  const intervalMs = Math.max(2000, Math.min(15000, (Number(bg.intervalSeconds) || 5) * 1000));

  function restartTimer() {
    window.clearInterval(heroSlideshowTimer);
    if (reducedMotion) return;
    heroSlideshowTimer = window.setInterval(() => {
      if (!document.hidden) {
        goToSlide(activeIdx + 1);
      }
    }, intervalMs);
  }

  dotEls.forEach((dot) => {
    dot.addEventListener('click', () => {
      goToSlide(Number(dot.getAttribute('data-hero-dot')) || 0);
      restartTimer();
    });
  });

  if (prevBtn) {
    prevBtn.onclick = () => {
      goToSlide(activeIdx - 1);
      restartTimer();
    };
  }
  if (nextBtn) {
    nextBtn.onclick = () => {
      goToSlide(activeIdx + 1);
      restartTimer();
    };
  }

  restartTimer();
}

/**
 * Merender Footer dari `siteContent.site`.
 */
export function renderFooter(content, { activeEdit = false } = {}) {
  const site = content.site || {};
  const descEl = document.getElementById('footer-brand-desc');
  const waLink = document.getElementById('footer-wa-link');
  const emailEl = document.getElementById('footer-email-text');
  const socialWrap = document.getElementById('footer-social-list');
  const copyEl = document.getElementById('footer-copyright-text');

  if (descEl) {
    descEl.innerHTML = sanitizeInlineRichText(site.footerNote || '');
    if (activeEdit) {
      descEl.setAttribute('data-inline-edit', 'site.footerNote');
      descEl.setAttribute('contenteditable', 'true');
    } else {
      descEl.removeAttribute('data-inline-edit');
      descEl.removeAttribute('contenteditable');
    }
  }

  if (waLink) {
    waLink.href = sanitizeUrl(site.whatsappUrl || 'https://wa.me/6285717274020');
    waLink.textContent = `Telepon / WhatsApp: ${site.phoneDisplay || '0857-1727-4020'}`;
  }

  if (emailEl) {
    emailEl.innerHTML = `Email: <span${editableAttrs('site.email', activeEdit)}>${sanitizeInlineRichText(site.email || '[ISI: email resmi perusahaan]')}</span>`;
  }

  if (copyEl) {
    const year = Math.max(site.foundedYear || 2022, new Date().getFullYear());
    copyEl.innerHTML = `&copy; ${site.foundedYear || 2022}–${year} <span${editableAttrs('site.copyrightText', activeEdit)}>${sanitizeInlineRichText(site.copyrightText || 'PT Izbiken Matahari Abadi. Seluruh hak cipta dilindungi.')}</span>`;
  }

  if (socialWrap) {
    const socials = site.socials || [];
    socialWrap.innerHTML = socials
      .map((s) => {
        const icon = SOCIAL_ICONS[s.platform] || SOCIAL_ICONS.LinkedIn;
        const url = String(s.url || '').trim();
        if (url && url !== '#') {
          return `<a class="social-btn" href="${escapeHtml(sanitizeUrl(url))}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(s.platform)}">${icon}</a>`;
        }
        return `<button type="button" class="social-btn" data-social-placeholder="${escapeHtml(s.platform)}" aria-label="${escapeHtml(s.platform)} (belum diisi)">${icon}</button>`;
      })
      .join('');
  }
}

/**
 * Merender satu widget ke dalam HTML berdasarkan tipe dari 19 jenis widget.
 */
async function renderWidgetInnerHtml(widget, pathPrefix, content, adapter, activeEdit) {
  const d = widget.data || {};
  const site = content.site || {};

  switch (widget.type) {
    case 'heading': {
      const tag = ['h1', 'h2', 'h3', 'h4'].includes(d.level) ? d.level : 'h2';
      const alignCls = widget.style?.align === 'center' ? 'section-header--center' : '';
      return `
        <div class="section-header widget-heading ${alignCls}">
          ${
            d.eyebrow || activeEdit
              ? `<span class="eyebrow"><span class="eyebrow__dot" aria-hidden="true"></span><span${editableAttrs(`${pathPrefix}.data.eyebrow`, activeEdit)}>${sanitizeInlineRichText(d.eyebrow || '')}</span></span>`
              : ''
          }
          <${tag} class="section-title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title || '')}</${tag}>
          ${
            d.lead || activeEdit
              ? `<p class="section-lead"${editableAttrs(`${pathPrefix}.data.lead`, activeEdit)}>${sanitizeInlineRichText(d.lead || '')}</p>`
              : ''
          }
          ${d.showRule !== false ? '<div class="accent-rule"></div>' : ''}
        </div>`;
    }

    case 'text': {
      return `
        <div class="widget-text-box">
          ${
            d.title
              ? `<h3 class="widget-text-box__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title)}</h3>`
              : ''
          }
          <div class="widget-text-box__body"${editableAttrs(`${pathPrefix}.data.html`, activeEdit)}>${sanitizeInlineRichText(d.html || '')}</div>
        </div>`;
    }

    case 'image': {
      const imgUrl = adapter ? await adapter.resolveMediaUrl(d.mediaId, d.src) : d.src || '';
      const imgAction = activeEdit ? ` data-image-action="widget-image" data-widget-path="${escapeHtml(pathPrefix)}"` : '';
      const ratioStyle = d.aspectRatio ? `aspect-ratio:${escapeHtml(d.aspectRatio)};` : '';
      if (imgUrl) {
        return `
          <figure class="widget-image-card"${imgAction}>
            <div class="widget-image-card__frame" style="${ratioStyle}">
              <img src="${escapeHtml(sanitizeUrl(imgUrl, { allowDataImage: true }))}" alt="${escapeHtml(d.alt || '')}" style="object-position:${escapeHtml(d.objectPosition || '50% 50%')}; transform:scale(${Number(d.zoom) || 1});">
              ${
                d.cornerTitle
                  ? `<div class="media-placeholder__corner"><div><div class="media-placeholder__corner-title">${escapeHtml(d.cornerTitle)}</div><div class="media-placeholder__corner-sub">${escapeHtml(d.cornerSub || '')}</div></div>${d.cornerBadge ? `<span class="badge-year">${escapeHtml(d.cornerBadge)}</span>` : ''}</div>`
                  : ''
              }
            </div>
            ${d.caption ? `<figcaption class="widget-image-card__caption"${editableAttrs(`${pathPrefix}.data.caption`, activeEdit)}>${sanitizeInlineRichText(d.caption)}</figcaption>` : ''}
          </figure>`;
      }
      return `
        <div class="media-placeholder widget-image-placeholder" style="${ratioStyle}"${imgAction}>
          <div class="media-placeholder__icon" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg>
          </div>
          <p class="media-placeholder__caption"${editableAttrs(`${pathPrefix}.data.caption`, activeEdit)}>${sanitizeInlineRichText(d.caption || '[ISI: Klik gambar di Mode Admin untuk mengunggah foto]')}</p>
          ${activeEdit ? '<span class="placeholder-tag">Klik untuk unggah / ganti / potong gambar</span>' : ''}
          ${
            d.cornerTitle
              ? `<div class="media-placeholder__corner"><div><div class="media-placeholder__corner-title">${escapeHtml(d.cornerTitle)}</div><div class="media-placeholder__corner-sub">${escapeHtml(d.cornerSub || '')}</div></div>${d.cornerBadge ? `<span class="badge-year">${escapeHtml(d.cornerBadge)}</span>` : ''}</div>`
              : ''
          }
        </div>`;
    }

    case 'gallery': {
      const items = d.items || [];
      const slidesHtml = await Promise.all(
        items.map(async (item, idx) => {
          const url = adapter ? await adapter.resolveMediaUrl(item.mediaId, item.src) : item.src || '';
          const clickAttr = activeEdit
            ? ` data-image-action="gallery-item" data-widget-path="${escapeHtml(pathPrefix)}" data-item-index="${idx}"`
            : '';
          return `
            <div class="w-gallery__slide ${idx === 0 ? 'is-active' : ''}" data-gallery-slide="${idx}"${clickAttr}>
              ${
                url
                  ? `<img src="${escapeHtml(sanitizeUrl(url, { allowDataImage: true }))}" alt="${escapeHtml(item.alt || '')}">`
                  : `<div class="w-gallery__empty"><span>${escapeHtml(item.caption || `[ISI: Slide ${idx + 1}]`)}</span>${activeEdit ? '<small>Klik untuk unggah foto</small>' : ''}</div>`
              }
              <div class="w-gallery__caption"${editableAttrs(`${pathPrefix}.data.items.${idx}.caption`, activeEdit)}>${sanitizeInlineRichText(item.caption || '')}</div>
            </div>`;
        })
      );
      return `
        <div class="w-gallery" data-widget-gallery>
          <div class="w-gallery__viewport">${slidesHtml.join('')}</div>
          <div class="w-gallery__controls">
            <button type="button" class="w-gallery__btn" data-gallery-prev aria-label="Slide sebelumnya">&lsaquo;</button>
            <span class="w-gallery__counter" data-gallery-counter>1 / ${Math.max(1, items.length)}</span>
            <button type="button" class="w-gallery__btn" data-gallery-next aria-label="Slide berikutnya">&rsaquo;</button>
          </div>
        </div>`;
    }

    case 'service_card': {
      const iconSvg = SERVICE_ICONS[d.icon] || SERVICE_ICONS.helmet;
      return `
        <article class="service-card">
          <div class="service-card__top">
            <div class="service-card__icon" aria-hidden="true">${iconSvg}</div>
            <span class="service-card__num"${editableAttrs(`${pathPrefix}.data.number`, activeEdit)}>${sanitizeInlineRichText(d.number || '01')}</span>
          </div>
          <h3 class="service-card__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title || '')}</h3>
          <p class="service-card__desc"${editableAttrs(`${pathPrefix}.data.description`, activeEdit)}>${sanitizeInlineRichText(d.description || '')}</p>
        </article>`;
    }

    case 'project_card': {
      const imgUrl = adapter ? await adapter.resolveMediaUrl(d.mediaId, d.imageSrc) : d.imageSrc || '';
      const imgAction = activeEdit ? ` data-image-action="project-image" data-widget-path="${escapeHtml(pathPrefix)}"` : '';
      return `
        <article class="project-card">
          <div class="project-card__media ${imgUrl ? 'has-image' : ''}"${imgAction}>
            ${
              imgUrl
                ? `<img src="${escapeHtml(sanitizeUrl(imgUrl, { allowDataImage: true }))}" alt="${escapeHtml(d.imageAlt || d.title || '')}">`
                : `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/></svg><span>${escapeHtml(d.imageAlt || '[ISI: Foto Proyek]')}</span>`
            }
          </div>
          <div class="project-card__body">
            <div class="project-card__meta">
              <span${editableAttrs(`${pathPrefix}.data.category`, activeEdit)}>${sanitizeInlineRichText(d.category || '')}</span>
              <span${editableAttrs(`${pathPrefix}.data.metaRight`, activeEdit)}>${sanitizeInlineRichText(d.metaRight || '')}</span>
            </div>
            <h3 class="project-card__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title || '')}</h3>
            <p class="project-card__desc"${editableAttrs(`${pathPrefix}.data.description`, activeEdit)}>${sanitizeInlineRichText(d.description || '')}</p>
          </div>
        </article>`;
    }

    case 'stat_counter': {
      const items = d.items || [];
      return `
        <div class="w-stats">
          ${items
            .map(
              (st, idx) => `
              <div class="w-stat-card">
                <div class="w-stat-card__value">
                  <span data-counter-target="${Number(st.value) || 0}">${Number(st.value) || 0}</span><span>${escapeHtml(st.suffix || '')}</span>
                </div>
                <div class="w-stat-card__label"${editableAttrs(`${pathPrefix}.data.items.${idx}.label`, activeEdit)}>${sanitizeInlineRichText(st.label || '')}</div>
              </div>`
            )
            .join('')}
        </div>`;
    }

    case 'timeline': {
      const items = d.items || [];
      return `
        <div class="w-timeline">
          ${items
            .map(
              (item, idx) => `
              <div class="w-timeline__item">
                <div class="w-timeline__dot"></div>
                <div class="w-timeline__content">
                  <span class="w-timeline__year"${editableAttrs(`${pathPrefix}.data.items.${idx}.year`, activeEdit)}>${sanitizeInlineRichText(item.year || '')}</span>
                  <h4 class="w-timeline__title"${editableAttrs(`${pathPrefix}.data.items.${idx}.title`, activeEdit)}>${sanitizeInlineRichText(item.title || '')}</h4>
                  <p class="w-timeline__desc"${editableAttrs(`${pathPrefix}.data.items.${idx}.description`, activeEdit)}>${sanitizeInlineRichText(item.description || '')}</p>
                </div>
              </div>`
            )
            .join('')}
        </div>`;
    }

    case 'testimonial': {
      return `
        <blockquote class="w-testimonial">
          <div class="w-testimonial__mark" aria-hidden="true">&ldquo;</div>
          <p class="w-testimonial__quote"${editableAttrs(`${pathPrefix}.data.quote`, activeEdit)}>${sanitizeInlineRichText(d.quote || '')}</p>
          <footer class="w-testimonial__footer">
            <strong class="w-testimonial__author"${editableAttrs(`${pathPrefix}.data.author`, activeEdit)}>${sanitizeInlineRichText(d.author || '')}</strong>
            <span class="w-testimonial__role"${editableAttrs(`${pathPrefix}.data.role`, activeEdit)}>${sanitizeInlineRichText(d.role || '')}</span>
          </footer>
        </blockquote>`;
    }

    case 'faq': {
      const items = d.items || [];
      return `
        <div class="w-faq" data-widget-faq>
          ${items
            .map(
              (item, idx) => `
              <div class="w-faq__item ${idx === 0 ? 'is-open' : ''}">
                <button type="button" class="w-faq__trigger" data-faq-toggle aria-expanded="${idx === 0 ? 'true' : 'false'}">
                  <span${editableAttrs(`${pathPrefix}.data.items.${idx}.question`, activeEdit)}>${sanitizeInlineRichText(item.question || '')}</span>
                  <span class="w-faq__plus" aria-hidden="true">+</span>
                </button>
                <div class="w-faq__panel">
                  <p${editableAttrs(`${pathPrefix}.data.items.${idx}.answer`, activeEdit)}>${sanitizeInlineRichText(item.answer || '')}</p>
                </div>
              </div>`
            )
            .join('')}
        </div>`;
    }

    case 'button': {
      const cls = d.variant === 'outline' ? 'btn btn--outline' : 'btn btn--primary';
      const targetAttr = d.openNewTab ? ' target="_blank" rel="noopener noreferrer"' : '';
      return `
        <div class="w-button-wrap">
          <a class="${cls}" href="${escapeHtml(sanitizeUrl(d.href || '#kontak'))}"${targetAttr}>
            <span${editableAttrs(`${pathPrefix}.data.label`, activeEdit)}>${sanitizeInlineRichText(d.label || 'Tombol')}</span>
          </a>
        </div>`;
    }

    case 'video': {
      const ytId = extractYouTubeId(d.youtubeUrl || '');
      return `
        <div class="w-video">
          ${d.title ? `<h3 class="w-video__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title)}</h3>` : ''}
          ${
            ytId
              ? `<div class="w-video__frame"><iframe src="https://www.youtube-nocookie.com/embed/${escapeHtml(ytId)}" title="${escapeHtml(stripHtmlToText(d.title || 'Video YouTube'))}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
              : `<div class="w-video__empty"><p>[ISI: Tempel tautan YouTube pada panel pengaturan widget Video]</p></div>`
          }
          ${d.caption ? `<p class="w-video__caption"${editableAttrs(`${pathPrefix}.data.caption`, activeEdit)}>${sanitizeInlineRichText(d.caption)}</p>` : ''}
        </div>`;
    }

    case 'map': {
      const query = d.query || site.address || 'Karawang, Jawa Barat';
      const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
      const embedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
      const height = Math.max(180, Math.min(600, Number(d.height) || 280));

      if (d.showCompanyContactCard) {
        return `
          <div class="contact-info-card">
            <h3 style="font-size: 1.2rem; font-weight: 800; color: var(--color-navy);">${escapeHtml(site.legalName || 'PT Izbiken Matahari Abadi')}</h3>
            <ul class="contact-list">
              <li class="contact-list__item">
                <div class="contact-list__icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                </div>
                <div>
                  <div class="contact-list__label">Alamat Kantor</div>
                  <div class="contact-list__value">${escapeHtml(site.address || '')}</div>
                </div>
              </li>
              <li class="contact-list__item">
                <div class="contact-list__icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                </div>
                <div>
                  <div class="contact-list__label">Telepon / WhatsApp</div>
                  <div class="contact-list__value"><a href="${escapeHtml(sanitizeUrl(site.whatsappUrl || 'https://wa.me/6285717274020'))}" target="_blank" rel="noopener noreferrer">${escapeHtml(site.phoneDisplay || '0857-1727-4020')}</a></div>
                </div>
              </li>
              <li class="contact-list__item">
                <div class="contact-list__icon" aria-hidden="true">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
                </div>
                <div>
                  <div class="contact-list__label">Email Resmi</div>
                  <div class="contact-list__value">${escapeHtml(site.email || '[ISI: email resmi perusahaan]')}</div>
                </div>
              </li>
            </ul>
            <div class="contact-actions">
              <a href="${escapeHtml(sanitizeUrl(site.whatsappUrl || 'https://wa.me/6285717274020'))}" target="_blank" rel="noopener noreferrer" class="btn btn--primary btn--sm">Chat WhatsApp</a>
              <a href="${escapeHtml(sanitizeUrl(site.mapsUrl || mapsUrl))}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">${escapeHtml(d.buttonLabel || 'Buka Google Maps')}</a>
            </div>
          </div>`;
      }

      return `
        <div class="w-map">
          <iframe class="w-map__frame" style="height:${height}px" src="${escapeHtml(embedUrl)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Peta Lokasi"></iframe>
          <div class="w-map__footer">
            <span>${escapeHtml(query)}</span>
            <a href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="btn btn--outline btn--sm">${escapeHtml(d.buttonLabel || 'Buka di Google Maps')}</a>
          </div>
        </div>`;
    }

    case 'contact_form': {
      return `
        <div class="contact-form-card">
          <h3 style="font-size: 1.2rem; font-weight: 800; color: var(--color-navy);"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title || 'Kirim Pesan')}</h3>
          <p style="font-size: 0.9rem; color: var(--color-text-muted); margin-top: 0.35rem;"${editableAttrs(`${pathPrefix}.data.subtitle`, activeEdit)}>${sanitizeInlineRichText(d.subtitle || '')}</p>
          <form class="form-grid" data-dynamic-contact-form novalidate>
            <div class="hp-field" aria-hidden="true">
              <label>Website</label>
              <input type="text" name="website_url" tabindex="-1" autocomplete="off">
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label class="form-label">Nama Lengkap *</label>
                <input class="form-input" type="text" name="name" placeholder="Nama Anda" required maxlength="120">
              </div>
              <div class="form-field">
                <label class="form-label">Email / No. WhatsApp *</label>
                <input class="form-input" type="text" name="contact" placeholder="email@contoh.com atau 08xx" required maxlength="160">
              </div>
            </div>
            <div class="form-field">
              <label class="form-label">Subjek</label>
              <input class="form-input" type="text" name="subject" placeholder="Keperluan pesan Anda" maxlength="160">
            </div>
            <div class="form-field">
              <label class="form-label">Pesan *</label>
              <textarea class="form-textarea" name="message" placeholder="Tuliskan pertanyaan atau kebutuhan Anda..." required maxlength="2000"></textarea>
            </div>
            <div class="form-feedback" data-form-feedback role="status" aria-live="polite"></div>
            <div>
              <button type="submit" class="btn btn--primary">${escapeHtml(stripHtmlToText(d.submitLabel || 'Kirim Pesan'))}</button>
            </div>
          </form>
        </div>`;
    }

    case 'table': {
      const headers = d.headers || [];
      const rows = d.rows || [];
      return `
        <div class="w-table-wrap">
          ${d.caption ? `<div class="w-table__caption"${editableAttrs(`${pathPrefix}.data.caption`, activeEdit)}>${sanitizeInlineRichText(d.caption)}</div>` : ''}
          <table class="w-table">
            <thead>
              <tr>${headers.map((h, i) => `<th${editableAttrs(`${pathPrefix}.data.headers.${i}`, activeEdit)}>${sanitizeInlineRichText(h)}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r, rIdx) =>
                    `<tr>${r.map((cell, cIdx) => `<td${editableAttrs(`${pathPrefix}.data.rows.${rIdx}.${cIdx}`, activeEdit)}>${sanitizeInlineRichText(cell)}</td>`).join('')}</tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`;
    }

    case 'logo_strip': {
      const items = d.items || [];
      const cards = await Promise.all(
        items.map(async (item, idx) => {
          const url = adapter ? await adapter.resolveMediaUrl(item.mediaId, item.src) : item.src || '';
          const clickAttr = activeEdit
            ? ` data-image-action="logo-strip-item" data-widget-path="${escapeHtml(pathPrefix)}" data-item-index="${idx}"`
            : '';
          return `
            <div class="w-logo-strip__item"${clickAttr}>
              ${
                url
                  ? `<img src="${escapeHtml(sanitizeUrl(url, { allowDataImage: true }))}" alt="${escapeHtml(item.name || '')}">`
                  : `<span>${escapeHtml(item.name || `[ISI: Mitra ${idx + 1}]`)}</span>`
              }
            </div>`;
        })
      );
      return `
        <div class="w-logo-strip">
          ${d.title ? `<p class="w-logo-strip__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title)}</p>` : ''}
          <div class="w-logo-strip__grid">${cards.join('')}</div>
        </div>`;
    }

    case 'banner': {
      const metaItems = d.metaItems || [];
      return `
        <div class="corporate-strip">
          <div>
            <h3 class="corporate-strip__title"${editableAttrs(`${pathPrefix}.data.title`, activeEdit)}>${sanitizeInlineRichText(d.title || '')}</h3>
            <p class="corporate-strip__desc"${editableAttrs(`${pathPrefix}.data.description`, activeEdit)}>${sanitizeInlineRichText(d.description || '')}</p>
            ${
              d.ctaLabel
                ? `<div style="margin-top:1.25rem;"><a href="${escapeHtml(sanitizeUrl(d.ctaHref || '#kontak'))}" class="btn btn--primary btn--sm"><span${editableAttrs(`${pathPrefix}.data.ctaLabel`, activeEdit)}>${sanitizeInlineRichText(d.ctaLabel)}</span></a></div>`
                : ''
            }
          </div>
          ${
            metaItems.length
              ? `<div class="corporate-strip__meta">${metaItems
                  .map(
                    (m, idx) => `
                    <div>
                      <div class="corporate-strip__item-label"${editableAttrs(`${pathPrefix}.data.metaItems.${idx}.label`, activeEdit)}>${sanitizeInlineRichText(m.label || '')}</div>
                      <div class="corporate-strip__item-val"${editableAttrs(`${pathPrefix}.data.metaItems.${idx}.value`, activeEdit)}>${sanitizeInlineRichText(m.value || '')}</div>
                    </div>`
                  )
                  .join('')}</div>`
              : ''
          }
        </div>`;
    }

    case 'spacer': {
      const h = Math.max(8, Math.min(200, Number(d.height) || 36));
      return `
        <div class="w-spacer" style="height:${h}px">
          ${d.showLine ? '<hr class="w-spacer__line">' : ''}
        </div>`;
    }

    case 'custom_html': {
      return `<div class="w-custom-html">${sanitizeCustomHtml(d.html || '')}</div>`;
    }

    default:
      return `<div class="widget-text-box">${sanitizeInlineRichText(d.html || '')}</div>`;
  }
}

/**
 * Merender seluruh daftar section (untuk Beranda atau Halaman Tambahan) ke `#dynamic-sections`.
 */
export async function renderSections(
  content,
  {
    container,
    adapter = null,
    editMode = false,
    previewMode = false,
    selectedSectionId = null,
    selectedWidgetId = null,
    activePageSlug = '',
    onContactSubmit = null,
  } = {}
) {
  if (!container) return;

  const activeEdit = Boolean(editMode && !previewMode);
  let targetSections = content.sections || [];
  let pathRoot = 'sections';
  let activePageObj = null;

  if (activePageSlug) {
    const pIdx = (content.pages || []).findIndex((p) => p.slug === activePageSlug);
    if (pIdx >= 0) {
      activePageObj = content.pages[pIdx];
      targetSections = activePageObj.sections || [];
      pathRoot = `pages.${pIdx}.sections`;
    } else {
      // Halaman #page/<slug> tidak ditemukan -> tampilkan halaman 404 korporat yang rapi
      container.innerHTML = `
        <section class="section" style="padding-top: calc(var(--header-height) + 4rem); min-height: 70vh; display:flex; align-items:center;">
          <div class="container">
            <div style="max-width:640px;background:#FFFFFF;border:1px solid var(--color-border);border-top:4px solid var(--color-primary);border-radius:var(--radius-md);padding:2.75rem;">
              <div class="eyebrow" style="margin-bottom:0.85rem;"><span class="eyebrow__dot"></span><span>Error 404</span></div>
              <h1 class="section-title" style="margin-top:0;">Halaman "${escapeHtml(activePageSlug)}" Tidak Ditemukan</h1>
              <p class="section-lead" style="margin-bottom:1.75rem;">Maaf, halaman yang Anda tuju belum tersedia atau sudah dihapus. Silakan kembali ke beranda PT Izbiken Matahari Abadi.</p>
              <a href="#hero" class="btn btn--primary">Kembali ke Beranda</a>
            </div>
          </div>
        </section>
      `;
      return;
    }
  }

  const fragments = [];

  // Header halaman tambahan jika sedang melihat halaman non-beranda
  if (activePageObj) {
    fragments.push(`
      <section class="section section--white subpage-banner">
        <div class="container">
          <a href="#hero" class="subpage-back-link">&larr; Kembali ke Beranda</a>
          <h1 class="section-title" style="margin-top:0.5rem;">${escapeHtml(activePageObj.title)}</h1>
        </div>
      </section>
    `);
  }

  // Tombol tambah section di paling atas (setelah Hero) saat Mode Admin aktif
  if (activeEdit) {
    fragments.push(`
      <div class="adm-insert-section-bar">
        <button type="button" class="adm-insert-btn" data-admin-action="add-section" data-insert-index="0">+ Tambah Section di Sini</button>
      </div>
    `);
  }

  for (let sIdx = 0; sIdx < targetSections.length; sIdx++) {
    const sec = targetSections[sIdx];
    if (!sec.visible && !activeEdit) continue;

    const secCols = Math.max(1, Math.min(4, Number(sec.columns) || 4));
    const bgCls = sec.bgVariant === 'white' ? 'section--white' : '';
    const customBgStyle = sec.bgVariant === 'custom' && sec.customBg ? `background:${escapeHtml(sec.customBg)};` : '';
    const padCls = sec.paddingY === 'compact' ? 'section--compact' : sec.paddingY === 'spacious' ? 'section--spacious' : '';
    const isSecSelected = activeEdit && selectedSectionId === sec.id && !selectedWidgetId;

    const widgetsHtmlArr = [];
    const widgets = sec.widgets || [];

    for (let wIdx = 0; wIdx < widgets.length; wIdx++) {
      const w = widgets[wIdx];
      const st = w.style || {};
      const colSpan = Math.max(1, Math.min(secCols, Number(st.colSpan) || 1));
      const padClass = `w-pad-${st.padding || 'md'}`;
      const alignClass = `w-align-${st.align || 'left'}`;
      const devClasses = [
        st.hideDesktop ? 'w-hide-desktop' : '',
        st.hideMobile ? 'w-hide-mobile' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const animAttr = !activeEdit && st.animation && st.animation !== 'none' ? ` data-anim="${escapeHtml(st.animation)}"` : '';

      const inlineStyles = [`--w-span:${colSpan};`];
      const customColorClasses = [];
      if (st.bgColor) {
        inlineStyles.push(`--w-bg-color:${escapeHtml(st.bgColor)};`);
        customColorClasses.push('has-custom-bg-color');
      }
      if (st.textColor) {
        inlineStyles.push(`--w-text-color:${escapeHtml(st.textColor)};`);
        customColorClasses.push('has-custom-text-color');
      }
      if (st.fontSize && st.fontSize !== 'normal') {
        inlineStyles.push(`font-size:${st.fontSize === 'sm' ? '0.9em' : '1.12em'};`);
      }

      const widgetPath = `${pathRoot}.${sIdx}.widgets.${wIdx}`;
      const innerHtml = await renderWidgetInnerHtml(w, widgetPath, content, adapter, activeEdit);
      const isWSelected = activeEdit && selectedWidgetId === w.id;

      const chromeHtml = activeEdit
        ? `
          <div class="adm-widget-bar" data-admin-chrome>
            <span class="adm-drag-handle" data-widget-drag-handle title="Tarik untuk memindahkan widget">&#x2630;</span>
            <span class="adm-widget-tag">${escapeHtml(w.type)} (${colSpan}/${secCols})</span>
            ${w.locked ? '<span class="adm-lock-badge" title="Widget terkunci">Terkunci</span>' : ''}
            <button type="button" class="adm-mini-btn" data-admin-action="select-widget" data-section-id="${escapeHtml(sec.id)}" data-widget-id="${escapeHtml(w.id)}" title="Pengaturan Widget">&#9881;</button>
            <button type="button" class="adm-mini-btn" data-admin-action="duplicate-widget" data-section-id="${escapeHtml(sec.id)}" data-widget-id="${escapeHtml(w.id)}" title="Duplikat">&#10697;</button>
            ${
              w.locked
                ? ''
                : `<button type="button" class="adm-mini-btn adm-mini-btn--danger" data-admin-action="delete-widget" data-section-id="${escapeHtml(sec.id)}" data-widget-id="${escapeHtml(w.id)}" title="Hapus Widget">&times;</button>`
            }
          </div>
          <div class="adm-resize-edge" data-resize-widget="${escapeHtml(w.id)}" data-section-id="${escapeHtml(sec.id)}" title="Tarik tepi untuk ubah lebar kolom"></div>
        `
        : '';

      widgetsHtmlArr.push(`
        <div
          class="widget-shell ${padClass} ${alignClass} ${devClasses} ${customColorClasses.join(' ')} ${isWSelected ? 'is-admin-selected' : ''} ${w.locked && activeEdit ? 'is-locked' : ''}"
          style="${inlineStyles.join('')}"
          data-widget-id="${escapeHtml(w.id)}"
          data-section-id="${escapeHtml(sec.id)}"
          data-widget-type="${escapeHtml(w.type)}"
          ${animAttr}
        >
          ${chromeHtml}
          <div class="widget-shell__content">${innerHtml}</div>
        </div>
      `);
    }

    const sectionChrome = activeEdit
      ? `
        <div class="adm-section-bar" data-admin-chrome>
          <span class="adm-drag-handle" data-section-drag-handle title="Tarik untuk memindahkan urutan section">&#x2630;</span>
          <strong class="adm-section-name">${escapeHtml(sec.name || 'Section')}</strong>
          <span class="adm-section-meta">#${escapeHtml(sec.anchor || sec.id)} &bull; ${secCols} kolom${!sec.visible ? ' &bull; Tersembunyi' : ''}</span>
          <div class="adm-section-actions">
            <button type="button" class="adm-chip-btn" data-admin-action="open-widget-picker" data-section-id="${escapeHtml(sec.id)}">+ Widget</button>
            <button type="button" class="adm-chip-btn" data-admin-action="select-section" data-section-id="${escapeHtml(sec.id)}">Atur Section</button>
            <button type="button" class="adm-chip-btn" data-admin-action="duplicate-section" data-section-id="${escapeHtml(sec.id)}">Duplikat</button>
            ${
              sec.locked
                ? ''
                : `<button type="button" class="adm-chip-btn adm-chip-btn--danger" data-admin-action="delete-section" data-section-id="${escapeHtml(sec.id)}">Hapus</button>`
            }
          </div>
        </div>
      `
      : '';

    const insertAfterBar = activeEdit
      ? `
        <div class="adm-insert-section-bar">
          <button type="button" class="adm-insert-btn" data-admin-action="add-section" data-insert-index="${sIdx + 1}">+ Tambah Section di Sini</button>
        </div>
      `
      : '';

    fragments.push(`
      <div class="section-sortable-item" data-section-wrapper="${escapeHtml(sec.id)}">
        <section
          class="section ${bgCls} ${padCls} ${isSecSelected ? 'is-admin-selected' : ''} ${!sec.visible && activeEdit ? 'is-admin-hidden' : ''}"
          id="${escapeHtml(sec.anchor || sec.id)}"
          data-section-id="${escapeHtml(sec.id)}"
          style="${customBgStyle}"
        >
          ${sectionChrome}
          <div class="container">
            <div class="dynamic-grid dynamic-grid--cols-${secCols}" data-widget-list="${escapeHtml(sec.id)}" data-max-cols="${secCols}">
              ${widgetsHtmlArr.join('')}
            </div>
            ${
              activeEdit && widgets.length === 0
                ? `<div class="adm-empty-section"><button type="button" class="adm-btn adm-btn--outline" data-admin-action="open-widget-picker" data-section-id="${escapeHtml(sec.id)}">+ Tambah Widget Pertama</button></div>`
                : ''
            }
          </div>
        </section>
        ${insertAfterBar}
      </div>
    `);
  }

  container.innerHTML = fragments.join('');

  // Pasang perilaku interaktif pada widget yang baru dirender (FAQ, Galeri, Counter, Form Kontak)
  bindInteractiveWidgets(container, { onContactSubmit, activeEdit });
}

/**
 * Mengaktifkan perilaku interaktif pada widget publik (FAQ accordion, slider galeri, counter, form kontak).
 */
function bindInteractiveWidgets(container, { onContactSubmit, activeEdit }) {
  // 1. FAQ Accordion
  container.querySelectorAll('[data-widget-faq]').forEach((faqEl) => {
    faqEl.querySelectorAll('[data-faq-toggle]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        if (activeEdit && e.target.closest('[contenteditable="true"]')) return;
        const item = btn.closest('.w-faq__item');
        if (!item) return;
        const nextOpen = !item.classList.contains('is-open');
        item.classList.toggle('is-open', nextOpen);
        btn.setAttribute('aria-expanded', String(nextOpen));
      });
    });
  });

  // 2. Galeri / Slider
  container.querySelectorAll('[data-widget-gallery]').forEach((galEl) => {
    const slides = Array.from(galEl.querySelectorAll('[data-gallery-slide]'));
    const counter = galEl.querySelector('[data-gallery-counter]');
    let idx = 0;

    function showSlide(next) {
      if (!slides.length) return;
      idx = (next + slides.length) % slides.length;
      slides.forEach((s, i) => s.classList.toggle('is-active', i === idx));
      if (counter) counter.textContent = `${idx + 1} / ${slides.length}`;
    }

    galEl.querySelector('[data-gallery-prev]')?.addEventListener('click', () => showSlide(idx - 1));
    galEl.querySelector('[data-gallery-next]')?.addEventListener('click', () => showSlide(idx + 1));
  });

  // 3. Animasi Angka Statistik (saat masuk layar)
  const counters = container.querySelectorAll('[data-counter-target]');
  if (counters.length && 'IntersectionObserver' in window) {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target;
          const target = Number(el.getAttribute('data-counter-target')) || 0;
          obs.unobserve(el);
          if (reduced || target === 0) {
            el.textContent = String(target);
            return;
          }
          const duration = 900;
          const start = performance.now();
          function step(now) {
            const t = Math.min(1, (now - start) / duration);
            const eased = 1 - Math.pow(1 - t, 3);
            el.textContent = String(Math.round(target * eased));
            if (t < 1) requestAnimationFrame(step);
          }
          requestAnimationFrame(step);
        });
      },
      { threshold: 0.35 }
    );
    counters.forEach((el) => obs.observe(el));
  }

  // 4. Form Kontak Dinamis (dengan honeypot)
  container.querySelectorAll('[data-dynamic-contact-form]').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const feedback = form.querySelector('[data-form-feedback]');
      const hp = form.querySelector('input[name="website_url"]')?.value.trim() || '';
      if (hp) {
        form.reset();
        return;
      }

      const payload = {
        name: form.querySelector('input[name="name"]')?.value.trim() || '',
        contact: form.querySelector('input[name="contact"]')?.value.trim() || '',
        subject: form.querySelector('input[name="subject"]')?.value.trim() || '',
        message: form.querySelector('textarea[name="message"]')?.value.trim() || '',
      };

      if (!payload.name || !payload.contact || !payload.message) {
        if (feedback) {
          feedback.className = 'form-feedback is-visible form-feedback--error';
          feedback.textContent = 'Mohon lengkapi Nama Lengkap, Email/No. WhatsApp, dan Pesan Anda terlebih dahulu.';
        }
        return;
      }

      if (typeof onContactSubmit === 'function') {
        const res = await onContactSubmit(payload);
        if (feedback) {
          feedback.className = `form-feedback is-visible ${res?.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
          feedback.textContent = res?.message || 'Pesan diterima.';
        }
        if (res?.ok) form.reset();
      }
    });
  });
}
