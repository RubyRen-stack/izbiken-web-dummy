-- ============================================================================
-- SKRIP SQL SUPABASE — WEBSITE COMPANY PROFILE PT IZBIKEN MATAHARI ABADI
-- Jalankan seluruh skrip ini di SQL Editor Supabase (Proyek baru).
--
-- Mencakup:
-- 1. 11 Tabel inti (site_content, profiles, media, audit_log, face_templates,
--    mail_settings, mail_recipients, otp_codes, email_templates, email_log,
--    contact_messages)
-- 2. Fungsi pembantu is_admin()
-- 3. Kebijakan Row Level Security (RLS) ketat
-- 4. Bucket Storage 'site-media' (baca publik, tulis khusus admin, batas tipe & ukuran)
-- 5. Seed templat email bawaan berbahasa Indonesia
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABEL PROFILES (Pemetaan username -> email Auth & status keamanan akun)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin')),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  face_recovery_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (LOWER(username));
CREATE INDEX IF NOT EXISTS idx_profiles_email_lower ON public.profiles (LOWER(email));

-- Fungsi aman mengecek apakah pengguna terautentikasi saat ini adalah admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

-- ----------------------------------------------------------------------------
-- 2. TABEL SITE_CONTENT (Draft, Terbitan Aktif, dan Riwayat 10 Versi Terakhir)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'history')),
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  version_note TEXT NOT NULL DEFAULT '',
  content JSONB NOT NULL,
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_content_status_current
  ON public.site_content (status, is_current, created_at DESC);

