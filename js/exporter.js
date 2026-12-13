/**
 * EKSPOR SITUS STATIS (JSZIP) — PT IZBIKEN MATAHARI ABADI
 * --------------------------------------------------------
 * Menghasilkan arsip ZIP siap hosting di mana saja berdasarkan konten TERBITAN:
 * - index.html (bersih tanpa Mode Admin, tanpa banner demo, CSP ketat)
 * - css/styles.css
 * - js/config.js, js/sanitizer.js, js/renderer.js, js/static-boot.js
 * - data/site-content.json (seluruh mediaId termasuk gambar latar Hero diubah ke assets/...)
 * - assets/* (semua gambar WebP yang dipakai konten terbitan)
 */

import { deepClone } from './storageAdapter.js';

async function collectAndRewriteMedia(obj, adapter, assetsFolder, seen = new Map()) {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const item of obj) {
      await collectAndRewriteMedia(item, adapter, assetsFolder, seen);
    }
    return;
  }

  const pairs = [
    ['logoMediaId', 'logoSrc'],
    ['faviconMediaId', 'faviconSrc'],
    ['mediaId', 'imageSrc'],
    ['mediaId', 'src'],
  ];

  for (const [idKey, srcKey] of pairs) {
    const medId = obj[idKey];
    if (medId && typeof medId === 'string' && Object.prototype.hasOwnProperty.call(obj, srcKey)) {
      if (seen.has(medId)) {
        obj[srcKey] = seen.get(medId);
        obj[idKey] = '';
        continue;
      }
      const rec = await adapter.getMediaBlob(medId);
      if (rec && rec.blob) {
        const ext = (rec.mimeType?.split('/')[1] || 'webp').replace(/[^a-z0-9]/gi, '');
        const safeName = `${medId}.${ext}`;
        const relPath = `assets/${safeName}`;
        assetsFolder.file(safeName, rec.blob);
        seen.set(medId, relPath);
        obj[srcKey] = relPath;
        obj[idKey] = '';
      }
    }
  }

  for (const key of Object.keys(obj)) {
    await collectAndRewriteMedia(obj[key], adapter, assetsFolder, seen);
  }
}

