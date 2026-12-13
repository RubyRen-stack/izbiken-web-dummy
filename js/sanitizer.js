/**
 * MODUL SANITASI ANTI-XSS — PT IZBIKEN MATAHARI ABADI
 * ----------------------------------------------------
 * Menggunakan DOMPurify (versi dipin via CDN) untuk membersihkan:
 * 1) Teks kaya inline (tebal, miring, tautan, ukuran, warna, rata teks).
 * 2) HTML Kustom pada widget HTML Kustom (blokir script, event handler, iframe berbahaya).
 * 3) Validasi URL aman (mencegah skema javascript:, vbscript:, data:text/html).
 */

const SAFE_URL_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

/**
 * Validasi URL tautan agar aman dari injeksi javascript: atau data: berbahaya.
 */
export function sanitizeUrl(rawUrl, { allowRelative = true, allowDataImage = false } = {}) {
  const val = String(rawUrl || '').trim();
  if (!val) return '#';

  // Izinkan tautan anchor internal dan path relatif bersih
  if (allowRelative && (val.startsWith('#') || val.startsWith('/') || val.startsWith('./') || val.startsWith('assets/'))) {
    return val;
  }

  // Izinkan blob: untuk pratinjau media lokal IndexedDB
  if (val.startsWith('blob:')) {
    return val;
  }

  // Izinkan data:image/* hanya jika secara eksplisit diminta (untuk gambar)
  if (allowDataImage && /^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(val)) {
    return val;
  }

  try {
    const parsed = new URL(val, window.location.origin);
    if (SAFE_URL_PROTOCOLS.includes(parsed.protocol)) {
      return val;
    }
  } catch {
    return '#';
  }
  return '#';
}

/**
 * Mengekstrak ID video YouTube yang valid untuk embed yang aman.
 */
export function extractYouTubeId(rawInput) {
  const val = String(rawInput || '').trim();
  if (!val) return '';
  if (/^[a-zA-Z0-9_-]{11}$/.test(val)) return val;

  try {
    const url = new URL(val);
    if (url.hostname.includes('youtu.be')) {
      const id = url.pathname.replace('/', '').slice(0, 11);
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }
    if (url.hostname.includes('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const match = url.pathname.match(/\/(?:embed|shorts)\/([a-zA-Z0-9_-]{11})/);
      if (match) return match[1];
    }
  } catch {
    return '';
  }
  return '';
}

/**
 * Escape karakter HTML menjadi teks polos (fallback jika DOMPurify gagal dimuat).
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Sanitasi teks kaya inline hasil edit langsung (hanya tag format dasar yang aman).
 */
export function sanitizeInlineRichText(dirtyHtml) {
  let input = String(dirtyHtml ?? '');
  if (!window.DOMPurify) {
    return escapeHtml(input);
  }

  // Konversi tag <font color="..."> hasil execCommand browser lama menjadi <span style="color:..."> agar warna tidak terhapus
  input = input.replace(/<font\b([^>]*)>([\s\S]*?)<\/font>/gi, (_, attrs, inner) => {
    const colorMatch = attrs.match(/color\s*=\s*["']?([#a-zA-Z0-9(),.\s]+)["']?/i);
    if (colorMatch) {
      return `<span style="color:${colorMatch[1].trim()}">${inner}</span>`;
    }
    return `<span>${inner}</span>`;
  });

  const clean = window.DOMPurify.sanitize(input, {
    ALLOWED_TAGS: ['b', 'strong', 'i', 'em', 'u', 'a', 'span', 'br', 'mark'],
    ALLOWED_ATTR: ['href', 'target', 'rel', 'style'],
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
  });

  // Pastikan semua <a> memakai URL aman dan rel="noopener noreferrer" jika target _blank
  const temp = document.createElement('div');
  temp.innerHTML = clean;
  temp.querySelectorAll('a').forEach((a) => {
    const safeHref = sanitizeUrl(a.getAttribute('href') || '#');
    a.setAttribute('href', safeHref);
    if (safeHref.startsWith('http://') || safeHref.startsWith('https://')) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    }
  });
  // Saring properti style inline agar hanya color, font-size, text-align yang diizinkan
  temp.querySelectorAll('[style]').forEach((el) => {
    const allowed = [];
    if (el.style.color) allowed.push(`color: ${el.style.color}`);
    if (el.style.fontSize) allowed.push(`font-size: ${el.style.fontSize}`);
    if (el.style.textAlign) allowed.push(`text-align: ${el.style.textAlign}`);
    if (allowed.length) {
      el.setAttribute('style', allowed.join('; '));
    } else {
      el.removeAttribute('style');
    }
  });
  return temp.innerHTML;
}

/**
 * Sanitasi HTML Kustom pada widget HTML Kustom (DOMPurify ketat, tanpa script/eval).
 */
export function sanitizeCustomHtml(dirtyHtml) {
  const input = String(dirtyHtml ?? '');
  if (!window.DOMPurify) {
    return escapeHtml(input);
  }
  return window.DOMPurify.sanitize(input, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'applet', 'base', 'meta', 'link', 'form'],
    FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'formaction'],
    ALLOW_DATA_ATTR: false,
  });
}

/**
 * Mengambil teks polos tanpa tag HTML (untuk SEO, judul tab, atau atribut alt).
 */
export function stripHtmlToText(html) {
  const temp = document.createElement('div');
  temp.innerHTML = sanitizeInlineRichText(html);
  return (temp.textContent || '').trim();
}
