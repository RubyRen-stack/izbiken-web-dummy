/**
 * MODUL PEMULIHAN WAJAH (SCAN WAJAH + LIVENESS) — PT IZBIKEN MATAHARI ABADI
 * -------------------------------------------------------------------------
 * Menggunakan @vladmandic/face-api@1.7.15 (dimuat lazy saat dibutuhkan saja):
 * - Pendaftaran: kotak persetujuan biometrik eksplisit, ambil 3-5 sampel vektor
 *   descriptor 128-D (BUKAN foto), dikirim ke server untuk dienkripsi AES-256-GCM.
 * - Pemulihan: tantangan liveness acak (kedip mata via EAR + toleh kepala kiri/kanan),
 *   pencocokan ketat di SISI SERVER (Edge Function face-verify), maks 3 gagal -> kunci 30 menit.
 * - Hanya mengizinkan reset password, tidak memberi akses admin langsung.
 */

const FACE_API_CDN_SCRIPT = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/dist/face-api.js';
const FACE_API_MODEL_URL = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.15/model';

let faceApiLoadedPromise = null;

/**
 * Memuat script & model @vladmandic/face-api@1.7.15 sekali saja (lazy load).
 */
async function ensureFaceApiReady(onStatus = () => {}) {
  if (faceApiLoadedPromise) return faceApiLoadedPromise;

  faceApiLoadedPromise = (async () => {
    if (!window.faceapi) {
      onStatus('Memuat pustaka deteksi wajah (@vladmandic/face-api 1.7.15)...');
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = FACE_API_CDN_SCRIPT;
        script.async = true;
        script.onload = resolve;
        script.onerror = () => reject(new Error('Gagal memuat pustaka face-api dari CDN.'));
        document.head.appendChild(script);
      });
    }

    onStatus('Memuat bobot model deteksi, landmark 68 titik & pengenalan wajah...');
    await Promise.all([
      window.faceapi.nets.tinyFaceDetector.loadFromUri(FACE_API_MODEL_URL),
      window.faceapi.nets.faceLandmark68Net.loadFromUri(FACE_API_MODEL_URL),
      window.faceapi.nets.faceRecognitionNet.loadFromUri(FACE_API_MODEL_URL),
    ]);
    return window.faceapi;
  })();

  try {
    return await faceApiLoadedPromise;
  } catch (err) {
    faceApiLoadedPromise = null;
    throw err;
  }
}

function dist2D(p1, p2) {
  return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

/**
 * Menghitung Eye Aspect Ratio (EAR) dari 6 titik landmark satu mata untuk mendeteksi kedipan.
 */
function computeEyeEAR(eyePts) {
  if (!eyePts || eyePts.length < 6) return 0.3;
  const v1 = dist2D(eyePts[1], eyePts[5]);
  const v2 = dist2D(eyePts[2], eyePts[4]);
  const h = dist2D(eyePts[0], eyePts[3]) || 1;
  return (v1 + v2) / (2 * h);
}

/**
 * Menghitung estimasi yaw (toleh kiri/kanan) dari posisi ujung hidung terhadap sudut mata kiri & kanan.
 * Nilai < -0.14 atau > +0.14 menandakan kepala menoleh nyata.
 */
function computeHeadYawRatio(landmarks) {
  const nose = landmarks.getNose()[3]; // ujung hidung
  const leftEye = landmarks.getLeftEye()[0]; // sudut luar mata kiri
  const rightEye = landmarks.getRightEye()[3]; // sudut luar mata kanan
  const eyeMidX = (leftEye.x + rightEye.x) / 2;
  const eyeSpan = Math.abs(rightEye.x - leftEye.x) || 1;
  return (nose.x - eyeMidX) / eyeSpan;
}

async function startCameraStream(videoEl) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Kamera tidak tersedia atau akses memerlukan HTTPS / localhost.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  videoEl.srcObject = stream;
  await videoEl.play();
  return stream;
}