async function fetchTextAsset(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Gagal membaca file ${path} untuk ekspor.`);
  return res.text();
}

function buildStaticBootScript() {
  return `/**
 * Boot Situs Statis Publik — PT Izbiken Matahari Abadi
 */
import {
  applyThemeVariables,
  applySiteMeta,
  renderNavigation,
  renderBrandLogoElements,
  renderHeroContent,
  renderSections,
  renderFooter,
} from './renderer.js';

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let siteContent = null;
let lenisInstance = null;

function getPageSlugFromHash() {
  const m = window.location.hash.match(/^#page\\/([a-z0-9-]+)$/i);
  return m ? m[1] : '';
}

function playEntrance() {
  if (prefersReducedMotion || !window.gsap) return;
  const gsap = window.gsap;
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.fromTo('#site-header', { opacity: 0, y: -24 }, { opacity: 1, y: 0, duration: 0.62, clearProps: 'transform,opacity' }, 0);
  if (!getPageSlugFromHash() && !document.getElementById('hero')?.hidden) {
    tl.fromTo('#hero-bg-layer', { scale: 1.12, filter: 'brightness(0.8)' }, { scale: 1, filter: 'brightness(1)', duration: 1.2, clearProps: 'transform,filter' }, 0);
    tl.fromTo('.hero-badge', { opacity: 0, x: -22 }, { opacity: 1, x: 0, duration: 0.55, clearProps: 'transform,opacity' }, 0.14);
    tl.fromTo('#hero-title', { opacity: 0, y: 44, clipPath: 'inset(0 0 100% 0)' }, { opacity: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.9, ease: 'power4.out', clearProps: 'transform,opacity,clipPath' }, 0.22);
    tl.fromTo('#hero-subtitle', { opacity: 0, y: 26 }, { opacity: 1, y: 0, duration: 0.68, clearProps: 'transform,opacity' }, 0.38);
    tl.fromTo('.hero-cta-wrap', { opacity: 0, y: 22, scale: 0.94 }, { opacity: 1, y: 0, scale: 1, duration: 0.6, ease: 'back.out(1.45)', clearProps: 'transform,opacity' }, 0.52);
  }
}

function buildScrollReveal() {
  if (prefersReducedMotion || !window.gsap || !window.ScrollTrigger) return;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.getAll().forEach((st) => st.kill());
  document.querySelectorAll('.dynamic-grid').forEach((grid) => {
    Array.from(grid.querySelectorAll(':scope > [data-anim]')).forEach((el, idx) => {
      gsap.fromTo(el, { opacity: 0, y: 36, scale: 0.975 }, {
        opacity: 1, y: 0, scale: 1, duration: 0.75, delay: (idx % 4) * 0.085, ease: 'power3.out', clearProps: 'transform,opacity',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      });
    });
  });
  document.querySelectorAll('.w-image__frame, .project-card__media.has-image').forEach((frame) => {
    gsap.fromTo(frame, { clipPath: 'inset(8% 0% 8% 0%)', opacity: 0.7 }, {
      clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 0.85, ease: 'power3.out', clearProps: 'clipPath,opacity',
      scrollTrigger: { trigger: frame, start: 'top 88%', once: true },
    });
  });
  ScrollTrigger.refresh();
}

function initScrollAndNav() {
  const header = document.getElementById('site-header');
  const bar = document.getElementById('scroll-progress-bar');
  const onScroll = () => {
    const y = window.scrollY || 0;
    header?.classList.toggle('is-scrolled', y > 40);
    if (bar) {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      bar.style.transform = 'scaleX(' + Math.min(1, Math.max(0, y / max)) + ')';
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  if (!prefersReducedMotion && window.Lenis && window.gsap) {
    if (window.ScrollTrigger) window.gsap.registerPlugin(window.ScrollTrigger);
    lenisInstance = new window.Lenis({ duration: 1.08, smoothWheel: true });
    if (window.ScrollTrigger) lenisInstance.on('scroll', window.ScrollTrigger.update);
    window.gsap.ticker.add((t) => lenisInstance.raf(t * 1000));
    window.gsap.ticker.lagSmoothing(0);
  }
}

async function renderPage() {
  const slug = getPageSlugFromHash();
  applyThemeVariables(siteContent.theme);
  await applySiteMeta(siteContent.site);
  renderNavigation(siteContent, { activePageSlug: slug });
  await renderBrandLogoElements(siteContent.site);
  await renderHeroContent(siteContent, { isSubPage: Boolean(slug) });
  await renderSections(siteContent, {
    container: document.getElementById('dynamic-sections'),
    activePageSlug: slug,
    onContactSubmit: async () => ({
      ok: true,
      message: 'Terima kasih. Untuk respon cepat, silakan hubungi WhatsApp ' + (siteContent.site?.phoneDisplay || '0857-1727-4020') + '.',
    }),
  });
  renderFooter(siteContent);
  buildScrollReveal();
}

async function boot() {
  const res = await fetch('data/site-content.json');
  siteContent = await res.json();
  initScrollAndNav();
  await renderPage();
  playEntrance();
  window.addEventListener('hashchange', async () => {
    window.scrollTo({ top: 0 });
    await renderPage();
    playEntrance();
  });
}

boot().catch((e) => { console.error(e); });
`;
}

function buildStaticIndexHtml(content) {
  const title = (content.site?.seoTitle || 'PT Izbiken Matahari Abadi').replace(/</g, '&lt;');
  const desc = (content.site?.seoDescription || '').replace(/"/g, '&quot;');
  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="referrer" content="strict-origin-when-cross-origin">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob: https:; connect-src 'self' blob: data: https://cdn.jsdelivr.net; frame-src https://www.youtube-nocookie.com https://maps.google.com https://www.google.com; object-src 'none'; base-uri 'self'; form-action 'self';">
  <title>${title}</title>
  <link rel="icon" type="image/png" href="assets/logo-badge.png">
  <meta name="description" content="${desc}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.css">
  <link rel="stylesheet" href="css/styles.css">
</head>
<body>
  <div class="scroll-progress" aria-hidden="true"><div class="scroll-progress__bar" id="scroll-progress-bar"></div></div>

  <header class="site-header" id="site-header">
    <div class="container site-header__inner">
      <a href="#hero" class="brand-logo" data-logo-group><img class="brand-logo__img" data-brand-logo src="assets/logo.png" alt="Logo"><span class="brand-logo__fallback" data-logo-fallback hidden>izbiken</span></a>
      <nav class="site-nav" aria-label="Navigasi utama">
        <ul class="site-nav__list" id="desktop-nav-list"></ul>
      </nav>
    </div>
  </header>

  <main id="main-content">
    <section class="hero-section" id="hero" data-section-id="hero" data-locked="true">
      <div class="hero-stage" id="hero-stage">
        <div class="hero-bg-layer" id="hero-bg-layer" aria-hidden="true"></div>
        <div class="hero-bg-overlay" id="hero-bg-overlay" aria-hidden="true"></div>
        <div class="hero-ambient__accent-bar" aria-hidden="true"></div>
        <div class="container hero-content-layer">
          <div class="hero-copy-primary" id="hero-copy-primary">
            <div class="hero-badge"><span class="hero-badge__accent"></span><span id="hero-badge-text"></span></div>
            <h1 class="hero-title" id="hero-title"></h1>
            <p class="hero-subtitle" id="hero-subtitle"></p>
            <div class="hero-cta-wrap"><a href="#tentang-kami" class="btn btn--primary" id="hero-cta"><span id="hero-cta-label">Pelajari Lebih Lanjut</span></a></div>
          </div>
        </div>
        <div class="hero-slider-controls" id="hero-slider-controls" hidden>
          <div class="hero-slider-dots" id="hero-slider-dots"></div>
          <div class="hero-slider-arrows">
            <button type="button" class="hero-slider-arrow" id="hero-slide-prev" aria-label="Gambar sebelumnya">&lsaquo;</button>
            <button type="button" class="hero-slider-arrow" id="hero-slide-next" aria-label="Gambar berikutnya">&rsaquo;</button>
          </div>
        </div>
        <div class="hero-scroll-cue" id="hero-scroll-cue"><span class="hero-scroll-cue__line"></span><span>Gulir ke bawah</span></div>
      </div>
    </section>
    <div id="dynamic-sections"></div>
  </main>

  <footer class="site-footer" id="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <a href="#hero" class="brand-logo" data-logo-group><img class="brand-logo__img" data-brand-logo src="assets/logo.png" alt="Logo"><span class="brand-logo__fallback" data-logo-fallback hidden>izbiken</span></a>
          <p class="footer-brand__desc" id="footer-brand-desc"></p>
          <div class="footer-contact-mini"><a id="footer-wa-link" target="_blank" rel="noopener noreferrer"></a><span id="footer-email-text"></span></div>
        </div>
        <div><h2 class="footer-heading">Tautan Cepat</h2><ul class="footer-links" id="footer-quick-links"></ul></div>
        <div><h2 class="footer-heading">Media Sosial</h2><div class="social-list" id="footer-social-list"></div></div>
      </div>
      <div class="footer-bottom"><p id="footer-copyright-text"></p></div>
    </div>
  </footer>

  <script src="https://cdn.jsdelivr.net/npm/dompurify@3.5.1/dist/purify.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js"></script>
  <script src="https://cdn.jsdelivr.net/npm/lenis@1.3.30/dist/lenis.min.js"></script>
  <script src="js/config.js"></script>
  <script type="module" src="js/static-boot.js"></script>
</body>
</html>`;
}

export async function exportStaticSiteZip({ content, adapter }) {
  if (typeof window.JSZip !== 'function') {
    throw new Error('Library JSZip belum termuat dari CDN.');
  }

  const zip = new window.JSZip();
  const exportContent = deepClone(content);
  const assetsFolder = zip.folder('assets');

  await collectAndRewriteMedia(exportContent, adapter, assetsFolder);

  for (const optionalFile of ['assets/logo.png', 'assets/logo-badge.png']) {
    try {
      const resp = await fetch(optionalFile);
      if (resp.ok) {
        const blob = await resp.blob();
        assetsFolder.file(optionalFile.replace('assets/', ''), blob);
      }
    } catch {
      // Abaikan jika tidak ada
    }
  }

  let cssStyles = '';
  try {
    cssStyles = await fetchTextAsset('css/styles.css');
  } catch {
    cssStyles = document.getElementById('izbiken-public-css')?.textContent || '';
  }

  let hasModularJs = true;
  let jsConfig = '';
  let jsSanitizer = '';
  let jsRenderer = '';
  try {
    jsConfig = await fetchTextAsset('js/config.js');
    jsSanitizer = await fetchTextAsset('js/sanitizer.js');
    jsRenderer = await fetchTextAsset('js/renderer.js');
  } catch {
    hasModularJs = false;
  }

  try {
    const html404 = await fetchTextAsset('404.html');
    zip.file('404.html', html404);
  } catch {
    // Opsional
  }

  if (hasModularJs) {
    zip.file('index.html', buildStaticIndexHtml(exportContent));
    zip.file('data/site-content.json', JSON.stringify(exportContent, null, 2));
    zip.file('css/styles.css', cssStyles);
    zip.file('js/config.js', jsConfig);
    zip.file('js/sanitizer.js', jsSanitizer);
    zip.file('js/renderer.js', jsRenderer);
    zip.file('js/static-boot.js', buildStaticBootScript());
  } else {
    // Mode ekspor dari 1 file HTML mandiri: kemas index.html + data/site-content.json + css/styles.css
    zip.file('index.html', document.documentElement.outerHTML);
    zip.file('data/site-content.json', JSON.stringify(exportContent, null, 2));
    if (cssStyles) zip.file('css/styles.css', cssStyles);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const filename = `izbiken-static-site-${new Date().toISOString().slice(0, 10)}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
  return { filename };
}
