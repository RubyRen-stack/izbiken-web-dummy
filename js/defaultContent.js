/**
 * SKEMA & DATA BAWAAN "siteContent" JSON — PT IZBIKEN MATAHARI ABADI
 * -------------------------------------------------------------------
 * ARSITEKTUR INTI:
 * - Seluruh isi situs web publik disimpan sebagai satu objek JSON terstruktur.
 * - Web publik adalah renderer yang membaca JSON ini.
 * - Mode admin adalah editor yang memodifikasi JSON ini.
 * - HANYA memakai data perusahaan yang terverifikasi; seluruh data yang belum ada
 *   ditulis sebagai placeholder jujur "[ISI: ...]".
 */

/**
 * Membuat ID unik ringkas untuk section, widget, menu, dan halaman.
 */
export function createId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36).slice(-4);
  return `${prefix}_${time}${rand}`;
}

/**
 * Daftar definisi 19 jenis widget pada Pustaka Widget Admin.
 */
export const WIDGET_CATALOG = [
  { type: 'heading', label: 'Judul', category: 'Dasar', icon: 'H', desc: 'Judul & subjudul bagian' },
  { type: 'text', label: 'Teks', category: 'Dasar', icon: 'T', desc: 'Paragraf teks kaya (rich text)' },
  { type: 'image', label: 'Gambar', category: 'Media', icon: 'IMG', desc: 'Foto atau ilustrasi dengan caption' },
  { type: 'gallery', label: 'Galeri / Slider', category: 'Media', icon: 'GAL', desc: 'Slider gambar dokumentasi' },
  { type: 'service_card', label: 'Kartu Layanan', category: 'Bisnis', icon: 'LAY', desc: 'Kartu bidang usaha / layanan' },
  { type: 'project_card', label: 'Grid Proyek', category: 'Bisnis', icon: 'PRY', desc: 'Kartu portofolio proyek' },
  { type: 'stat_counter', label: 'Angka Statistik', category: 'Bisnis', icon: '123', desc: 'Counter angka animasi' },
  { type: 'timeline', label: 'Timeline', category: 'Bisnis', icon: 'TML', desc: 'Linimasa perjalanan / tahapan' },
  { type: 'testimonial', label: 'Testimoni', category: 'Sosial', icon: '“ ”', desc: 'Kutipan & ulasan mitra' },
  { type: 'faq', label: 'FAQ (Accordion)', category: 'Interaktif', icon: '?', desc: 'Daftar tanya jawab buka-tutup' },
  { type: 'button', label: 'Tombol / CTA', category: 'Interaktif', icon: 'BTN', desc: 'Tombol aksi menuju tautan' },
  { type: 'video', label: 'Video (YouTube)', category: 'Media', icon: 'VID', desc: 'Embed video YouTube aman' },
  { type: 'map', label: 'Peta Google Maps', category: 'Kontak', icon: 'MAP', desc: 'Peta lokasi kantor / proyek' },
  { type: 'contact_form', label: 'Form Kontak', category: 'Kontak', icon: 'FRM', desc: 'Formulir kirim pesan dengan honeypot' },
  { type: 'table', label: 'Tabel', category: 'Data', icon: 'TBL', desc: 'Tabel data terstruktur' },
  { type: 'logo_strip', label: 'Strip Logo Klien', category: 'Sosial', icon: 'LOG', desc: 'Barisan logo mitra / klien' },
  { type: 'banner', label: 'Banner', category: 'Tata Letak', icon: 'BNR', desc: 'Pita sorotan informasi & CTA' },
  { type: 'spacer', label: 'Pembatas / Spacer', category: 'Tata Letak', icon: '—', desc: 'Ruang kosong atau garis pemisah' },
  { type: 'custom_html', label: 'HTML Kustom', category: 'Lanjutan', icon: '</>', desc: 'Kode HTML aman (disanitasi DOMPurify)' },
];

/**
 * Membuat objek widget baru dengan pengaturan gaya & properti bawaan berdasarkan tipe.
 */
