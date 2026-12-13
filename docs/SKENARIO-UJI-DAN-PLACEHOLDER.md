# Daftar Placeholder, Catatan Kelengkapan & Skenario Uji Akhir
**Website Company Profile PT Izbiken Matahari Abadi (izbiken)**

---

## 1. Daftar Semua Placeholder `[ISI: ...]` yang Harus Diisi
Seluruh situs ini **TIDAK mengandung klaim palsu**, angka karangan, klien fiktif, proyek fiktif, sertifikasi fiktif, maupun testimoni karangan. Data terverifikasi yang sudah terpasang hanyalah:
- **Nama**: PT Izbiken Matahari Abadi (merek: `izbiken`)
- **Berdiri**: 2022
- **Alamat**: Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361
- **Telepon / WhatsApp**: `0857-1727-4020` (`https://wa.me/6285717274020`)

Berikut seluruh placeholder yang dapat langsung diisi pemilik perusahaan melalui **Mode Admin** tanpa coding:

| Lokasi / Bagian | Placeholder yang Perlu Diisi | Cara Mengisi di Mode Admin |
| :--- | :--- | :--- |
| **Aset Logo** | File `assets/logo.png` (PNG transparan) | Letakkan di `assets/logo.png` atau klik logo di Mode Admin → Unggah (otomatis memperbarui header, footer, favicon & decal helm 3D) |
| **SEO Situs** | `[ISI: Deskripsi singkat SEO perusahaan]` | Tab **Situs** → Deskripsi SEO |
| **Hero Utama** | `[ISI: Tagline utama...]`, `[ISI: Satu hingga dua kalimat pengantar...]`, `[ISI: Pesan singkat kedua saat helm berputar]`, `[ISI: Penjelasan singkat standar kerja...]` | Klik teks langsung di Hero atau klik **Atur Hero & Helm 3D** |
| **Tentang Kami** | `[ISI: Ringkasan profil perusahaan...]`, `[ISI: Pernyataan visi resmi...]`, `[ISI: Poin-poin misi...]`, `[ISI: Foto kantor / tim / operasional]` | Klik teks langsung; klik area gambar untuk unggah & potong/zoom |
| **Bidang Usaha (4 Kartu)** | `[ISI: Judul Seksi...]`, `[ISI: Pengantar...]`, `[ISI: Bidang Usaha 1–4]` + deskripsi masing-masing | Klik teks langsung atau atur ikon lewat panel Editor |
| **Proyek (3 Kartu)** | `[ISI: Judul Seksi...]`, `[ISI: Foto Dokumentasi Proyek 1–3]`, `[ISI: Kategori]`, `[ISI: Tahun / Lokasi]`, `[ISI: Nama Proyek 1–3]`, `[ISI: Ringkasan lingkup pekerjaan]` | Klik foto/teks langsung pada tiap kartu proyek |
| **Mengapa Memilih Kami** | `[ISI: Pengantar...]`, `[ISI: Keunggulan Utama 1–3]` + penjelasan, `[ISI: Ajakan singkat informasi resmi]` | Klik teks langsung |
| **Kontak & Footer** | `[ISI: email resmi perusahaan]`, tautan media sosial (LinkedIn, Instagram, Facebook, YouTube), `[ISI: Kebijakan lengkap pengelolaan data...]` | Tab **Situs** |
| **Konfigurasi Produksi** | `SUPABASE_URL` & `SUPABASE_ANON_KEY` di `js/config.js`, serta pengaturan pengirim & penerima email | Ikuti [docs/PANDUAN-SUPABASE-EMAIL.md](PANDUAN-SUPABASE-EMAIL.md) |

---

## 2. Catatan Kelengkapan Fitur & Keterbatasan Jujur
Seluruh fitur utama Tahap 1–4 telah diimplementasikan secara penuh. Berikut beberapa catatan teknis transparan:
1. **Saklar Bahasa `ID | EN`**: Sesuai spesifikasi butir 4, saklar di pojok kanan header bersifat tampilan antarmuka saja; konten situs berbahasa Indonesia.
2. **Mode Demo (`LocalAdapter`)**: Sengaja menggunakan penyimpanan lokal (`localStorage` + `IndexedDB`), menampilkan kode OTP/verifikasi simulasi di layar, dan memproses pencocokan wajah secara lokal agar seluruh alur dapat dicoba sebelum setup Supabase. Banner merah permanen *"MODE DEMO, TIDAK AMAN, JANGAN DIPAKAI PUBLIK"* tampil sampai `SUPABASE_URL` & `SUPABASE_ANON_KEY` diisi.
3. **Bobot Model `@vladmandic/face-api@1.7.15`**: Dimuat secara *lazy* dari jsDelivr CDN hanya saat fitur pendaftaran/pemulihan wajah dibuka (memerlukan koneksi internet & HTTPS atau `localhost` agar browser mengizinkan akses kamera `getUserMedia`).
4. **Halaman Ekspor Statis ZIP**: Berisi tampilan publik bersih tanpa Mode Admin; karena bersifat statis murni tanpa server, form kontak pada paket statis menampilkan konfirmasi ajakan menghubungi WhatsApp perusahaan.

---

## 3. Skenario Uji Akhir (Checklist QA & Keamanan)

