/**
 * Edge Function: face-verify
 * --------------------------
 * Verifikasi pemulihan akun lewat scan wajah di SISI SERVER:
 * - Memeriksa bukti tantangan liveness (kedip mata & toleh kepala).
 * - Mendekripsi vektor descriptor tersimpan di memori server & mencocokkan jarak Euclidean
 *   dengan ambang batas ketat (min < 0.42 dan rata-rata 2 terdekat < 0.45).
 * - Maksimal 3 percobaan gagal -> kunci 30 menit.
 * - HANYA mengizinkan reset password (TIDAK memberi akses/sesi admin langsung).
 * - Setiap pemulihan atau penguncian mengirim email notifikasi keamanan & masuk audit_log.
 */

import { handleOptions, jsonResponse, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { decryptSecret, maskUsername } from '../_shared/crypto.ts';
import { getActiveRecipients, sendSecurityAlertEmail } from '../_shared/mailer.ts';

const MAX_FACE_ATTEMPTS = 3;
const FACE_LOCKOUT_MINUTES = 30;
const STRICT_MIN_DISTANCE = 0.42;
const STRICT_AVG_TOP2_DISTANCE = 0.45;

function isValidDescriptor(vec: unknown): vec is number[] {
  if (!Array.isArray(vec) || vec.length !== 128) return false;
  for (let i = 0; i < 128; i++) {
    const v = vec[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 10) return false;
  }
  return true;
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < 128; i++) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  return Math.sqrt(sum);
}

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const identifier = String(body?.identifier || '').trim();
    const descriptor = body?.descriptor;
    const livenessProof = body?.livenessProof || {};
    const newPassword = String(body?.newPassword || '');

    if (!identifier) {
      return jsonResponse(req, { error: 'Masukkan username atau email pemulihan terlebih dahulu.' }, 400);
    }
    if (newPassword.length < 8) {
      return jsonResponse(req, { error: 'Password baru minimal 8 karakter.' }, 400);
    }
    if (!livenessProof.blinkCompleted || !livenessProof.turnCompleted) {
      return jsonResponse(
        req,
        { error: 'Tantangan liveness (kedip mata & toleh kepala) wajib diselesaikan.' },
        400
      );
    }
    if (!isValidDescriptor(descriptor)) {
      return jsonResponse(req, { error: 'Vektor wajah tidak valid.' }, 400);
    }

    const admin = getAdminClient();

    // Temukan akun admin berdasarkan username / email / penerima OTP aktif
    let profile: { user_id: string; username: string; face_recovery_enabled: boolean } | null = null;
    const { data: profByUser } = await admin
      .from('profiles')
      .select('user_id, username, face_recovery_enabled')
      .or(`username.ilike.${identifier},email.ilike.${identifier}`)
      .eq('role', 'admin')
      .maybeSingle();

    if (profByUser) {
      profile = profByUser;
    } else {
      const activeOtpEmails = await getActiveRecipients('otp_recovery');
      if (activeOtpEmails.some((em) => em.toLowerCase() === identifier.toLowerCase())) {
        const { data: firstAdmin } = await admin
          .from('profiles')
          .select('user_id, username, face_recovery_enabled')
          .eq('role', 'admin')
          .limit(1)
          .maybeSingle();
        profile = firstAdmin;
      }
    }

    if (!profile || !profile.face_recovery_enabled) {
      return jsonResponse(
        req,
        { error: 'Pemulihan wajah tidak tersedia atau belum diaktifkan untuk akun tersebut.' },
        400
      );
    }

    const { data: tpl } = await admin
      .from('face_templates')
      .select('*')
      .eq('user_id', profile.user_id)
      .maybeSingle();

    if (!tpl) {
      return jsonResponse(req, { error: 'Data pemulihan wajah belum terdaftar.' }, 400);
    }

    const now = Date.now();
    if (tpl.locked_until && new Date(tpl.locked_until).getTime() > now) {
      const minsLeft = Math.ceil((new Date(tpl.locked_until).getTime() - now) / 60000);
      await writeAuditLog(req, {
        actorId: profile.user_id,
        actorUsername: profile.username,
        action: 'face_verify_blocked',
        detail: `Percobaan pemulihan wajah ditolak saat masih terkunci (${minsLeft} menit tersisa).`,
      });
      return jsonResponse(
        req,
        { error: `Pemulihan wajah terkunci sementara karena 3 kali gagal. Coba lagi dalam ${minsLeft} menit.` },
        429
      );
    }

    // Dekripsi vektor di memori server & hitung jarak Euclidean
    const storedRaw = await decryptSecret(tpl.encrypted_descriptors, tpl.iv);
    const storedVectors = JSON.parse(storedRaw) as number[][];
    if (!Array.isArray(storedVectors) || storedVectors.length === 0) {
      return jsonResponse(req, { error: 'Template wajah tidak valid.' }, 500);
    }

    const distances = storedVectors
      .filter((v) => isValidDescriptor(v))
      .map((v) => euclideanDistance(v, descriptor))
      .sort((a, b) => a - b);

    const minDist = distances[0] ?? 99;
    const avgTop2 = distances.length >= 2 ? (distances[0] + distances[1]) / 2 : minDist;
    const matched = minDist < STRICT_MIN_DISTANCE && avgTop2 < STRICT_AVG_TOP2_DISTANCE;

    if (!matched) {
      const nextAttempts = (tpl.failed_attempts || 0) + 1;
      const shouldLock = nextAttempts >= MAX_FACE_ATTEMPTS;
      await admin
        .from('face_templates')
        .update({
          failed_attempts: shouldLock ? 0 : nextAttempts,
          locked_until: shouldLock ? new Date(now + FACE_LOCKOUT_MINUTES * 60_000).toISOString() : null,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', profile.user_id);

      await writeAuditLog(req, {
        actorId: profile.user_id,
        actorUsername: profile.username,
        action: shouldLock ? 'face_recovery_locked' : 'face_verify_failed',
        detail: shouldLock
          ? `Pemulihan wajah dikunci ${FACE_LOCKOUT_MINUTES} menit setelah ${MAX_FACE_ATTEMPTS} kali gagal cocok.`
          : `Pencocokan wajah tidak lolos ambang ketat (percobaan ${nextAttempts}/${MAX_FACE_ATTEMPTS}).`,
      });

      if (shouldLock) {
        await sendSecurityAlertEmail(
          `Pemulihan wajah akun admin "${profile.username}" dikunci 30 menit setelah 3 kali percobaan gagal.`,
          getApproxLocation(req)
        );
      }

      return jsonResponse(
        req,
        {
          error: shouldLock
            ? `Wajah tidak cocok (3 kali gagal). Pemulihan wajah dikunci ${FACE_LOCKOUT_MINUTES} menit.`
            : `Wajah tidak cocok dengan data terdaftar. Sisa percobaan: ${MAX_FACE_ATTEMPTS - nextAttempts}.`,
        },
        401
      );
    }

    // LOLOS VERIFIKASI WAJAH: HANYA reset password (tidak memberikan akses sesi admin langsung)
    await admin
      .from('face_templates')
      .update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() })
      .eq('user_id', profile.user_id);

    const { error: updErr } = await admin.auth.admin.updateUserById(profile.user_id, {
      password: newPassword,
    });
    if (updErr) throw updErr;

    // Buka kunci login biasa jika sebelumnya terkunci
    await admin
      .from('profiles')
      .update({ failed_attempts: 0, locked_until: null, updated_at: new Date().toISOString() })
      .eq('user_id', profile.user_id);

    await writeAuditLog(req, {
      actorId: profile.user_id,
      actorUsername: profile.username,
      action: 'password_reset_face',
      detail: 'Password admin berhasil direset melalui pemulihan scan wajah + liveness.',
    });

    await sendSecurityAlertEmail(
      `PERINGATAN KEAMANAN: Password akun admin "${profile.username}" baru saja direset menggunakan pemulihan SCAN WAJAH.`,
      getApproxLocation(req)
    );

    return jsonResponse(req, {
      ok: true,
      message:
        'Wajah terverifikasi dan password baru telah disimpan. Demi keamanan, silakan masuk ulang secara manual dengan password baru Anda.',
      usernameHint: maskUsername(profile.username),
    });
  } catch (err) {
    console.error('face-verify error:', err);
    return jsonResponse(req, { error: 'Gagal memverifikasi scan wajah.' }, 500);
  }
});
