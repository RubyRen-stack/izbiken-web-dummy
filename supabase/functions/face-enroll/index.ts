/**
 * Edge Function: face-enroll
 * --------------------------
 * Khusus admin terautentikasi (JWT diverifikasi server).
 * Mengelola pendaftaran data biometrik wajah secara opsional (MATI secara bawaan):
 * - GET: mengembalikan status pendaftaran (TANPA pernah mengirim vektor descriptor ke klien).
 * - POST action='enroll':
 *     * Wajib persetujuan eksplisit (consentGiven === true).
 *     * Menerima HANYA 3-5 vektor descriptor 128-dimensi (BUKAN foto).
 *     * Dienkripsi AES-256-GCM (APP_MASTER_SECRET) lalu disimpan di face_templates.
 *     * Mengaktifkan profiles.face_recovery_enabled = true.
 * - POST action='toggle': mengaktifkan / mematikan pemulihan wajah.
 * - POST action='delete': menghapus seluruh data wajah terenkripsi & mematikan fitur.
 */

import { handleOptions, jsonResponse, getApproxLocation } from '../_shared/cors.ts';
import { getAdminClient, requireAdminAuth, writeAuditLog } from '../_shared/supabaseAdmin.ts';
import { encryptSecret } from '../_shared/crypto.ts';
import { sendSecurityAlertEmail } from '../_shared/mailer.ts';

function isValidDescriptor(vec: unknown): vec is number[] {
  if (!Array.isArray(vec) || vec.length !== 128) return false;
  for (let i = 0; i < 128; i++) {
    const v = vec[i];
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 10) return false;
  }
  return true;
}

Deno.serve(async (req: Request) => {
  const opt = handleOptions(req);
  if (opt) return opt;

  const authAdmin = await requireAdminAuth(req);
  if (!authAdmin) {
    return jsonResponse(req, { error: 'Akses ditolak. Login admin diperlukan.' }, 401);
  }

  const admin = getAdminClient();

  if (req.method === 'GET') {
    const [{ data: prof }, { data: tpl }] = await Promise.all([
      admin.from('profiles').select('face_recovery_enabled').eq('user_id', authAdmin.userId).maybeSingle(),
      admin
        .from('face_templates')
        .select('sample_count, consent_given_at, updated_at')
        .eq('user_id', authAdmin.userId)
        .maybeSingle(),
    ]);

    return jsonResponse(req, {
      ok: true,
      status: {
        enrolled: Boolean(tpl),
        enabled: Boolean(prof?.face_recovery_enabled && tpl),
        sampleCount: tpl?.sample_count || 0,
        consentGivenAt: tpl?.consent_given_at || null,
        updatedAt: tpl?.updated_at || null,
      },
    });
  }

  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Metode tidak diizinkan.' }, 405);
  }

  try {
    const body = await req.json();
    const action = String(body?.action || '');

    if (action === 'enroll') {
      if (body?.consentGiven !== true) {
        return jsonResponse(
          req,
          { error: 'Persetujuan eksplisit penyimpanan data biometrik wajib dicentang.' },
          400
        );
      }

      const descriptors = body?.descriptors;
      if (!Array.isArray(descriptors) || descriptors.length < 3 || descriptors.length > 5) {
        return jsonResponse(
          req,
          { error: 'Diperlukan 3 hingga 5 sampel vektor descriptor wajah (bukan foto).' },
          400
        );
      }

      for (const vec of descriptors) {
        if (!isValidDescriptor(vec)) {
          return jsonResponse(req, { error: 'Format vektor descriptor wajah tidak valid (harus 128 angka).' }, 400);
        }
      }

      // Enkripsi HANYA vektor descriptor menggunakan AES-256-GCM
      const encrypted = await encryptSecret(JSON.stringify(descriptors));
      const nowIso = new Date().toISOString();

      const { error: upErr } = await admin.from('face_templates').upsert({
        user_id: authAdmin.userId,
        encrypted_descriptors: encrypted.ciphertext,
        iv: encrypted.iv,
        sample_count: descriptors.length,
        consent_given_at: nowIso,
        failed_attempts: 0,
        locked_until: null,
        updated_at: nowIso,
      });
      if (upErr) throw upErr;

      await admin
        .from('profiles')
        .update({ face_recovery_enabled: true, updated_at: nowIso })
        .eq('user_id', authAdmin.userId);

      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: 'face_enrolled',
        detail: `Pendaftaran pemulihan wajah berhasil (${descriptors.length} sampel vektor terenkripsi, tanpa foto).`,
      });

      await sendSecurityAlertEmail(
        `Pemulihan akun lewat scan wajah baru saja didaftarkan & diaktifkan untuk admin "${authAdmin.username}".`,
        getApproxLocation(req)
      );

      return jsonResponse(req, {
        ok: true,
        message: `Data vektor wajah (${descriptors.length} sampel) berhasil dienkripsi dan disimpan.`,
      });
    }

    if (action === 'toggle') {
      const enabled = Boolean(body?.enabled);
      if (enabled) {
        const { data: tpl } = await admin
          .from('face_templates')
          .select('user_id')
          .eq('user_id', authAdmin.userId)
          .maybeSingle();
        if (!tpl) {
          return jsonResponse(req, { error: 'Daftarkan sampel wajah terlebih dahulu sebelum mengaktifkan.' }, 400);
        }
      }

      await admin
        .from('profiles')
        .update({ face_recovery_enabled: enabled, updated_at: new Date().toISOString() })
        .eq('user_id', authAdmin.userId);

      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: enabled ? 'face_enabled' : 'face_disabled',
        detail: enabled ? 'Pemulihan wajah diaktifkan.' : 'Pemulihan wajah dinonaktifkan.',
      });

      return jsonResponse(req, {
        ok: true,
        message: enabled ? 'Pemulihan wajah diaktifkan.' : 'Pemulihan wajah dinonaktifkan.',
      });
    }

    if (action === 'delete') {
      await admin.from('face_templates').delete().eq('user_id', authAdmin.userId);
      await admin
        .from('profiles')
        .update({ face_recovery_enabled: false, updated_at: new Date().toISOString() })
        .eq('user_id', authAdmin.userId);

      await writeAuditLog(req, {
        actorId: authAdmin.userId,
        actorUsername: authAdmin.username,
        action: 'face_deleted',
        detail: 'Seluruh data biometrik wajah terenkripsi dihapus oleh admin.',
      });

      await sendSecurityAlertEmail(
        `Data biometrik pemulihan wajah untuk admin "${authAdmin.username}" telah dihapus.`,
        getApproxLocation(req)
      );

      return jsonResponse(req, { ok: true, message: 'Data wajah berhasil dihapus secara permanen.' });
    }

    return jsonResponse(req, { error: 'Aksi tidak dikenal.' }, 400);
  } catch (err) {
    console.error('face-enroll error:', err);
    return jsonResponse(req, { error: 'Gagal memproses data pemulihan wajah.' }, 500);
  }
});