| # | Skenario Uji | Langkah Pengujian | Hasil yang Diharapkan |
| :-: | :--- | :--- | :--- |
| **1** | **OTP Benar** | Klik *Admin* → *Lupa akun* → masukkan username/email → klik *Kirim Kode OTP* → masukkan 6 digit OTP benar + password baru (≥8 karakter) → klik *Verifikasi & Reset Password*. | Password terganti; muncul hint username tersamar (mis. `ad***n`); tercatat di `audit_log`; email notifikasi keamanan terkirim; kode OTP tidak bisa dipakai ulang. |
| **2** | **OTP Salah 5 Kali** | Minta OTP → masukkan kode salah berturut-turut 5 kali. | Percobaan ke-1 s.d. ke-4 menampilkan sisa percobaan; pada percobaan ke-5 kode langsung **hangus** (`consumed_at` terisi) dan tercatat `otp_exhausted` di `audit_log`. |
| **3** | **OTP Kedaluwarsa** | Minta OTP → tunggu hingga melewati batas waktu (`otp_expiry_minutes`, rentang 5–15 menit) → coba verifikasi dengan kode tersebut. | Server menolak dengan pesan *"Kode OTP sudah kedaluwarsa. Silakan minta kode baru."* |
| **4** | **Kirim Ulang Terlalu Cepat** | Klik *Kirim Kode OTP* → langsung coba kirim ulang sebelum 60 detik (atau memanggil endpoint `send-otp` langsung dalam <60 dtk). | Tombol di UI menampilkan hitungan mundur; server menolak dengan HTTP `429` dan pesan *"Tunggu X detik sebelum mengirim ulang kode OTP."* (>5/jam per akun atau IP juga ditolak `429`). |
| **5** | **Penerima Baru Belum Terverifikasi** | Di tab *Email → Penerima*, tambah alamat baru ke kategori `contact_form` atau `otp_recovery` lalu JANGAN masukkan kode verifikasi 6 digitnya. Uji kirim form kontak / OTP. | Status penerima tetap *"Belum Verifikasi"*; server (`getActiveRecipients`) **tidak** mengirim email ke alamat tersebut sampai kode 6 digit diverifikasi. |
| **6** | **Kredensial Email Salah** | Di tab *Email → Pengirim*, masukkan API Key/App Password yang salah (atau pada Gmail SMTP isi `from_email` berbeda dari `smtp_user`) → simpan / klik *Kirim Email Tes*. | Gmail mismatch langsung ditolak saat simpan; kredensial salah menghasilkan pesan gagal singkat di UI & tercatat di `email_log` status `failed` **tanpa membocorkan kunci/password**. |
| **7** | **Penyedia Email Down / Gagal Koneksi** | Atur host SMTP tidak terjangkau (mis. `smtp.tidak-ada.invalid`) → klik *Kirim Email Tes*. | Server menangani timeout (~12 detik) dengan rapi, mengembalikan error gagal yang jelas, dan mencatat `failed` di `email_log` tanpa membuat aplikasi crash. |
| **8** | **Helm Berputar & Menghilang Mulus** | Buka halaman utama (sebagai pengunjung publik) → gulir perlahan dari 0% sampai melewati Hero (~250vh) lalu gulir balik ke atas. | Helm putih prosedural berputar 1,5 putaran (`3π`), geser ke atas-kanan, mengecil `1 → 0` dan memudar hilang total; teks utama memudar naik dulu, teks kedua muncul singkat; gulir balik mengembalikan helm mulus; saat hero di luar layar render loop berhenti. Uji juga dengan `prefers-reduced-motion: reduce` (helm statis). |
| **9** | **Pengunjung Tidak Bisa Mengubah Apa Pun** | Buka situs tanpa login admin (mode Incognito). Coba klik teks/gambar, periksa DOM, dan coba kirim `POST`/`UPDATE` ke tabel `site_content`, `mail_settings`, `otp_codes`, `face_templates` memakai `SUPABASE_ANON_KEY`. | Tidak ada atribut `contenteditable` atau kontrol admin; RLS Supabase menolak seluruh akses tulis publik dan menolak total akses baca ke `mail_settings`, `otp_codes`, `face_templates`, `profiles`, `audit_log`. |
| **10** | **Tidak Ada Klaim Palsu** | Audit seluruh teks bawaan di `js/defaultContent.js` & `index.html`. | Hanya memuat fakta terverifikasi (PT Izbiken Matahari Abadi, `izbiken`, berdiri 2022, alamat Karawang, WA `0857-1727-4020`); seluruh informasi belum tersedia ditandai jelas `[ISI: ...]`. |
| **11** | **Pemulihan Wajah, Liveness & Kunci 30 Menit** | Aktifkan pemulihan wajah di Tab *Akun* (centang persetujuan biometrik, ambil 3–5 sampel). Lalu buka *Lupa Akun → Opsi B: Scan Wajah*, selesaikan kedip + toleh acak. Uji wajah cocok & uji wajah tidak cocok 3 kali. | Wajah cocok mereset password saja (tidak otomatis login) + kirim email keamanan + masuk audit log. Wajah tidak cocok 3 kali mengunci pemulihan wajah **30 menit**. Tombol *Hapus Data Wajah* menghapus template terenkripsi secara permanen. |
| **12** | **Anti-XSS & CSP Ketat** | Di Mode Admin, tambahkan widget *HTML Kustom* berisi `<img src=x onerror="alert(1)"><script>alert(2)</script>`. Terbitkan dan lihat sebagai pengunjung. | DOMPurify membersihkan `<script>` dan atribut `onerror`; CSP ketat memblokir inline script & `eval`; tidak ada pop-up XSS yang dieksekusi. |
