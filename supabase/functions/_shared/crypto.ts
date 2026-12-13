/**
 * Modul Kriptografi Server-Side untuk Edge Functions:
 * - Enkripsi / Dekripsi AES-256-GCM menggunakan APP_MASTER_SECRET (untuk kredensial email & template wajah)
 * - Generator OTP 6 digit aman secara kriptografis (CSPRNG crypto.getRandomValues)
 * - Hash OTP HMAC-SHA256 + salt (tidak pernah menyimpan OTP plaintext)
 * - Perbandingan waktu-konstan (timing-safe comparison)
 * - Penyamaran kredensial, email, dan username hint
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function getMasterSecretRaw(): string {
  const secret = Deno.env.get('APP_MASTER_SECRET');
  if (!secret || secret.length < 32) {
    throw new Error('APP_MASTER_SECRET belum dikonfigurasi (minimal 32 karakter acak).');
  }
  return secret;
}

async function deriveAesKey(): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(getMasterSecretRaw()));
  return crypto.subtle.importKey('raw', digest, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

export async function encryptSecret(plaintext: string): Promise<{ ciphertext: string; iv: string }> {
  const key = await deriveAesKey();
  const ivBytes = crypto.getRandomValues(new Uint8Array(12));
  const ctBuf = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: ivBytes },
    key,
    enc.encode(plaintext)
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(ctBuf)),
    iv: bytesToBase64(ivBytes),
  };
}

export async function decryptSecret(ciphertextB64: string, ivB64: string): Promise<string> {
  if (!ciphertextB64 || !ivB64) return '';
  const key = await deriveAesKey();
  const ptBuf = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(ivB64) },
    key,
    base64ToBytes(ciphertextB64)
  );
  return dec.decode(ptBuf);
}

/**
 * Menghasilkan OTP 6 digit dengan rejection sampling agar bebas bias modulo.
 */
export function generateSecureOtp6(): string {
  const maxValid = 4294000000; // kelipatan 1_000_000 terbesar di bawah 2^32
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxValid) {
      return String(buf[0] % 1000000).padStart(6, '0');
    }
  }
}

export function generateSaltHex(bytes = 16): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(bytes)));
}

/**
 * Menghitung hash HMAC-SHA256 untuk kode OTP dengan kombinasi APP_MASTER_SECRET + salt.
 */
export async function hashOtpHmac(code: string, saltHex: string): Promise<string> {
  const keyMat = await crypto.subtle.importKey(
    'raw',
    enc.encode(getMasterSecretRaw()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', keyMat, enc.encode(`${saltHex}:${code}`));
  return bytesToHex(new Uint8Array(sig));
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(input));
  return bytesToHex(new Uint8Array(digest));
}

/**
 * Perbandingan string hex dalam waktu konstan untuk mencegah timing attack.
 */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  const ba = hexToBytes(a);
  const bb = hexToBytes(b);
  let diff = 0;
  for (let i = 0; i < ba.length; i++) {
    diff |= ba[i] ^ bb[i];
  }
  return diff === 0;
}

export function maskSecret(secret: string): string {
  const s = String(secret || '').trim();
  if (!s) return '';
  if (s.length <= 4) return '••••';
  return `••••${s.slice(-4)}`;
}

export function maskEmail(email: string): string {
  const parts = String(email || '').trim().split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const shown = local.length <= 2 ? local[0] || '*' : local.slice(0, 2);
  return `${shown}***@${domain}`;
}

export function maskUsername(username: string): string {
  const u = String(username || '').trim();
  if (u.length <= 2) return `${u[0] || '*'}*`;
  if (u.length <= 4) return `${u.slice(0, 1)}**${u.slice(-1)}`;
  return `${u.slice(0, 2)}${'*'.repeat(Math.min(5, u.length - 3))}${u.slice(-1)}`;
}
