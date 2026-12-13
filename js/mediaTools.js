/**
 * MODUL PENGOLAH MEDIA BROWSER — PT IZBIKEN MATAHARI ABADI
 * ---------------------------------------------------------
 * - Validasi tipe & ukuran file (hanya gambar atau .glb).
 * - Kompresi gambar otomatis di browser: maks dimensi 1600px, format WebP.
 * - Dialog Crop & Zoom interaktif berbasis Canvas (potong rasio, geser, zoom).
 */

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB sebelum kompresi
const MAX_GLB_FILE_BYTES = 20 * 1024 * 1024; // 20 MB
const MAX_OUTPUT_DIMENSION = 1600;

/**
 * Validasi file gambar sebelum diproses.
 */
export function validateImageFile(file) {
  if (!file) return { ok: false, error: 'Tidak ada file yang dipilih.' };
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return { ok: false, error: 'Format gambar tidak didukung. Gunakan PNG, JPG, WebP, atau GIF.' };
  }
  if (file.size > MAX_IMAGE_FILE_BYTES) {
    return { ok: false, error: 'Ukuran file terlalu besar (maksimal 12 MB).' };
  }
  return { ok: true };
}

/**
 * Validasi file model 3D GLB.
 */
export function validateGlbFile(file) {
  if (!file) return { ok: false, error: 'Tidak ada file GLB yang dipilih.' };
  const isGlbExt = /\.glb$/i.test(file.name || '');
  if (!isGlbExt && file.type !== 'model/gltf-binary') {
    return { ok: false, error: 'Hanya file model 3D berformat .glb yang diizinkan.' };
  }
  if (file.size > MAX_GLB_FILE_BYTES) {
    return { ok: false, error: 'Ukuran file GLB melebihi batas 20 MB.' };
  }
  return { ok: true };
}

/**
 * Memuat File/Blob atau URL menjadi HTMLImageElement.
 */
export function loadImageElement(srcOrFile) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let revokeUrl = '';

    img.onload = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      resolve(img);
    };
    img.onerror = () => {
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
      reject(new Error('Gagal membaca gambar. Pastikan URL/file valid dan mendukung CORS.'));
    };

    if (srcOrFile instanceof Blob) {
      revokeUrl = URL.createObjectURL(srcOrFile);
      img.src = revokeUrl;
    } else {
      img.src = String(srcOrFile);
    }
  });
}

/**
 * Mengompresi gambar di browser menjadi WebP dengan sisi terpanjang maksimal 1600px.
 */
export async function compressImageToWebP(fileOrImg, { maxDim = MAX_OUTPUT_DIMENSION, quality = 0.86, preserveAlpha = true } = {}) {
  const img = fileOrImg instanceof HTMLImageElement ? fileOrImg : await loadImageElement(fileOrImg);
  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH, 1));
  const outW = Math.max(1, Math.round(srcW * scale));
  const outH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!preserveAlpha) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.drawImage(img, 0, 0, outW, outH);

  const blob = await new Promise((resolve) => {
    canvas.toBlob(
      (b) => resolve(b),
      'image/webp',
      quality
    );
  });

  if (!blob) {
    throw new Error('Browser gagal mengonversi gambar ke WebP.');
  }

  return {
    blob,
    width: outW,
    height: outH,
    mimeType: blob.type || 'image/webp',
  };
}

/**
 * Membuka modal Crop & Zoom interaktif berbasis Canvas.
 * Mengembalikan { blob, width, height, mimeType } jika disimpan, atau null jika dibatalkan.
 */
