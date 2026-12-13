# Panduan Setup Supabase & Pengaturan Email (3 Jalur)
**Website Company Profile PT Izbiken Matahari Abadi (izbiken)**

---

## Bagian 1 — Menyiapkan Backend Supabase (Paket Gratis)

### Langkah 1: Buat Proyek Baru di Supabase
1. Daftar atau masuk ke [https://supabase.com](https://supabase.com).
2. Klik **New Project**, pilih nama proyek (mis. `izbiken-web`), atur password database yang kuat, dan pilih region terdekat (**Singapore / ap-southeast-1**).
3. Tunggu sekitar 1–2 menit hingga proyek siap.

### Langkah 2: Jalankan Skrip SQL (Tabel, RLS, dan Bucket Storage)
1. Buka menu **SQL Editor** di dashboard Supabase.
2. Klik **New query**, salin seluruh isi file `supabase/schema.sql`, lalu klik **Run**.
3. Pastikan muncul status **Success**. Skrip ini otomatis membuat:
   - 11 tabel (`profiles`, `site_content`, `media`, `audit_log`, `face_templates`, `mail_settings`, `mail_recipients`, `otp_codes`, `email_templates`, `email_log`, `contact_messages`)
   - Kebijakan **Row Level Security (RLS)** ketat
   - Bucket Storage publik baca / tulis khusus admin bernama **`site-media`**
   - Templat email bawaan berbahasa Indonesia.

### Langkah 3: Atur Autentikasi & Buat Akun Admin Pertama
1. Buka menu **Authentication → Providers → Email**, pastikan **Email** aktif dan **Confirm email** disesuaikan (boleh dimatikan saat membuat user manual dari dashboard).
2. Nonaktifkan pendaftaran publik jika tidak diperlukan: **Authentication → Settings → Allow new users to sign up** → **Matikan (OFF)**.
3. Buka **Authentication → Users → Add user → Create new user**:
   - Masukkan email admin (mis. `admin@domainanda.co.id`) dan password kuat (minimal 12 karakter).
   - Centang **Auto Confirm User**, lalu klik **Create user**.
4. Salin **User UID** (UUID) yang baru dibuat.
5. Kembali ke **SQL Editor** dan jalankan perintah berikut untuk mendaftarkan username admin pada tabel `profiles` (ganti `UUID-USER-ANDA`, `admin_izbiken`, dan email sesuai data Anda):
   ```sql
   INSERT INTO public.profiles (user_id, username, email, role)
   VALUES (
     'UUID-USER-ANDA',
     'admin_izbiken',
     'admin@domainanda.co.id',
     'admin'
   );
   ```
6. (Opsional namun sangat disarankan) Tambahkan penerima OTP pemulihan pertama yang sudah terverifikasi agar fitur Lupa Akun langsung siap:
   ```sql
   INSERT INTO public.mail_recipients (purpose, email, verified, active_after)
   VALUES ('otp_recovery', 'email-pemulihan-anda@domain.com', TRUE, NOW());
   ```

### Langkah 4: Pasang Supabase CLI, Atur Secret Enkripsi & Deploy Edge Functions
1. Pasang Supabase CLI (`npm i -g supabase` atau lewat winget/scoop).
2. Login dan hubungkan ke proyek Anda (ganti `<PROJECT_REF>` dari URL dashboard `https://supabase.com/dashboard/project/<PROJECT_REF>`):
   ```bash
   supabase login
   supabase link --project-ref <PROJECT_REF>
   ```
3. Buat kunci rahasia enkripsi acak minimal 32 karakter (`APP_MASTER_SECRET`) untuk mengenkripsi kredensial email, hash OTP HMAC, dan template wajah. Contoh di PowerShell:
   ```powershell
   $secret = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 48 | ForEach-Object {[char]$_})
   supabase secrets set APP_MASTER_SECRET="$secret"
   ```
   *(Opsional, disarankan saat live)* Batasi CORS ke domain web Anda:
   ```bash
   supabase secrets set ALLOWED_ORIGIN="https://domainanda.co.id"
   ```
   > **Catatan:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` sudah disediakan otomatis oleh Supabase di environment Edge Functions.
4. Deploy semua 9 Edge Functions (Tahap 3 & Tahap 4 — dengan `--no-verify-jwt` pada CLI karena endpoint publik dan autentikasi admin diverifikasi secara eksplisit di dalam kode fungsi):
   ```bash
   supabase functions deploy lookup-username --no-verify-jwt
   supabase functions deploy send-otp --no-verify-jwt
   supabase functions deploy verify-otp --no-verify-jwt
   supabase functions deploy send-contact-notification --no-verify-jwt
   supabase functions deploy save-mail-settings --no-verify-jwt
   supabase functions deploy send-test-email --no-verify-jwt
   supabase functions deploy verify-recipient --no-verify-jwt
   supabase functions deploy face-enroll --no-verify-jwt
   supabase functions deploy face-verify --no-verify-jwt
   ```

### Langkah 5: Isi `js/config.js` (HANYA Kunci Publik!)
1. Buka **Project Settings → API** di Supabase.
2. Salin **Project URL** dan **anon / public key** (JANGAN PERNAH menyalin `service_role` key ke frontend!).
3. Buka `js/config.js` dan isi:
   ```js
   SUPABASE_URL: 'https://<PROJECT_REF>.supabase.co',
   SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
   ```
4. Muat ulang website. Banner merah *"MODE DEMO"* otomatis menghilang dan website kini beroperasi pada backend Supabase aman!

---

## Bagian 2 — Panduan Setup Email di Mode Admin (Menu `Email → Pengirim`)

Masuk ke Mode Admin (`Ctrl + Shift + A` atau klik **Admin** di footer), buka tab **Email → Pengirim**, lalu pilih salah satu dari 3 jalur berikut:

### Jalur A — Gmail SMTP dengan App Password (Paling Cepat untuk Mulai)
1. Masuk ke akun Google Anda: [https://myaccount.google.com/security](https://myaccount.google.com/security).
2. Aktifkan **Verifikasi 2 Langkah (2-Step Verification)** jika belum aktif.
3. Cari menu **Sandi Aplikasi (App Passwords)** di halaman keamanan Google (atau buka `https://myaccount.google.com/apppasswords`).
4. Buat sandi aplikasi baru dengan nama `Website Izbiken` → salin **16 karakter App Password** yang muncul (hilangkan spasi).
5. Di Mode Admin → **Email → Pengirim**:
   - **Penyedia**: `Gmail SMTP (App Password)`
   - **Nama Pengirim**: `PT Izbiken Matahari Abadi`
   - **Alamat Email Pengirim**: *harus sama persis* dengan akun Gmail Anda (mis. `namaanda@gmail.com`)
   - **Host SMTP**: `smtp.gmail.com` | **Port**: `465` | **SSL/TLS**: aktif
   - **Username SMTP**: `namaanda@gmail.com`
   - **Kredensial**: tempel 16 karakter App Password
6. Klik **Simpan Pengaturan Email**, lalu uji dengan **Kirim Email Tes**.

> **Catatan:** Jangan mencoba mengisi alamat pengirim berbeda dari akun Gmail — sistem menolak spoofing pengirim dengan pesan error yang jelas.

---

### Jalur B — Resend atau Brevo dengan Domain Sendiri (Disarankan untuk Korporat)
Menggunakan domain sendiri (mis. `noreply@izbiken.co.id`) memberikan tingkat keterkiriman (deliverability) terbaik dan kesan profesional.

#### 1. Tambahkan & Verifikasi Domain di Resend / Brevo
- **Resend** ([https://resend.com](https://resend.com)): buka **Domains → Add Domain** → masukkan domain Anda (mis. `izbiken.co.id`) → salin DNS record yang diberikan → buat **API Key** di menu **API Keys**.
- **Brevo** ([https://www.brevo.com](https://www.brevo.com)): buka **Senders, Domains & Dedicated IPs → Domains → Add a domain** → salin DNS record → buat **API Key** di **SMTP & API → API Keys**.

#### 2. Pasang DNS SPF, DKIM, dan DMARC di Panel DNS Domain Anda (Cloudflare / Niagahoster / Rumahweb / dll.)
Contoh catatan DNS yang wajib ditambahkan (gunakan nilai persis dari dashboard Resend/Brevo Anda):

| Tipe | Nama / Host | Nilai (Contoh — ganti sesuai dashboard penyedia) | Fungsi |
| :--- | :--- | :--- | :--- |
| **TXT (SPF)** | `@` (atau subdomain pengiriman Resend `send`) | `v=spf1 include:_spf.resend.com ~all` *(atau `include:spf.brevo.com`)* | Mengizinkan server Resend/Brevo mengirim atas nama domain Anda |
| **TXT / CNAME (DKIM)** | `resend._domainkey` *(atau `mail._domainkey` untuk Brevo)* | `p=MIGfMA0GCSqGSIb3DQEBAQUAA4...` *(salin persis dari dashboard)* | Tanda tangan kriptografi keaslian email |
| **TXT (DMARC)** | `_dmarc` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@domainanda.co.id; pct=100` | Melindungi domain dari pemalsuan & memberi laporan |

> **Penting:** Jika domain Anda sudah memiliki satu record `v=spf1 ...`, **JANGAN membuat dua record SPF**. Gabungkan `include:...` ke dalam satu record SPF yang sama.

#### 3. Masukkan ke Mode Admin → **Email → Pengirim**
- **Penyedia**: `Resend` atau `Brevo`
- **Nama Pengirim**: `PT Izbiken Matahari Abadi`
- **Alamat Email Pengirim**: mis. `noreply@domainanda.co.id` (harus berasal dari domain terverifikasi)
- **Kredensial**: tempel API Key dari Resend/Brevo
- Klik **Simpan Pengaturan Email**, lalu klik **Kirim Email Tes**.

---

### Jalur C — SMTP Umum (Hosting Bisnis / cPanel / Zoho Mail / Postmark)
1. Dapatkan detail SMTP dari penyedia email hosting Anda:
   - **Host SMTP**: mis. `mail.domainanda.co.id` atau `smtp.zoho.com`
   - **Port**: `465` (SSL/TLS langsung) atau `587` (STARTTLS)
   - **Username SMTP**: biasanya alamat email penuh (mis. `info@domainanda.co.id`)
   - **Password SMTP**: password akun email / app-specific password.
2. Di Mode Admin → **Email → Pengirim**:
   - **Penyedia**: `SMTP Umum`
   - Isi **Nama Pengirim**, **Alamat Email Pengirim** (harus sesuai akun/domain yang diizinkan server SMTP), **Host**, **Port**, centang SSL jika port `465`, **Username**, dan **Password**.
3. Pastikan DNS domain tetap memiliki **SPF**, **DKIM**, dan **DMARC** agar email tidak masuk spam.
4. Klik **Simpan Pengaturan Email** dan uji lewat **Kirim Email Tes**.