export function createWidget(type, overrides = {}) {
  const baseStyle = {
    bgColor: '',
    textColor: '',
    padding: 'md', // none | sm | md | lg
    align: 'left', // left | center | right
    colSpan: 1, // 1..4
    animation: 'fade-up', // fade-up | fade-in | zoom-in | none
    hideDesktop: false,
    hideMobile: false,
  };

  let defaultData = {};
  let defaultSpan = 1;

  switch (type) {
    case 'heading':
      defaultSpan = 4;
      defaultData = {
        eyebrow: '[ISI: Label Kecil]',
        title: '[ISI: Judul Bagian]',
        lead: '[ISI: Subjudul atau pengantar singkat bagian ini.]',
        showRule: true,
        level: 'h2',
      };
      break;
    case 'text':
      defaultSpan = 2;
      defaultData = {
        title: '',
        html: '[ISI: Tulis paragraf teks Anda di sini. Klik langsung pada teks untuk mengedit.]',
      };
      break;
    case 'image':
      defaultSpan = 2;
      defaultData = {
        src: '',
        mediaId: '',
        alt: '[ISI: Deskripsi gambar]',
        caption: '[ISI: Keterangan gambar (opsional)]',
        cornerTitle: '',
        cornerSub: '',
        cornerBadge: '',
        aspectRatio: '4 / 3',
        objectPosition: '50% 50%',
        zoom: 1,
      };
      break;
    case 'gallery':
      defaultSpan = 4;
      defaultData = {
        items: [
          { src: '', mediaId: '', alt: '[ISI: Foto galeri 1]', caption: '[ISI: Keterangan foto galeri 1]' },
          { src: '', mediaId: '', alt: '[ISI: Foto galeri 2]', caption: '[ISI: Keterangan foto galeri 2]' },
          { src: '', mediaId: '', alt: '[ISI: Foto galeri 3]', caption: '[ISI: Keterangan foto galeri 3]' },
        ],
      };
      break;
    case 'service_card':
      defaultSpan = 1;
      defaultData = {
        number: '01',
        icon: 'helmet', // helmet | wrench | building | shield | gear | bolt
        title: '[ISI: Nama Bidang Usaha]',
        description: '[ISI: Deskripsi singkat layanan atau lini bisnis yang ditawarkan.]',
      };
      break;
    case 'project_card':
      defaultSpan = 1;
      defaultData = {
        imageSrc: '',
        mediaId: '',
        imageAlt: '[ISI: Foto dokumentasi proyek]',
        category: '[ISI: Kategori Proyek]',
        metaRight: '[ISI: Tahun / Lokasi]',
        title: '[ISI: Nama Proyek]',
        description: '[ISI: Ringkasan lingkup pekerjaan nyata dan hasil utama proyek.]',
      };
      break;
    case 'stat_counter':
      defaultSpan = 4;
      defaultData = {
        items: [
          { value: 2022, suffix: '', label: 'Tahun Berdiri (Terverifikasi)' },
          { value: 0, suffix: '', label: '[ISI: Metrik Terverifikasi 1]' },
          { value: 0, suffix: '', label: '[ISI: Metrik Terverifikasi 2]' },
        ],
      };
      break;
    case 'timeline':
      defaultSpan = 4;
      defaultData = {
        items: [
          { year: '2022', title: 'Pendirian PT Izbiken Matahari Abadi', description: 'Perusahaan didirikan di Karawang, Jawa Barat.' },
          { year: '[ISI: Tahun]', title: '[ISI: Tonggak Pencapaian Berikutnya]', description: '[ISI: Penjelasan singkat perkembangan perusahaan.]' },
        ],
      };
      break;
    case 'testimonial':
      defaultSpan = 2;
      defaultData = {
        quote: '[ISI: Kutipan testimoni nyata dari klien atau mitra usaha.]',
        author: '[ISI: Nama Narasumber]',
        role: '[ISI: Jabatan & Nama Instansi]',
      };
      break;
    case 'faq':
      defaultSpan = 4;
      defaultData = {
        items: [
          {
            question: '[ISI: Pertanyaan yang sering diajukan 1?]',
            answer: '[ISI: Jawaban singkat dan jelas untuk pertanyaan pertama.]',
          },
          {
            question: '[ISI: Pertanyaan yang sering diajukan 2?]',
            answer: '[ISI: Jawaban singkat dan jelas untuk pertanyaan kedua.]',
          },
        ],
      };
      break;
    case 'button':
      defaultSpan = 2;
      defaultData = {
        label: '[ISI: Label Tombol]',
        href: '#kontak',
        variant: 'primary', // primary | outline
        openNewTab: false,
      };
      break;
    case 'video':
      defaultSpan = 4;
      defaultData = {
        youtubeUrl: '',
        title: '[ISI: Judul Video Perusahaan]',
        caption: '[ISI: Masukkan tautan YouTube pada panel pengaturan widget ini.]',
      };
      break;
    case 'map':
      defaultSpan = 2;
      defaultData = {
        query: 'Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361',
        height: 340,
        buttonLabel: 'Buka di Google Maps',
      };
      break;
    case 'contact_form':
      defaultSpan = 2;
      defaultData = {
        title: 'Kirim Pesan',
        subtitle: 'Isi formulir berikut untuk menghubungi tim PT Izbiken Matahari Abadi.',
        submitLabel: 'Kirim Pesan',
      };
      break;
    case 'table':
      defaultSpan = 4;
      defaultData = {
        caption: '[ISI: Judul Tabel]',
        headers: ['[ISI: Kolom 1]', '[ISI: Kolom 2]', '[ISI: Kolom 3]'],
        rows: [
          ['[ISI: Data 1A]', '[ISI: Data 1B]', '[ISI: Data 1C]'],
          ['[ISI: Data 2A]', '[ISI: Data 2B]', '[ISI: Data 2C]'],
        ],
      };
      break;
    case 'logo_strip':
      defaultSpan = 4;
      defaultData = {
        title: '[ISI: Mitra & Klien Kami]',
        items: [
          { name: '[ISI: Mitra 1]', src: '', mediaId: '' },
          { name: '[ISI: Mitra 2]', src: '', mediaId: '' },
          { name: '[ISI: Mitra 3]', src: '', mediaId: '' },
          { name: '[ISI: Mitra 4]', src: '', mediaId: '' },
        ],
      };
      break;
    case 'banner':
      defaultSpan = 4;
      defaultData = {
        title: '[ISI: Judul Banner Informasi]',
        description: '[ISI: Pesan singkat ajakan kerja sama atau informasi resmi perusahaan.]',
        ctaLabel: 'Hubungi Kami',
        ctaHref: '#kontak',
        metaItems: [
          { label: 'Nama Badan Usaha', value: 'PT Izbiken Matahari Abadi (izbiken)' },
          { label: 'Berdiri Sejak', value: '2022' },
          { label: 'Lokasi', value: 'Telukjambe Timur, Karawang, Jawa Barat' },
        ],
      };
      break;
    case 'spacer':
      defaultSpan = 4;
      defaultData = {
        height: 36,
        showLine: true,
      };
      break;
    case 'custom_html':
      defaultSpan = 4;
      defaultData = {
        html: '<div style="padding:16px;border:1px dashed #1F5FBF;border-radius:12px;"><strong>[ISI: HTML Kustom]</strong> — Semua kode disanitasi otomatis dengan DOMPurify.</div>',
      };
      break;
    default:
      defaultSpan = 2;
      defaultData = { html: '[ISI: Konten widget]' };
  }

  return {
    id: overrides.id || createId('w'),
    type,
    locked: Boolean(overrides.locked),
    style: {
      ...baseStyle,
      colSpan: defaultSpan,
      ...(overrides.style || {}),
    },
    data: {
      ...defaultData,
      ...(overrides.data || {}),
    },
  };
}

