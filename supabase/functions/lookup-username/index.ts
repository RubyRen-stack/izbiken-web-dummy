/**
 * Edge Function: lookup-username
 * ------------------------------
 * Menangani login admin berbasis USERNAME + PASSWORD secara server-side agar:
 * 1. Alamat email Auth admin TIDAK PERNAH diekspos ke publik/browser.
 * 2. Penguncian 5 kali gagal berturut-turut = kunci 15 menit ditegakkan di server.
 * 3. Pesan error selalu umum ("Username atau password salah") agar tidak membocorkan akun.
 * 4. Setiap login berhasil/gagal dicatat di audit_log, dan login baru mengirim notifikasi keamanan.
 */

import { handleOptions, jsonResponse, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, getAnonClient, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { sendSecurityAlertEmail } from '../_shared/mailer.ts';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const username = String(body?.username || '').trim();
    const password = String(body?.password || '');

    if (!username || !password) {
      return jsonResponse(req, { error: 'Username atau password salah.' }, 401);
    }

    const admin = getAdminClient();
    const { data: profile } = await admin
      .from('profiles')
      .select('user_id, username, email, role, failed_attempts, locked_until')
      .ilike('username', username)
      .maybeSingle();

    // Jika username tidak ditemukan, tetap beri respon umum
    if (!profile || profile.role !== 'admin') {
      await writeAuditLog(req, {
        actorUsername: username.slice(0, 40),
        action: 'login_failed',
        detail: 'Percobaan login dengan username tidak dikenal.',
      });
      return jsonResponse(req, { error: 'Username atau password salah.' }, 401);
    }

    // Cek status kunci akun (5 gagal = kunci 15 menit)
    const now = Date.now();
    if (profile.locked_until && new Date(profile.locked_until).getTime() > now) {
      const minsLeft = Math.ceil((new Date(profile.locked_until).getTime() - now) / 60000);
      await writeAuditLog(req, {
        actorId: profile.user_id,
        actorUsername: profile.username,
        action: 'login_blocked',
        detail: `Percobaan login ditolak saat akun masih terkunci (${minsLeft} menit tersisa).`,
      });
      return jsonResponse(
        req,
        { error: `Akun sementara dikunci karena terlalu banyak percobaan gagal. Coba lagi dalam ${minsLeft} menit.` },
        429
      );
    }

    // Autentikasi ke Supabase Auth di sisi server
    const anon = getAnonClient();
    const { data: authData, error: authErr } = await anon.auth.signInWithPassword({
      email: profile.email,
      password,
    });

    if (authErr || !authData?.session) {
      const nextFailed = (profile.failed_attempts || 0) + 1;
      const shouldLock = nextFailed >= MAX_FAILED_ATTEMPTS;
      await admin
        .from('profiles')
        .update({
          failed_attempts: shouldLock ? 0 : nextFailed,
          locked_until: shouldLock ? new Date(now + LOCKOUT_MINUTES * 60_000).toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', profile.user_id);

      await writeAuditLog(req, {
        actorId: profile.user_id,
        actorUsername: profile.username,
        action: shouldLock ? 'account_locked' : 'login_failed',
        detail: shouldLock
          ? `Akun dikunci ${LOCKOUT_MINUTES} menit setelah ${MAX_FAILED_ATTEMPTS} kali gagal login.`
          : `Password salah (percobaan ke-${nextFailed}).`,
      });

      if (shouldLock) {
        await sendSecurityAlertEmail(
          `Akun admin "${profile.username}" dikunci ${LOCKOUT_MINUTES} menit akibat 5 kali percobaan login gagal berturut-turut.`,
          getApproxLocation(req)
        );
      }

      return jsonResponse(req, { error: 'Username atau password salah.' }, 401);
    }

    // Login berhasil: reset hitungan gagal
    await admin
      .from('profiles')
      .update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() })
      .eq('user_id', profile.user_id);

    await writeAuditLog(req, {
      actorId: profile.user_id,
      actorUsername: profile.username,
      action: 'login_success',
      detail: 'Login admin berhasil.',
    });

    // Kirim notifikasi keamanan login baru (tidak memblokir login bila email belum dikonfigurasi)
    sendSecurityAlertEmail(
      `Login baru berhasil ke Mode Admin oleh akun "${profile.username}".`,
      getApproxLocation(req)
    ).catch((err) => console.error('Notifikasi login gagal:', err));

    // Kembalikan HANYA token sesi & username (TANPA email asli Auth)
    return jsonResponse(req, {
      ok: true,
      username: profile.username,
      access_token: authData.session.access_token,
      refresh_token: authData.session.refresh_token,
    });
  } catch (err) {
    console.error('lookup-username error:', err);
    return jsonResponse(req, { error: 'Terjadi kesalahan saat memproses login.' }, 500);
  }
});