-- ----------------------------------------------------------------------------
-- 3. TABEL MEDIA (Metadata gambar WebP & model 3D GLB pada Storage)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_path TEXT NOT NULL UNIQUE,
  public_url TEXT NOT NULL,
  name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'glb')),
  size_bytes BIGINT NOT NULL DEFAULT 0,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 4. TABEL AUDIT_LOG (Log keamanan: login, gagal, ubah akun, terbit, pemulihan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  actor_username TEXT,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log (created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. TABEL FACE_TEMPLATES (Vektor descriptor wajah TERENKRIPSI — Tahap 4)
--    Klien browser TIDAK BOLEH membaca atau menulis tabel ini secara langsung!
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.face_templates (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_descriptors TEXT NOT NULL,
  iv TEXT NOT NULL,
  sample_count INTEGER NOT NULL DEFAULT 0,
  consent_given_at TIMESTAMPTZ NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 6. TABEL MAIL_SETTINGS (Kredensial email TERENKRIPSI AES-256-GCM)
--    Klien browser TIDAK BOLEH membaca atau menulis tabel ini secara langsung!
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mail_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  provider TEXT NOT NULL DEFAULT 'resend' CHECK (provider IN ('resend', 'brevo', 'smtp', 'gmail_smtp')),
  from_name TEXT NOT NULL DEFAULT 'PT Izbiken Matahari Abadi',
  from_email TEXT NOT NULL DEFAULT '',
  smtp_host TEXT NOT NULL DEFAULT '',
  smtp_port INTEGER NOT NULL DEFAULT 587,
  smtp_secure BOOLEAN NOT NULL DEFAULT FALSE,
  smtp_user TEXT NOT NULL DEFAULT '',
  encrypted_secret TEXT NOT NULL DEFAULT '',
  secret_iv TEXT NOT NULL DEFAULT '',
  secret_masked TEXT NOT NULL DEFAULT '',
  otp_expiry_minutes INTEGER NOT NULL DEFAULT 10 CHECK (otp_expiry_minutes BETWEEN 5 AND 15),
  otp_max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (otp_max_attempts BETWEEN 3 AND 10),
  otp_resend_cooldown_sec INTEGER NOT NULL DEFAULT 60 CHECK (otp_resend_cooldown_sec BETWEEN 30 AND 300),
  otp_change_wait_hours INTEGER NOT NULL DEFAULT 24 CHECK (otp_change_wait_hours IN (0, 24)),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 7. TABEL MAIL_RECIPIENTS (Penerima per jenis email + status verifikasi)
--    Dikelola ketat melalui Edge Function verify-recipient.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mail_recipients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose TEXT NOT NULL CHECK (purpose IN ('otp_recovery', 'security_alert', 'contact_form')),
  email TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  verify_code_hash TEXT,
  verify_code_salt TEXT,
  verify_expires_at TIMESTAMPTZ,
  active_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (purpose, email)
);

-- ----------------------------------------------------------------------------
-- 8. TABEL OTP_CODES (HANYA HASH HMAC-SHA256 + SALT — tidak pernah plaintext!)
--    Klien browser TIDAK BOLEH membaca atau menulis tabel ini secara langsung!
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK (purpose IN ('password_reset', 'change_otp_recipient')),
  code_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  consumed_at TIMESTAMPTZ,
  request_ip TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_lookup ON public.otp_codes (user_id, purpose, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_codes_ip_rate ON public.otp_codes (request_ip, created_at DESC);

-- ----------------------------------------------------------------------------
-- 9. TABEL EMAIL_TEMPLATES (Templat subjek & isi berbahasa Indonesia)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_templates (
  purpose TEXT PRIMARY KEY CHECK (purpose IN ('otp_recovery', 'security_alert', 'contact_form')),
  subject TEXT NOT NULL,
  body_html TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed templat email bawaan berbahasa Indonesia
INSERT INTO public.email_templates (purpose, subject, body_html)
VALUES
  (
    'otp_recovery',
    '[{nama_perusahaan}] Kode OTP Pemulihan Akun Admin',
    '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Kode Verifikasi OTP</h2><p>Halo Admin <strong>{nama_perusahaan}</strong>,</p><p>Gunakan kode OTP berikut untuk melanjutkan proses pemulihan atau verifikasi keamanan:</p><p style="font-size:28px;font-weight:800;letter-spacing:6px;color:#F26B1D;background:#F7F8FA;padding:14px 20px;border-radius:10px;display:inline-block;">{kode}</p><p>Kode berlaku selama <strong>{berlaku_menit} menit</strong> dan hanya dapat dipakai satu kali.</p><p style="font-size:12px;color:#64748B;">Waktu permintaan: {waktu} | Perkiraan lokasi/IP: {perkiraan_lokasi}. Jika Anda tidak meminta kode ini, abaikan email ini.</p></div>'
  ),
  (
    'security_alert',
    '[{nama_perusahaan}] Pemberitahuan Keamanan Akun Admin',
    '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Pemberitahuan Keamanan</h2><p>Terdapat aktivitas penting pada akun admin <strong>{nama_perusahaan}</strong>:</p><p style="padding:12px 16px;background:#FEF2F2;border-left:4px solid #D9363E;border-radius:6px;">{kode}</p><p>Waktu: <strong>{waktu}</strong><br>Perkiraan lokasi/IP: <strong>{perkiraan_lokasi}</strong></p><p>Jika aktivitas ini bukan Anda, segera ganti password admin dan periksa log audit.</p></div>'
  ),
  (
    'contact_form',
    '[{nama_perusahaan}] Pesan Baru dari Form Kontak Website',
    '<div style="font-family:sans-serif;color:#0B2A5B;line-height:1.6;"><h2>Pesan Baru Website</h2><p>Ada pesan baru masuk melalui formulir kontak <strong>{nama_perusahaan}</strong> pada {waktu}:</p><div style="padding:14px 16px;background:#F7F8FA;border-radius:8px;border:1px solid #E2E8F0;">{kode}</div><p style="font-size:12px;color:#64748B;">Perkiraan lokasi/IP pengirim: {perkiraan_lokasi}.</p></div>'
  )
ON CONFLICT (purpose) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 10. TABEL EMAIL_LOG (Riwayat pengiriman email dengan penerima disamarkan)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose TEXT NOT NULL,
  recipient_masked TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  reason TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_email_log_created ON public.email_log (created_at DESC);

-- ----------------------------------------------------------------------------
-- 11. TABEL CONTACT_MESSAGES (Pesan masuk form kontak + anti-spam IP hash)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_messages_rate ON public.contact_messages (ip_hash, created_at DESC);

-- ============================================================================
-- AKTIFKAN ROW LEVEL SECURITY (RLS) PADA SELURUH TABEL
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.face_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mail_recipients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

-- Kebijakan SITE_CONTENT:
-- Pengunjung publik HANYA boleh membaca 1 baris berstatus 'published' & is_current = true
DROP POLICY IF EXISTS "public_read_published_site_content" ON public.site_content;
CREATE POLICY "public_read_published_site_content"
  ON public.site_content FOR SELECT
  TO anon, authenticated
  USING (status = 'published' AND is_current = TRUE);

DROP POLICY IF EXISTS "admin_all_site_content" ON public.site_content;
CREATE POLICY "admin_all_site_content"
  ON public.site_content FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Kebijakan MEDIA: baca publik, tulis khusus admin
DROP POLICY IF EXISTS "public_read_media" ON public.media;
CREATE POLICY "public_read_media"
  ON public.media FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "admin_write_media" ON public.media;
CREATE POLICY "admin_write_media"
  ON public.media FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Kebijakan PROFILES: tidak dapat dibaca publik; admin hanya boleh baca baris sendiri
DROP POLICY IF EXISTS "admin_read_own_profile" ON public.profiles;
CREATE POLICY "admin_read_own_profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() AND public.is_admin());

DROP POLICY IF EXISTS "admin_update_own_profile" ON public.profiles;
CREATE POLICY "admin_update_own_profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() AND public.is_admin())
  WITH CHECK (user_id = auth.uid() AND role = 'admin');

-- Kebijakan AUDIT_LOG: baca & tulis khusus admin terautentikasi
DROP POLICY IF EXISTS "admin_read_audit_log" ON public.audit_log;
CREATE POLICY "admin_read_audit_log"
  ON public.audit_log FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "admin_insert_audit_log" ON public.audit_log;
CREATE POLICY "admin_insert_audit_log"
  ON public.audit_log FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- Kebijakan EMAIL_TEMPLATES: hanya admin terautentikasi
DROP POLICY IF EXISTS "admin_manage_email_templates" ON public.email_templates;
CREATE POLICY "admin_manage_email_templates"
  ON public.email_templates FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Kebijakan EMAIL_LOG: hanya admin terautentikasi boleh baca (tulis lewat Edge Function)
DROP POLICY IF EXISTS "admin_read_email_log" ON public.email_log;
CREATE POLICY "admin_read_email_log"
  ON public.email_log FOR SELECT
  TO authenticated
  USING (public.is_admin());

-- Kebijakan CONTACT_MESSAGES: hanya admin terautentikasi boleh baca/update (kirim lewat Edge Function)
DROP POLICY IF EXISTS "admin_manage_contact_messages" ON public.contact_messages;
CREATE POLICY "admin_manage_contact_messages"
  ON public.contact_messages FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- CATATAN KEAMANAN KETAT:
-- Tabel mail_settings, mail_recipients, otp_codes, dan face_templates
-- SENGAJA TIDAK DIBERI POLICY untuk anon/authenticated!
-- Klien browser TIDAK BISA membaca atau menulis tabel tersebut secara langsung.
-- Seluruh akses HANYA lewat Edge Functions (service_role) setelah verifikasi JWT admin.

-- ============================================================================
-- BUCKET STORAGE: site-media (baca publik, tulis khusus admin, batas 20 MB)
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'site-media',
  'site-media',
  TRUE,
  20971520, -- 20 MB
  ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'model/gltf-binary', 'application/octet-stream']
)
ON CONFLICT (id) DO UPDATE
SET public = TRUE,
    file_size_limit = 20971520,
    allowed_mime_types = ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'model/gltf-binary', 'application/octet-stream'];

DROP POLICY IF EXISTS "public_read_site_media_bucket" ON storage.objects;
CREATE POLICY "public_read_site_media_bucket"
  ON storage.objects FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'site-media');

DROP POLICY IF EXISTS "admin_insert_site_media_bucket" ON storage.objects;
CREATE POLICY "admin_insert_site_media_bucket"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND public.is_admin());

DROP POLICY IF EXISTS "admin_update_site_media_bucket" ON storage.objects;
CREATE POLICY "admin_update_site_media_bucket"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin());

DROP POLICY IF EXISTS "admin_delete_site_media_bucket" ON storage.objects;
CREATE POLICY "admin_delete_site_media_bucket"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin());