/**
 * Membuat section baru kosong atau berisi 1 judul default.
 */
export function createSection(overrides = {}) {
  return {
    id: overrides.id || createId('sec'),
    anchor: overrides.anchor || `bagian-${Math.random().toString(36).slice(2, 6)}`,
    name: overrides.name || 'Section Baru',
    locked: Boolean(overrides.locked),
    visible: overrides.visible !== false,
    bgVariant: overrides.bgVariant || 'white', // white | light | custom
    customBg: overrides.customBg || '',
    columns: overrides.columns || 4, // 1..4 kolom grid
    paddingY: overrides.paddingY || 'normal', // compact | normal | spacious
    widgets: overrides.widgets || [
      createWidget('heading', {
        data: {
          eyebrow: '[ISI: Label Bagian]',
          title: '[ISI: Judul Section Baru]',
          lead: '[ISI: Deskripsi singkat bagian baru ini.]',
          showRule: true,
        },
        style: { colSpan: 4 },
      }),
    ],
  };
}

/**
 * Menghasilkan objek JSON "siteContent" bawaan lengkap untuk PT Izbiken Matahari Abadi.
 */
export function createDefaultSiteContent() {
  const cfg = window.CONFIG || {};
  const company = cfg.company || {};
  const themeCfg = cfg.theme || {};

  return {
    schemaVersion: 3,
    updatedAt: new Date().toISOString(),

    // Pengaturan Situs
    site: {
      legalName: company.legalName || 'PT Izbiken Matahari Abadi',
      brandName: company.brandName || 'izbiken',
      foundedYear: company.foundedYear || 2022,
      seoTitle: 'PT Izbiken Matahari Abadi (izbiken) — Solusi Teknik, Konstruksi & Dukungan Industri',
      seoDescription:
        'PT Izbiken Matahari Abadi (izbiken), berdiri sejak 2022 di Karawang, Jawa Barat. Mitra terpercaya untuk layanan teknik, konstruksi, pengadaan, dan dukungan operasional kawasan industri.',
      logoSrc: cfg.assets?.embeddedLogoDataUri || cfg.assets?.logoPath || 'assets/logo.png',
      logoMediaId: '',
      faviconSrc: cfg.assets?.embeddedFaviconDataUri || cfg.assets?.faviconPath || 'assets/logo-badge.png',
      faviconMediaId: '',
      showLangSwitch: true,
      address:
        company.address ||
        'Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361',
      city: company.city || 'Karawang, Jawa Barat',
      phoneDisplay: company.phoneDisplay || '0857-1727-4020',
      whatsappNumber: company.phoneRaw || '6285717274020',
      whatsappUrl: company.whatsappUrl || 'https://wa.me/6285717274020',
      mapsUrl:
        company.mapsUrl ||
        'https://www.google.com/maps/search/?api=1&query=Jl.+Purabaya+4+Blok+MH+6,+Sukaluyu,+Telukjambe+Timur,+Karawang,+Jawa+Barat+41361',
      email: 'info@izbiken.co.id',
      socials: [
        { id: 'soc_li', platform: 'LinkedIn', url: '' },
        { id: 'soc_ig', platform: 'Instagram', url: '' },
        { id: 'soc_fb', platform: 'Facebook', url: '' },
        { id: 'soc_yt', platform: 'YouTube', url: '' },
      ],
      footerNote:
        'PT Izbiken Matahari Abadi (Berdiri 2022). Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361.',
      copyrightText: 'PT Izbiken Matahari Abadi. Seluruh hak cipta dilindungi.',
      privacyPolicy:
        'PT Izbiken Matahari Abadi menghormati dan menjaga privasi setiap pengunjung situs ini.\n\nInformasi yang Anda kirimkan melalui formulir kontak hanya digunakan untuk menindaklanjuti pertanyaan, permintaan informasi, atau kebutuhan kerja sama Anda bersama tim kami.\n\nUntuk pertanyaan terkait privasi data, silakan hubungi kami melalui WhatsApp 0857-1727-4020 atau kantor kami di Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361.',
    },

    // Pengaturan Tema Global
    theme: {
      headerBg: '#FFFFFF',
      footerBg: '#061835',
      bg: themeCfg.bgLight || '#F4F6F9',
      surface: themeCfg.surface || '#FFFFFF',
      navy: themeCfg.navyText || '#0B2A5B',
      primary: themeCfg.primaryOrange || '#F26B1D',
      secondary: themeCfg.secondaryBlue || '#1F5FBF',
      amber: themeCfg.accentAmber || '#F7A935',
      red: themeCfg.accentRed || '#D9363E',
      fontFamily: "'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      radiusScale: 'normal',
      shadowScale: 'soft',
    },

    // Pengelola Menu Utama (mendukung submenu dropdown)
    menus: [
      { id: 'menu_tentang', label: 'Tentang Kami', type: 'section', target: '#tentang-kami', visible: true, children: [] },
      { id: 'menu_usaha', label: 'Bidang Usaha', type: 'section', target: '#bidang-usaha', visible: true, children: [] },
      { id: 'menu_proyek', label: 'Proyek', type: 'section', target: '#proyek', visible: true, children: [] },
      { id: 'menu_info', label: 'Informasi', type: 'section', target: '#informasi', visible: true, children: [] },
      { id: 'menu_kontak', label: 'Kontak', type: 'section', target: '#kontak', visible: true, children: [] },
    ],

    // Section Hero (terkunci #1 — 3 gambar slideshow HD bawaan; bisa dikurangi jadi 1 gambar diam atau diganti di Mode Admin)
    hero: {
      locked: true,
      badge: 'PT Izbiken Matahari Abadi • Berdiri 2022',
      title: 'Membangun Keandalan, Menggerakkan Kemajuan Industri',
      subtitle:
        'PT Izbiken Matahari Abadi (izbiken) hadir dari Karawang, Jawa Barat dengan komitmen tinggi terhadap kualitas pekerjaan, keselamatan kerja, dan ketepatan solusi bagi setiap mitra usaha.',
      ctaLabel: 'Kenali Kami Lebih Dekat',
      ctaHref: '#tentang-kami',
      textAlign: 'left',
      heightMode: 'full',
      textColor: '',
      ctaColor: '',
      background: {
        slides: [
          {
            id: 'hbg_1',
            src: 'https://images.unsplash.com/photo-1541888946425-d0fbb18f8f3c?auto=format&fit=crop&w=1600&q=85',
            mediaId: '',
            alt: 'Konstruksi dan pengembangan infrastruktur industri',
          },
          {
            id: 'hbg_2',
            src: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1600&q=85',
            mediaId: '',
            alt: 'Arsitektur gedung perkantoran modern korporat',
          },
          {
            id: 'hbg_3',
            src: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1600&q=85',
            mediaId: '',
            alt: 'Layanan teknik dan fasilitas industri presisi',
          },
        ],
        intervalSeconds: 5,
        overlayOpacity: 0.58,
        kenBurns: true,
      },
    },

    // Section Default Halaman Utama
    sections: [
      // 1. Tentang Kami
      {
        id: 'sec_tentang',
        anchor: 'tentang-kami',
        name: 'Tentang Kami',
        locked: false,
        visible: true,
        bgVariant: 'white',
        customBg: '',
        columns: 2,
        paddingY: 'normal',
        widgets: [
          createWidget('heading', {
            id: 'w_about_head',
            style: { colSpan: 1, padding: 'none' },
            data: {
              eyebrow: 'Tentang Kami',
              title: 'PT Izbiken Matahari Abadi',
              lead: 'Didirikan pada tahun 2022 di kawasan strategis Karawang, Jawa Barat, PT Izbiken Matahari Abadi (izbiken) berkomitmen menjadi mitra profesional yang tangguh dalam mendukung kebutuhan proyek, pengadaan, serta layanan teknik industri di Indonesia.',
              showRule: true,
            },
          }),
          createWidget('image', {
            id: 'w_about_img',
            style: { colSpan: 1, padding: 'none' },
            data: {
              src: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
              mediaId: '',
              alt: 'Gedung dan operasional PT Izbiken Matahari Abadi',
              caption: 'Dedikasi pada standar mutu dan profesionalisme di setiap lini pekerjaan.',
              cornerTitle: 'Sukaluyu, Telukjambe Timur',
              cornerSub: 'Karawang, Jawa Barat 41361',
              cornerBadge: 'Sejak 2022',
              aspectRatio: '4 / 3',
              objectPosition: '50% 50%',
              zoom: 1,
            },
          }),
          createWidget('text', {
            id: 'w_about_facts',
            style: { colSpan: 1, padding: 'md', bgColor: '#F4F6F9' },
            data: {
              title: 'Identitas Perusahaan',
              html: '<strong>Nama Badan Usaha:</strong> PT Izbiken Matahari Abadi<br><strong>Merek Usaha:</strong> izbiken<br><strong>Tahun Berdiri:</strong> 2022<br><strong>Domisili:</strong> Telukjambe Timur, Karawang, Jawa Barat',
            },
          }),
          createWidget('text', {
            id: 'w_about_vm',
            style: { colSpan: 1, padding: 'md', bgColor: '#F4F6F9' },
            data: {
              title: 'Visi & Misi',
              html: '<strong>Visi:</strong> Menjadi perusahaan jasa teknik, konstruksi, dan dukungan industri yang terpercaya, adaptif, dan berdaya saing tinggi.<br><br><strong>Misi:</strong> Mengutamakan keselamatan kerja, ketepatan waktu, transparansi layanan, dan kemitraan jangka panjang yang saling menguntungkan.',
            },
          }),
        ],
      },

      // 2. Bidang Usaha (4 pilar layanan)
      {
        id: 'sec_bidang',
        anchor: 'bidang-usaha',
        name: 'Bidang Usaha',
        locked: false,
        visible: true,
        bgVariant: 'light',
        customBg: '',
        columns: 4,
        paddingY: 'normal',
        widgets: [
          createWidget('heading', {
            id: 'w_bidang_head',
            style: { colSpan: 4, padding: 'none' },
            data: {
              eyebrow: 'Bidang Usaha',
              title: 'Layanan Terintegrasi untuk Kebutuhan Bisnis & Industri',
              lead: 'Kami menghadirkan solusi menyeluruh mulai dari perencanaan, pelaksanaan pekerjaan lapangan, hingga dukungan pemeliharaan fasilitas.',
              showRule: true,
            },
          }),
          createWidget('service_card', {
            id: 'w_srv_1',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '01',
              icon: 'helmet',
              title: 'Konstruksi & Pekerjaan Sipil',
              description: 'Pelaksanaan pembangunan, renovasi fasilitas kerja, dan pekerjaan infrastruktur sipil dengan standar keselamatan yang ketat.',
            },
          }),
          createWidget('service_card', {
            id: 'w_srv_2',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '02',
              icon: 'wrench',
              title: 'Mekanikal & Elektrikal',
              description: 'Instalasi, integrasi sistem kelistrikan, utilitas gedung, serta pemeliharaan perangkat mekanikal kawasan industri.',
            },
          }),
          createWidget('service_card', {
            id: 'w_srv_3',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '03',
              icon: 'building',
              title: 'Pengadaan & Suplai Industri',
              description: 'Penyediaan material proyek, suku cadang, dan perlengkapan operasional sesuai spesifikasi teknis mitra usaha.',
            },
          }),
          createWidget('service_card', {
            id: 'w_srv_4',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '04',
              icon: 'shield',
              title: 'Pemeliharaan & Dukungan Teknis',
              description: 'Layanan perawatan berkala fasilitas produksi dan gedung guna menjaga kelancaran operasional secara berkelanjutan.',
            },
          }),
        ],
      },

      // 3. Proyek (Grid 3 kartu berfoto HD)
      {
        id: 'sec_proyek',
        anchor: 'proyek',
        name: 'Proyek',
        locked: false,
        visible: true,
        bgVariant: 'white',
        customBg: '',
        columns: 3,
        paddingY: 'normal',
        widgets: [
          createWidget('heading', {
            id: 'w_proyek_head',
            style: { colSpan: 3, padding: 'none' },
            data: {
              eyebrow: 'Proyek & Dokumentasi',
              title: 'Lingkup Pekerjaan & Kapabilitas Lapangan',
              lead: 'Gambaran kapabilitas eksekusi proyek yang dapat disesuaikan dengan kebutuhan spesifik fasilitas dan operasional mitra Anda.',
              showRule: true,
            },
          }),
          createWidget('project_card', {
            id: 'w_prj_1',
            style: { colSpan: 1, padding: 'none' },
            data: {
              imageSrc: 'https://images.unsplash.com/photo-1609867271967-a82f85c48531?auto=format&fit=crop&w=1200&q=80',
              mediaId: '',
              imageAlt: 'Pengembangan struktur dan konstruksi gedung industri',
              category: 'Konstruksi Sipil',
              metaRight: 'Karawang & Sekitarnya',
              title: 'Pembangunan & Penguatan Struktur Fasilitas',
              description: 'Pengerjaan struktur baja, renovasi area gudang, serta penataan lingkungan kerja sesuai standar mutu dan K3.',
            },
          }),
          createWidget('project_card', {
            id: 'w_prj_2',
            style: { colSpan: 1, padding: 'none' },
            data: {
              imageSrc: 'https://images.unsplash.com/photo-1503708928676-1cb796a0891e?auto=format&fit=crop&w=1200&q=80',
              mediaId: '',
              imageAlt: 'Pekerjaan infrastruktur kawasan dan rekayasa sipil',
              category: 'Infrastruktur',
              metaRight: 'Jawa Barat',
              title: 'Penataan Infrastruktur & Akses Operasional',
              description: 'Pekerjaan persiapan lahan, drainase kawasan, dan penguatan jalur logistik untuk kelancaran distribusi industri.',
            },
          }),
          createWidget('project_card', {
            id: 'w_prj_3',
            style: { colSpan: 1, padding: 'none' },
            data: {
              imageSrc: 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1200&q=80',
              mediaId: '',
              imageAlt: 'Instalasi teknik dan pemeliharaan fasilitas industri',
              category: 'Teknik Industri',
              metaRight: 'Kawasan Industri',
              title: 'Instalasi Utilitas & Pemeliharaan Berkala',
              description: 'Dukungan teknis mekanikal-elektrikal dan inspeksi rutin untuk memastikan keandalan sistem operasional pabrik.',
            },
          }),
        ],
      },

      // 4. Mengapa Memilih Kami & Informasi Perusahaan
      {
        id: 'sec_informasi',
        anchor: 'informasi',
        name: 'Mengapa Memilih Kami',
        locked: false,
        visible: true,
        bgVariant: 'light',
        customBg: '',
        columns: 3,
        paddingY: 'normal',
        widgets: [
          createWidget('heading', {
            id: 'w_why_head',
            style: { colSpan: 3, padding: 'none', align: 'center' },
            data: {
              eyebrow: 'Nilai & Keunggulan',
              title: 'Mengapa Memilih PT Izbiken Matahari Abadi',
              lead: 'Pendekatan kerja yang terukur, responsif, dan mengedepankan keselamatan di setiap tahap pelaksanaan.',
              showRule: true,
            },
          }),
          createWidget('service_card', {
            id: 'w_why_1',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '01',
              icon: 'shield',
              title: 'Prioritas Keselamatan & Mutu',
              description: 'Setiap pekerjaan dilaksanakan dengan prosedur keselamatan kerja (K3) yang disiplin serta pengawasan kualitas yang konsisten.',
            },
          }),
          createWidget('service_card', {
            id: 'w_why_2',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '02',
              icon: 'gear',
              title: 'Koordinasi Cepat & Transparan',
              description: 'Komunikasi terbuka sejak tahap survei, penawaran, hingga serah terima pekerjaan agar target jadwal selalu terjaga.',
            },
          }),
          createWidget('service_card', {
            id: 'w_why_3',
            style: { colSpan: 1, padding: 'none' },
            data: {
              number: '03',
              icon: 'bolt',
              title: 'Lokasi Strategis di Karawang',
              description: 'Berdomisili di jantung kawasan industri Jawa Barat sehingga mampu memberikan respons lapangan yang sigap dan efisien.',
            },
          }),
          createWidget('banner', {
            id: 'w_corp_banner',
            style: { colSpan: 3, padding: 'none' },
            data: {
              title: 'Siap Mendiskusikan Kebutuhan Proyek Anda?',
              description:
                'Hubungi tim PT Izbiken Matahari Abadi untuk konsultasi awal, jadwal survei lokasi, maupun permintaan penawaran resmi.',
              ctaLabel: 'Hubungi Tim Kami',
              ctaHref: '#kontak',
              metaItems: [
                { label: 'Nama Badan Usaha', value: 'PT Izbiken Matahari Abadi (izbiken)' },
                { label: 'Berdiri Sejak', value: '2022' },
                { label: 'Lokasi Kantor', value: 'Telukjambe Timur, Karawang, Jawa Barat' },
              ],
            },
          }),
        ],
      },

      // 5. Kontak
      {
        id: 'sec_kontak',
        anchor: 'kontak',
        name: 'Kontak',
        locked: false,
        visible: true,
        bgVariant: 'white',
        customBg: '',
        columns: 2,
        paddingY: 'normal',
        widgets: [
          createWidget('heading', {
            id: 'w_kontak_head',
            style: { colSpan: 2, padding: 'none' },
            data: {
              eyebrow: 'Kontak',
              title: 'Hubungi Kami',
              lead: 'Silakan hubungi kami melalui WhatsApp, kunjungi kantor kami di Karawang, atau kirim pesan langsung melalui formulir berikut.',
              showRule: true,
            },
          }),
          createWidget('map', {
            id: 'w_kontak_info',
            style: { colSpan: 1, padding: 'none' },
            data: {
              showCompanyContactCard: true,
              query: 'Jl. Purabaya 4 Blok MH 6, Sukaluyu, Telukjambe Timur, Karawang, Jawa Barat 41361',
              height: 220,
              buttonLabel: 'Buka Google Maps',
            },
          }),
          createWidget('contact_form', {
            id: 'w_kontak_form',
            style: { colSpan: 1, padding: 'none' },
            data: {
              title: 'Kirim Pesan',
              subtitle: 'Isi formulir berikut untuk menghubungi tim PT Izbiken Matahari Abadi.',
              submitLabel: 'Kirim Pesan',
            },
          }),
        ],
      },
    ],

    // Halaman tambahan
    pages: [],
  };
}