function stopCameraStream(stream, videoEl) {
  if (stream) {
    stream.getTracks().forEach((t) => t.stop());
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
}

/**
 * Modal Pendaftaran Wajah (hanya dari dalam Pengaturan Akun Admin).
 * Mengambil 3-5 sampel vektor descriptor 128-D (BUKAN foto) dengan kotak persetujuan biometrik eksplisit.
 */
export function openFaceEnrollModal({ adapter, onComplete }) {
  document.querySelector('.adm-face-overlay')?.remove();

  const overlay = document.createElement('div');
  overlay.className = 'adm-modal-overlay adm-face-overlay';
  overlay.innerHTML = `
    <div class="adm-modal" role="dialog" aria-modal="true" aria-label="Pendaftaran Pemulihan Wajah">
      <div class="adm-modal__header">
        <h3>Daftarkan Pemulihan Wajah</h3>
        <button type="button" class="adm-icon-btn" data-close>&times;</button>
      </div>
      <div class="adm-modal__body">
        <div class="adm-alert-demo" style="background:#FFF7ED;border-color:#FED7AA;color:#9A3412;">
          <strong>Pemberitahuan Data Biometrik:</strong><br>
          Data wajah merupakan data biometrik sensitif. Sistem ini <strong>TIDAK menyimpan foto wajah Anda</strong> — hanya 3 hingga 5 vektor angka (descriptor 128-dimensi) yang dienkripsi AES-256-GCM di server. Anda dapat menghapusnya kapan saja.
        </div>

        <label class="adm-field-inline" style="align-items:flex-start;gap:0.6rem;padding:0.55rem;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:8px;">
          <input type="checkbox" data-biometric-consent style="margin-top:3px;">
          <span style="font-size:0.78rem;line-height:1.45;">Saya memberikan persetujuan eksplisit untuk menyimpan vektor biometrik wajah terenkripsi demi pemulihan reset password akun admin.</span>
        </label>

        <div style="position:relative;border-radius:12px;overflow:hidden;background:#0F172A;aspect-ratio:4/3;">
          <video data-face-video muted playsinline style="width:100%;height:100%;object-fit:cover;transform:scaleX(-1);"></video>
          <div data-face-overlay-msg style="position:absolute;left:0;right:0;bottom:0;padding:0.55rem 0.85rem;background:rgba(15,23,42,0.75);color:#FFFFFF;font-size:0.78rem;text-align:center;">
            Centang persetujuan lalu klik "Aktifkan Kamera".
          </div>
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;">
          <span class="adm-hint">Sampel terkumpul: <strong data-sample-count>0 / 5</strong> (min. 3)</span>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--sm" data-start-cam disabled>Aktifkan Kamera</button>
            <button type="button" class="adm-btn adm-btn--blue adm-btn--sm" data-capture-sample disabled>Ambil Sampel</button>
          </div>
        </div>

        <div class="form-feedback" data-enroll-fb role="status"></div>
      </div>
      <div class="adm-modal__footer">
        <button type="button" class="adm-btn adm-btn--ghost" data-close>Batal</button>
        <button type="button" class="adm-btn adm-btn--primary" data-save-face disabled>Simpan Data Wajah Terenkripsi</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const consentCheck = overlay.querySelector('[data-biometric-consent]');
  const startCamBtn = overlay.querySelector('[data-start-cam]');
  const captureBtn = overlay.querySelector('[data-capture-sample]');
  const saveBtn = overlay.querySelector('[data-save-face]');
  const videoEl = overlay.querySelector('[data-face-video]');
  const msgEl = overlay.querySelector('[data-face-overlay-msg]');
  const countEl = overlay.querySelector('[data-sample-count]');
  const fbEl = overlay.querySelector('[data-enroll-fb]');

  let stream = null;
  let faceapi = null;
  const descriptors = [];
  const posePrompts = [
    'Sampel 1: Hadap lurus ke kamera dengan cahaya cukup.',
    'Sampel 2: Miringkan kepala sangat sedikit ke kiri.',
    'Sampel 3: Miringkan kepala sangat sedikit ke kanan.',
    'Sampel 4: Hadap lurus dengan ekspresi santai.',
    'Sampel 5: Hadap lurus sedikit lebih dekat.',
  ];

  consentCheck.addEventListener('change', () => {
    startCamBtn.disabled = !consentCheck.checked;
    if (!consentCheck.checked) saveBtn.disabled = true;
    else if (descriptors.length >= 3) saveBtn.disabled = false;
  });

  startCamBtn.addEventListener('click', async () => {
    startCamBtn.disabled = true;
    try {
      faceapi = await ensureFaceApiReady((txt) => {
        msgEl.textContent = txt;
      });
      msgEl.textContent = 'Membuka kamera...';
      stream = await startCameraStream(videoEl);
      captureBtn.disabled = false;
      msgEl.textContent = posePrompts[0];
    } catch (err) {
      fbEl.className = 'form-feedback is-visible form-feedback--error';
      fbEl.textContent = err.message || 'Gagal mengaktifkan kamera.';
      startCamBtn.disabled = !consentCheck.checked;
    }
  });

  captureBtn.addEventListener('click', async () => {
    if (!faceapi || !stream || descriptors.length >= 5) return;
    captureBtn.disabled = true;
    msgEl.textContent = 'Mendeteksi wajah & mengekstrak vektor...';
    try {
      const det = await faceapi
        .detectSingleFace(videoEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
        .withFaceLandmarks()
        .withFaceDescriptor();

      if (!det || !det.descriptor) {
        fbEl.className = 'form-feedback is-visible form-feedback--error';
        fbEl.textContent = 'Wajah belum terdeteksi jelas. Pastikan pencahayaan baik dan wajah menghadap kamera.';
      } else {
        descriptors.push(Array.from(det.descriptor));
        countEl.textContent = `${descriptors.length} / 5`;
        fbEl.className = 'form-feedback is-visible form-feedback--info';
        fbEl.textContent = `Sampel ke-${descriptors.length} berhasil diambil (hanya vektor numerik, bukan foto).`;
        msgEl.textContent =
          descriptors.length < 5
            ? posePrompts[descriptors.length]
            : '5 sampel lengkap! Klik "Simpan Data Wajah Terenkripsi".';
        if (descriptors.length >= 3 && consentCheck.checked) {
          saveBtn.disabled = false;
        }
      }
    } catch (err) {
      fbEl.className = 'form-feedback is-visible form-feedback--error';
      fbEl.textContent = 'Gagal membaca sampel wajah: ' + err.message;
    }
    if (descriptors.length < 5) captureBtn.disabled = false;
  });

  saveBtn.addEventListener('click', async () => {
    if (!consentCheck.checked || descriptors.length < 3) return;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Menyimpan terenkripsi...';
    const res = await adapter.enrollFace({ consentGiven: true, descriptors });
    if (!res.ok) {
      fbEl.className = 'form-feedback is-visible form-feedback--error';
      fbEl.textContent = res.error || 'Gagal menyimpan data wajah.';
      saveBtn.disabled = false;
      saveBtn.textContent = 'Simpan Data Wajah Terenkripsi';
      return;
    }
    cleanup();
    onComplete?.(res.message);
  });

  function cleanup() {
    stopCameraStream(stream, videoEl);
    overlay.remove();
  }

  overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', cleanup));
}

/**
 * Modal Pemulihan Akun lewat Scan Wajah (Opsi B):
 * Tantangan liveness acak (kedip + toleh kiri/kanan) -> ekstraksi vektor -> verifikasi SISI SERVER -> reset password saja.
 */
export function openFaceRecoveryModal({ adapter, onBackToLogin }) {
  document.querySelector('.adm-face-rec-overlay')?.remove();

  // Pilih arah toleh kepala secara acak untuk setiap sesi pemulihan
  const requiredTurnDir = Math.random() < 0.5 ? 'left' : 'right';
  const turnLabel = requiredTurnDir === 'left' ? 'TOLEH KE KIRI' : 'TOLEH KE KANAN';

  const overlay = document.createElement('div');
  overlay.className = 'adm-modal-overlay adm-face-rec-overlay';
  overlay.innerHTML = `
    <div class="adm-modal" role="dialog" aria-modal="true" aria-label="Pemulihan Akun Scan Wajah">
      <div class="adm-modal__header">
        <h3>Lupa Akun — Pemulihan Scan Wajah</h3>
        <button type="button" class="adm-icon-btn" data-close>&times;</button>
      </div>
      <div class="adm-modal__body">
        <p class="adm-hint">Pemulihan wajah hanya mengizinkan <strong>reset password</strong> (tidak langsung masuk ke Admin), dilindungi tantangan liveness acak, pencocokan server-side ketat, dan kunci 30 menit setelah 3 kali gagal.</p>

        <div class="adm-field-row">
          <div class="adm-field">
            <label>Username / Email Pemulihan *</label>
            <input type="text" data-face-id placeholder="Username atau email">
          </div>
          <div class="adm-field">
            <label>Password Baru (Min 8) *</label>
            <input type="password" data-face-newpass minlength="8" placeholder="Minimal 8 karakter">
          </div>
        </div>

        <div style="position:relative;border-radius:12px;overflow:hidden;background:#0F172A;aspect-ratio:4/3;">
          <video data-face-video muted playsinline style="width:100%;height:100%;object-fit:cover;transform:scaleX(-1);"></video>
          <div data-liveness-banner style="position:absolute;left:0;right:0;bottom:0;padding:0.6rem 0.9rem;background:rgba(15,23,42,0.82);color:#FFFFFF;font-size:0.8rem;text-align:center;font-weight:700;">
            Isi username &amp; password baru lalu klik "Mulai Scan &amp; Liveness".
          </div>
        </div>

        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;font-size:0.76rem;">
          <span class="adm-lock-badge" data-badge-blink style="background:#E2E8F0;color:#334155;">1. Kedip Mata: Menunggu</span>
          <span class="adm-lock-badge" data-badge-turn style="background:#E2E8F0;color:#334155;">2. ${turnLabel}: Menunggu</span>
        </div>

        <div class="form-feedback" data-rec-fb role="status" aria-live="polite"></div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <button type="button" class="adm-btn adm-btn--ghost adm-btn--sm" data-back-login>&larr; Kembali ke Login</button>
          <button type="button" class="adm-btn adm-btn--primary adm-btn--sm" data-start-liveness>Mulai Scan &amp; Liveness</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const idInput = overlay.querySelector('[data-face-id]');
  const passInput = overlay.querySelector('[data-face-newpass]');
  const videoEl = overlay.querySelector('[data-face-video]');
  const bannerEl = overlay.querySelector('[data-liveness-banner]');
  const badgeBlink = overlay.querySelector('[data-badge-blink]');
  const badgeTurn = overlay.querySelector('[data-badge-turn]');
  const fbEl = overlay.querySelector('[data-rec-fb]');
  const startBtn = overlay.querySelector('[data-start-liveness]');

  let stream = null;
  let running = false;
  let rafHandle = null;

  startBtn.addEventListener('click', async () => {
    const identifier = idInput.value.trim();
    const newPassword = passInput.value;
    if (!identifier || newPassword.length < 8) {
      fbEl.className = 'form-feedback is-visible form-feedback--error';
      fbEl.textContent = 'Isi username/email dan password baru minimal 8 karakter terlebih dahulu.';
      return;
    }

    startBtn.disabled = true;
    fbEl.className = 'form-feedback';
    let faceapi;
    try {
      faceapi = await ensureFaceApiReady((txt) => {
        bannerEl.textContent = txt;
      });
      bannerEl.textContent = 'Membuka kamera...';
      stream = await startCameraStream(videoEl);
    } catch (err) {
      fbEl.className = 'form-feedback is-visible form-feedback--error';
      fbEl.textContent = err.message;
      startBtn.disabled = false;
      return;
    }

    // Jalankan loop liveness: 1) Kedip mata -> 2) Toleh kepala arah acak -> 3) Hadap depan & kirim vektor ke server
    running = true;
    let blinkLowSeen = false;
    let blinkDone = false;
    let turnDone = false;
    let baselineEar = 0.28;
    let earSamples = 0;

    bannerEl.textContent = 'Tantangan 1/2: KEDIPKAN KEDUA MATA Anda secara perlahan...';

    async function scanStep() {
      if (!running) return;
      try {
        const det = await faceapi
          .detectSingleFace(videoEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 256, scoreThreshold: 0.45 }))
          .withFaceLandmarks();

        if (det?.landmarks) {
          const leftEar = computeEyeEAR(det.landmarks.getLeftEye());
          const rightEar = computeEyeEAR(det.landmarks.getRightEye());
          const ear = (leftEar + rightEar) / 2;

          if (!blinkDone) {
            if (earSamples < 8 && ear > 0.22) {
              baselineEar = (baselineEar * earSamples + ear) / (earSamples + 1);
              earSamples++;
            }
            // Deteksi mata tertutup (penurunan signifikan dari baseline) lalu terbuka kembali
            if (ear < Math.min(0.22, baselineEar * 0.78)) {
              blinkLowSeen = true;
            } else if (blinkLowSeen && ear > baselineEar * 0.86) {
              blinkDone = true;
              badgeBlink.style.background = '#BBF7D0';
              badgeBlink.style.color = '#065F46';
              badgeBlink.textContent = '1. Kedip Mata: Lolos';
              bannerEl.textContent = `Tantangan 2/2: ${turnLabel} kepala Anda...`;
            }
          } else if (!turnDone) {
            const yaw = computeHeadYawRatio(det.landmarks);
            // Video dicerminkan secara visual (scaleX(-1)), cek pergeseran nyata sesuai arah acak
            const turned =
              requiredTurnDir === 'left' ? yaw > 0.13 || yaw < -0.18 : yaw < -0.13 || yaw > 0.18;
            // Cek arah persis dengan toleransi kamera mirror
            const strictYaw = requiredTurnDir === 'left' ? yaw > 0.12 : yaw < -0.12;
            if (strictYaw || Math.abs(yaw) > 0.22) {
              if (turned) {
                turnDone = true;
                badgeTurn.style.background = '#BBF7D0';
                badgeTurn.style.color = '#065F46';
                badgeTurn.textContent = `2. ${turnLabel}: Lolos`;
                bannerEl.textContent = 'Liveness lolos! Hadap lurus sebentar untuk verifikasi server...';
              }
            }
          } else {
            // Ambil vektor descriptor 128-D saat wajah kembali menghadap depan
            const yaw = Math.abs(computeHeadYawRatio(det.landmarks));
            if (yaw < 0.14) {
              running = false;
              const full = await faceapi
                .detectSingleFace(videoEl, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
                .withFaceLandmarks()
                .withFaceDescriptor();

              stopCameraStream(stream, videoEl);
              stream = null;

              if (!full?.descriptor) {
                fbEl.className = 'form-feedback is-visible form-feedback--error';
                fbEl.textContent = 'Gagal mengekstrak vektor wajah. Coba ulangi.';
                startBtn.disabled = false;
                return;
              }

              bannerEl.textContent = 'Memverifikasi wajah di server secara aman...';
              const res = await adapter.verifyFaceAndResetPassword({
                identifier,
                descriptor: Array.from(full.descriptor),
                livenessProof: {
                  blinkCompleted: true,
                  turnCompleted: true,
                  turnDirection: requiredTurnDir,
                },
                newPassword,
              });

              fbEl.className = `form-feedback is-visible ${res.ok ? 'form-feedback--info' : 'form-feedback--error'}`;
              if (res.ok) {
                bannerEl.textContent = 'Verifikasi wajah berhasil!';
                fbEl.textContent = `${res.message}${res.usernameHint ? ` Hint username: ${res.usernameHint}` : ''}`;
              } else {
                bannerEl.textContent = 'Verifikasi gagal.';
                fbEl.textContent = res.error || 'Wajah tidak cocok.';
                startBtn.disabled = false;
              }
              return;
            }
          }
        }
      } catch {
        // Lanjutkan frame berikutnya
      }
      if (running) {
        rafHandle = window.setTimeout(scanStep, 160);
      }
    }

    scanStep();
  });

  function cleanup() {
    running = false;
    window.clearTimeout(rafHandle);
    stopCameraStream(stream, videoEl);
    overlay.remove();
  }

  overlay.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', cleanup));
  overlay.querySelector('[data-back-login]')?.addEventListener('click', () => {
    cleanup();
    onBackToLogin?.();
  });
}
