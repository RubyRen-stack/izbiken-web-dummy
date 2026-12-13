/**
 * KONFIGURASI UTAMA WEBSITE PT IZBIKEN MATAHARI ABADI
 * ---------------------------------------------------
 * Catatan keamanan:
 * - Hanya gunakan SUPABASE_ANON_KEY (kunci publik) di frontend.
 * - JANGAN PERNAH menaruh service_role key, password SMTP, atau rahasia apa pun di file ini.
 * - Nilai SUPABASE_URL dan SUPABASE_ANON_KEY akan digunakan mulai Tahap 3.
 */

window.CONFIG = Object.freeze({
  // Identitas perusahaan (data terverifikasi)
  company: {
    legalName: 'PT Izbiken Matahari Abadi',
    brandName: 'izbiken',
    foundedYear: 2022,
    address: 'Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361',
    city: 'Karawang, Jawa Barat',
    phoneDisplay: '0857-1727-4020',
    phoneRaw: '6285717274020',
    whatsappUrl: 'https://wa.me/6285717274020',
    mapsUrl:
      'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(
        'Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361'
      ),
    emailPlaceholder: '[ISI: email resmi perusahaan]',
  },

  // Palet warna bawaan (berdasarkan identitas logo izbiken)
  theme: {
    bgLight: '#F7F8FA',
    surface: '#FFFFFF',
    navyText: '#0B2A5B',
    primaryOrange: '#F26B1D',
    secondaryBlue: '#1F5FBF',
    accentAmber: '#F7A935',
    accentRed: '#D9363E',
  },

  // Lokasi aset lokal (opsional — sistem memiliki fallback otomatis jika belum tersedia)
  assets: {
    logoPath: 'assets/logo.png',
    helmetGlbPath: 'assets/helmet.glb',
    helmetFallbackImagePath: 'assets/helmet.png',
  },

  // Pengaturan bawaan Hero Latar Gambar / Slideshow
  heroBg: {
    intervalSeconds: 5,
    overlayOpacity: 0.56,
    kenBurns: true,
  },

  // Kredensial PUBLIK Supabase (HANYA URL dan Publishable/Anon Key — JANGAN PERNAH taruh Secret Key di sini!)
  SUPABASE_URL: 'https://ecsrscofnencfheuvtzd.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable__nGioVBXHPw0EqaDUr4r0A_Z4u0D3l3',
});