export function openImageCropperModal(imageSrcOrFile, { aspectRatio = 4 / 3, title = 'Potong & Zoom Gambar' } = {}) {
  return new Promise(async (resolve) => {
    let img;
    try {
      img = await loadImageElement(imageSrcOrFile);
    } catch (err) {
      alert(err.message);
      resolve(null);
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'adm-modal-overlay';
    overlay.innerHTML = `
      <div class="adm-modal adm-modal--lg" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="adm-modal__header">
          <h3>${title}</h3>
          <button type="button" class="adm-icon-btn" data-close aria-label="Tutup">&times;</button>
        </div>
        <div class="adm-modal__body">
          <div class="adm-cropper-stage">
            <canvas class="adm-cropper-canvas" width="640" height="420"></canvas>
            <p class="adm-hint">Geser gambar di area pratinjau untuk mengatur posisi potong, lalu atur zoom dan rasio di bawah.</p>
          </div>
          <div class="adm-cropper-controls">
            <label class="adm-field-inline">
              <span>Zoom</span>
              <input type="range" min="1" max="3" step="0.02" value="1" data-zoom>
              <span data-zoom-val>100%</span>
            </label>
            <label class="adm-field-inline">
              <span>Rasio</span>
              <select data-aspect>
                <option value="free">Bebas (Asli)</option>
                <option value="1.3333">4 : 3 (Standar)</option>
                <option value="1.7778">16 : 9 (Lebar)</option>
                <option value="1">1 : 1 (Persegi)</option>
                <option value="2">2 : 1 (Logo / Banner)</option>
              </select>
            </label>
          </div>
        </div>
        <div class="adm-modal__footer">
          <button type="button" class="adm-btn adm-btn--ghost" data-close>Batal</button>
          <button type="button" class="adm-btn adm-btn--primary" data-apply>Simpan &amp; Kompres WebP</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);

    const canvas = overlay.querySelector('.adm-cropper-canvas');
    const ctx = canvas.getContext('2d');
    const zoomInput = overlay.querySelector('[data-zoom]');
    const zoomVal = overlay.querySelector('[data-zoom-val]');
    const aspectSelect = overlay.querySelector('[data-aspect]');

    // Pilih rasio awal yang paling mendekati
    if (Math.abs(aspectRatio - 1) < 0.05) aspectSelect.value = '1';
    else if (Math.abs(aspectRatio - 16 / 9) < 0.1) aspectSelect.value = '1.7778';
    else if (Math.abs(aspectRatio - 2) < 0.1) aspectSelect.value = '2';
    else if (Math.abs(aspectRatio - 4 / 3) < 0.1) aspectSelect.value = '1.3333';
    else aspectSelect.value = 'free';

    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    function getTargetAspect() {
      if (aspectSelect.value === 'free') {
        return (img.naturalWidth || 1) / (img.naturalHeight || 1);
      }
      return parseFloat(aspectSelect.value) || 4 / 3;
    }

    function getCropBox() {
      const ratio = getTargetAspect();
      const maxW = canvas.width - 40;
      const maxH = canvas.height - 40;
      let boxW = maxW;
      let boxH = boxW / ratio;
      if (boxH > maxH) {
        boxH = maxH;
        boxW = boxH * ratio;
      }
      return {
        x: (canvas.width - boxW) / 2,
        y: (canvas.height - boxH) / 2,
        w: boxW,
        h: boxH,
      };
    }

    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Latar papan catur halus untuk transparansi PNG
      ctx.fillStyle = '#E8EEF6';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const box = getCropBox();
      const baseScale = Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight);
      const drawW = img.naturalWidth * baseScale * zoom;
      const drawH = img.naturalHeight * baseScale * zoom;

      const maxPanX = Math.max(0, (drawW - box.w) / 2);
      const maxPanY = Math.max(0, (drawH - box.h) / 2);
      panX = Math.min(maxPanX, Math.max(-maxPanX, panX));
      panY = Math.min(maxPanY, Math.max(-maxPanY, panY));

      const drawX = box.x + (box.w - drawW) / 2 + panX;
      const drawY = box.y + (box.h - drawH) / 2 + panY;

      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.w, box.h);
      ctx.clip();
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      ctx.restore();

      // Bingkai garis potong
      ctx.strokeStyle = '#F26B1D';
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    }

    canvas.addEventListener('pointerdown', (e) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      panX += e.clientX - lastX;
      panY += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      draw();
    });
    canvas.addEventListener('pointerup', () => {
      dragging = false;
    });

    zoomInput.addEventListener('input', () => {
      zoom = parseFloat(zoomInput.value) || 1;
      zoomVal.textContent = `${Math.round(zoom * 100)}%`;
      draw();
    });

    aspectSelect.addEventListener('change', () => {
      panX = 0;
      panY = 0;
      draw();
    });

    draw();

    function cleanup(result) {
      overlay.remove();
      resolve(result);
    }

    overlay.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => cleanup(null));
    });

    overlay.querySelector('[data-apply]').addEventListener('click', async () => {
      const box = getCropBox();
      const baseScale = Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight);
      const drawW = img.naturalWidth * baseScale * zoom;
      const drawH = img.naturalHeight * baseScale * zoom;
      const drawX = box.x + (box.w - drawW) / 2 + panX;
      const drawY = box.y + (box.h - drawH) / 2 + panY;

      // Hitung koordinat sumber di gambar asli
      const sx = ((box.x - drawX) / drawW) * img.naturalWidth;
      const sy = ((box.y - drawY) / drawH) * img.naturalHeight;
      const sw = (box.w / drawW) * img.naturalWidth;
      const sh = (box.h / drawH) * img.naturalHeight;

      const outScale = Math.min(1, MAX_OUTPUT_DIMENSION / Math.max(sw, sh, 1));
      const outW = Math.max(1, Math.round(sw * outScale));
      const outH = Math.max(1, Math.round(sh * outScale));

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const outCtx = outCanvas.getContext('2d');
      outCtx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

      const blob = await new Promise((r) => outCanvas.toBlob((b) => r(b), 'image/webp', 0.86));
      cleanup(blob ? { blob, width: outW, height: outH, mimeType: 'image/webp' } : null);
    });
  });
}

/**
 * Format ukuran byte menjadi teks mudah dibaca (KB / MB).
 */
export function formatBytes(bytes) {
  const b = Number(bytes) || 0;
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}
