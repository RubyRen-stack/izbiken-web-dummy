# Website Company Profile — PT Izbiken Matahari Abadi (`izbiken`)

Seluruh website (tampilan publik, animasi, logo, favicon, halaman error, dan **Mode Admin WYSIWYG**) sudah digabung dan dirapikan ke dalam **1 folder siap upload**: [`web/`](web/).

---

## 1. Struktur Folder (Bersih & Ringkas)

```text
web_izbiken/
├── web/                  <-- UPLOAD FOLDER INI KE HOSTING / SERVER!
│   ├── index.html        (Seluruh website + CSS + JS + Animasi + Logo + Mode Admin — 1 file)
│   ├── 404.html          (Halaman Error 403/404/500/503 mandiri + Logo tertanam)
│   └── .htaccess         (Konfigurasi otomatis error 404 & keamanan untuk cPanel/Apache)
├── supabase/             <-- Backend opsional (deploy ke Supabase, BUKAN ke hosting web)
│   ├── schema.sql
│   └── functions/
├── scripts/
│   └── dev-server.js     (Server preview lokal: npm.cmd start)
└── package.json
```

---

## 2. Cara Upload ke Server / Hosting (Sangat Mudah)

Anda **cukup upload isi folder `web/` saja** (hanya 3 file: `index.html`, `404.html`, `.htaccess`):

- **cPanel / Shared Hosting (Niagahoster, Hostinger, Rumahweb, dll.)**:
  1. Buka **File Manager** → masuk ke folder `public_html/`.
  2. Upload 3 file dari folder `web/` (`index.html`, `404.html`, `.htaccess`) langsung ke `public_html/`.
  3. Selesai — buka domain Anda.
- **Netlify Drop / Cloudflare Pages / Vercel**:
  - Drag & drop langsung folder **`web/`** (atau set *Publish/Output Directory* ke `web`).
- **GitHub Pages**:
  - Upload isi folder `web/` ke branch utama / `docs`, lalu aktifkan GitHub Pages.

---

## 3. Preview Lokal & Akses Mode Admin

- Jalankan preview lokal:
  ```powershell
  npm.cmd start
  ```
  Lalu buka **http://localhost:3000** (atau klik ganda langsung file `web/index.html`).
- Masuk **Mode Admin**: klik tautan kecil **Admin** di footer atau tekan **`Ctrl + Shift + A`**.
- Login awal sementara (selama tabel Supabase belum dijalankan / kredensial belum diubah):
  - **Username**: `admin`
  - **Password**: `IzbikenDemo2022!`
  - Klik **Isi Otomatis** di jendela login; petunjuk ini otomatis hilang setelah Anda mengganti username/password di **Mode Admin → Tab Akun**.

---

## 4. Menghubungkan Backend Supabase (Opsional untuk Produksi Penuh)

Konfigurasi publik Supabase (`SUPABASE_URL` & `SUPABASE_ANON_KEY`) sudah tertanam di `web/index.html`. Untuk mengaktifkan database cloud, OTP email server-side, dan pemulihan wajah:
1. Buka **Supabase Dashboard → SQL Editor**, jalankan isi [`supabase/schema.sql`](supabase/schema.sql).
2. Buat akun admin pertama di **Authentication → Users**, lalu masukkan barisnya ke tabel `public.profiles` dengan `role = 'admin'`.
3. Deploy 9 Edge Functions di folder `supabase/functions/` via Supabase CLI (`supabase functions deploy`) dan atur secret `MAIL_ENCRYPTION_KEY` + `OTP_HMAC_SECRET`.
4. Setelah tabel `site_content` tersedia, website otomatis beralih dari Mode Demo Lokal ke Mode Supabase Produksi.
