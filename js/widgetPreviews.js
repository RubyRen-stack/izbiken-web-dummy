/**
 * PRATINJAU VISUAL (GAMBAR ILUSTRASI SVG) UNTUK SEMUA 19 WIDGET MODE ADMIN
 * -------------------------------------------------------------------------
 * Membantu pengguna non-teknis langsung memahami tampilan tiap widget sebelum memilihnya.
 */

const PREVIEWS = {
  heading: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="14" width="22" height="3" rx="1.5" fill="#F26B1D"/>
      <rect x="40" y="13" width="38" height="5" rx="2" fill="#1F5FBF" opacity="0.45"/>
      <rect x="14" y="25" width="96" height="10" rx="2.5" fill="#0B2A5B"/>
      <rect x="14" y="42" width="110" height="5" rx="2" fill="#94A3B8"/>
      <rect x="14" y="51" width="84" height="5" rx="2" fill="#CBD5E1"/>
      <rect x="14" y="62" width="32" height="3" rx="1.5" fill="#F26B1D"/>
    </svg>`,

  text: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="14" width="58" height="7" rx="2" fill="#0B2A5B"/>
      <rect x="14" y="28" width="112" height="4.5" rx="2" fill="#64748B"/>
      <rect x="14" y="37" width="104" height="4.5" rx="2" fill="#94A3B8"/>
      <rect x="14" y="46" width="110" height="4.5" rx="2" fill="#94A3B8"/>
      <rect x="14" y="55" width="76" height="4.5" rx="2" fill="#CBD5E1"/>
    </svg>`,

  image: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="10" width="112" height="52" rx="4" fill="#DBEAFE" stroke="#93C5FD"/>
      <circle cx="38" cy="26" r="6" fill="#F7A935"/>
      <path d="M18 58L48 34L70 50L90 36L122 58H18Z" fill="#1F5FBF" opacity="0.65"/>
      <rect x="38" y="66" width="64" height="4" rx="2" fill="#94A3B8"/>
    </svg>`,

  gallery: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="18" y="10" width="104" height="46" rx="4" fill="#E0E7FF" stroke="#93C5FD"/>
      <path d="M24 52L52 30L74 44L94 31L116 52H24Z" fill="#0B2A5B" opacity="0.55"/>
      <circle cx="12" cy="33" r="6" fill="#0B2A5B"/>
      <path d="M13 30L10 33L13 36" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="128" cy="33" r="6" fill="#0B2A5B"/>
      <path d="M127 30L130 33L127 36" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="62" cy="65" r="3" fill="#F26B1D"/>
      <circle cx="70" cy="65" r="2.5" fill="#CBD5E1"/>
      <circle cx="78" cy="65" r="2.5" fill="#CBD5E1"/>
    </svg>`,

  service_card: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="10" width="112" height="58" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="14" y="10" width="112" height="4" rx="1" fill="#F26B1D"/>
      <rect x="24" y="22" width="18" height="18" rx="3" fill="#EFF6FF" stroke="#1F5FBF"/>
      <rect x="98" y="26" width="16" height="6" rx="2" fill="#CBD5E1"/>
      <rect x="24" y="46" width="66" height="6" rx="2" fill="#0B2A5B"/>
      <rect x="24" y="56" width="88" height="4" rx="2" fill="#94A3B8"/>
    </svg>`,

  project_card: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="18" y="8" width="104" height="62" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="19" y="9" width="102" height="30" rx="3" fill="#DBEAFE"/>
      <path d="M24 38L48 22L66 32L86 20L116 38H24Z" fill="#0B2A5B" opacity="0.5"/>
      <rect x="26" y="44" width="30" height="4" rx="1.5" fill="#F26B1D"/>
      <rect x="26" y="52" width="76" height="6" rx="2" fill="#0B2A5B"/>
      <rect x="26" y="61" width="62" height="3.5" rx="1.5" fill="#94A3B8"/>
    </svg>`,

  stat_counter: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="10" y="16" width="36" height="46" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="10" y="16" width="36" height="3" fill="#F26B1D"/>
      <text x="28" y="42" text-anchor="middle" fill="#0B2A5B" font-size="11" font-weight="800" font-family="sans-serif">2022</text>
      <rect x="16" y="49" width="24" height="3.5" rx="1.5" fill="#94A3B8"/>
      <rect x="52" y="16" width="36" height="46" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="52" y="16" width="36" height="3" fill="#1F5FBF"/>
      <text x="70" y="42" text-anchor="middle" fill="#0B2A5B" font-size="11" font-weight="800" font-family="sans-serif">120+</text>
      <rect x="58" y="49" width="24" height="3.5" rx="1.5" fill="#94A3B8"/>
      <rect x="94" y="16" width="36" height="46" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="94" y="16" width="36" height="3" fill="#F7A935"/>
      <text x="112" y="42" text-anchor="middle" fill="#0B2A5B" font-size="11" font-weight="800" font-family="sans-serif">99%</text>
      <rect x="100" y="49" width="24" height="3.5" rx="1.5" fill="#94A3B8"/>
    </svg>`,

  timeline: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <line x1="26" y1="14" x2="26" y2="64" stroke="#CBD5E1" stroke-width="2"/>
      <circle cx="26" cy="22" r="5" fill="#F26B1D"/>
      <rect x="38" y="14" width="86" height="18" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="44" y="19" width="24" height="3.5" rx="1.5" fill="#F26B1D"/>
      <rect x="44" y="25" width="60" height="3.5" rx="1.5" fill="#0B2A5B"/>
      <circle cx="26" cy="54" r="5" fill="#1F5FBF"/>
      <rect x="38" y="44" width="86" height="20" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="44" y="49" width="24" height="3.5" rx="1.5" fill="#1F5FBF"/>
      <rect x="44" y="56" width="68" height="3.5" rx="1.5" fill="#0B2A5B"/>
    </svg>`,

  testimonial: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="10" width="112" height="58" rx="4" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="14" y="10" width="4" height="58" fill="#F26B1D"/>
      <text x="26" y="30" fill="#F26B1D" font-size="18" font-weight="800" font-family="serif">“</text>
      <rect x="26" y="32" width="88" height="4.5" rx="2" fill="#475569"/>
      <rect x="26" y="40" width="74" height="4.5" rx="2" fill="#94A3B8"/>
      <rect x="26" y="53" width="44" height="5" rx="2" fill="#0B2A5B"/>
    </svg>`,

  faq: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="10" width="112" height="28" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="22" y="17" width="66" height="5" rx="2" fill="#0B2A5B"/>
      <text x="114" y="23" fill="#F26B1D" font-size="12" font-weight="800">-</text>
      <rect x="22" y="27" width="84" height="4" rx="1.5" fill="#94A3B8"/>
      <rect x="14" y="44" width="112" height="12" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="22" y="48" width="62" height="4.5" rx="2" fill="#0B2A5B"/>
      <text x="113" y="54" fill="#F26B1D" font-size="11" font-weight="800">+</text>
      <rect x="14" y="60" width="112" height="10" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="22" y="63" width="54" height="4" rx="2" fill="#64748B"/>
    </svg>`,

  button: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="28" y="25" width="84" height="28" rx="5" fill="#F26B1D"/>
      <rect x="44" y="36" width="42" height="6" rx="2" fill="#FFFFFF"/>
      <path d="M94 35L99 39L94 43" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,

  video: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="16" y="10" width="108" height="58" rx="5" fill="#0B2A5B"/>
      <circle cx="70" cy="39" r="14" fill="#F26B1D"/>
      <polygon points="66,33 78,39 66,45" fill="#FFFFFF"/>
    </svg>`,

  map: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#E2E8F0"/>
      <path d="M0 24L140 50M34 0L68 78M96 0L84 78" stroke="#FFFFFF" stroke-width="5"/>
      <path d="M70 18C62 18 56 24 56 32C56 42 70 56 70 56C70 56 84 42 84 32C84 24 78 18 70 18Z" fill="#D9363E"/>
      <circle cx="70" cy="31" r="5" fill="#FFFFFF"/>
    </svg>`,

  contact_form: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="10" width="52" height="11" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="74" y="10" width="52" height="11" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="14" y="26" width="112" height="24" rx="2.5" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="14" y="56" width="46" height="13" rx="3" fill="#F26B1D"/>
    </svg>`,

  table: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="14" y="12" width="112" height="54" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="14" y="12" width="112" height="14" rx="2" fill="#0B2A5B"/>
      <line x1="14" y1="39" x2="126" y2="39" stroke="#E2E8F0"/>
      <line x1="14" y1="53" x2="126" y2="53" stroke="#E2E8F0"/>
      <line x1="52" y1="12" x2="52" y2="66" stroke="#E2E8F0"/>
      <line x1="90" y1="12" x2="90" y2="66" stroke="#E2E8F0"/>
    </svg>`,

  logo_strip: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="44" y="14" width="52" height="5" rx="2" fill="#94A3B8"/>
      <rect x="10" y="30" width="26" height="26" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="42" y="30" width="26" height="26" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="74" y="30" width="26" height="26" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <rect x="106" y="30" width="26" height="26" rx="3" fill="#FFFFFF" stroke="#CBD5E1"/>
      <circle cx="23" cy="43" r="5" fill="#1F5FBF" opacity="0.5"/>
      <circle cx="55" cy="43" r="5" fill="#F26B1D" opacity="0.6"/>
      <circle cx="87" cy="43" r="5" fill="#0B2A5B" opacity="0.5"/>
      <circle cx="119" cy="43" r="5" fill="#F7A935" opacity="0.7"/>
    </svg>`,

  banner: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <rect x="10" y="14" width="120" height="50" rx="4" fill="#0B2A5B"/>
      <rect x="10" y="14" width="4" height="50" fill="#F26B1D"/>
      <rect x="22" y="24" width="60" height="7" rx="2" fill="#FFFFFF"/>
      <rect x="22" y="36" width="54" height="4" rx="1.5" fill="#94A3B8"/>
      <rect x="22" y="46" width="34" height="10" rx="2.5" fill="#F26B1D"/>
      <line x1="92" y1="22" x2="92" y2="56" stroke="#334155"/>
      <rect x="98" y="26" width="24" height="4" rx="1.5" fill="#F7A935"/>
      <rect x="98" y="34" width="22" height="4" rx="1.5" fill="#FFFFFF"/>
      <rect x="98" y="44" width="24" height="4" rx="1.5" fill="#F7A935"/>
    </svg>`,

  spacer: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#F8FAFC"/>
      <line x1="16" y1="39" x2="124" y2="39" stroke="#94A3B8" stroke-width="2"/>
      <path d="M70 16V30M66 20L70 16L74 20M70 62V48M66 58L70 62L74 58" stroke="#1F5FBF" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`,

  custom_html: `
    <svg viewBox="0 0 140 78" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect width="140" height="78" rx="6" fill="#0F172A"/>
      <text x="70" y="44" text-anchor="middle" fill="#F7A935" font-size="18" font-weight="800" font-family="monospace">&lt;HTML /&gt;</text>
      <rect x="34" y="54" width="72" height="4" rx="2" fill="#22C55E" opacity="0.7"/>
    </svg>`,
};

export function getWidgetPreviewSvg(type) {
  return PREVIEWS[type] || PREVIEWS.text;
}
