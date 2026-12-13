/**
 * Pembantu klien Supabase Admin (service_role di server) & verifikasi JWT Admin.
 * JANGAN PERNAH menaruh service_role key di frontend!
 */

import { createClient, SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.120.0';
import { getClientIp } from './cors.ts';

export function getAdminClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SECRET_KEY') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) {
    throw new Error('Environment SUPABASE_URL atau SUPABASE_SECRET_KEY/SUPABASE_SERVICE_ROLE_KEY belum diatur.');
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getAnonClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY');
  if (!url || !anonKey) {
    throw new Error('Environment SUPABASE_URL atau SUPABASE_PUBLISHABLE_KEY/SUPABASE_ANON_KEY belum diatur.');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export interface AuthenticatedAdmin {
  userId: string;
  email: string;
  username: string;
}

/**
 * Memverifikasi Bearer JWT dari header Authorization dan memastikan pengguna adalah admin di tabel profiles.
 */
export async function requireAdminAuth(req: Request): Promise<AuthenticatedAdmin | null> {
  const authHeader = req.headers.get('authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  const admin = getAdminClient();
  const { data: userData, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userData?.user) return null;

  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('user_id, username, email, role')
    .eq('user_id', userData.user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (profErr || !profile) return null;
  return {
    userId: profile.user_id,
    email: profile.email,
    username: profile.username,
  };
}

/**
 * Mencatat aktivitas keamanan ke tabel audit_log.
 */
export async function writeAuditLog(
  req: Request,
  entry: { actorId?: string | null; actorUsername?: string | null; action: string; detail: string }
): Promise<void> {
  try {
    const admin = getAdminClient();
    await admin.from('audit_log').insert({
      actor_id: entry.actorId || null,
      actor_username: entry.actorUsername || null,
      action: entry.action,
      detail: entry.detail.slice(0, 500),
      ip_address: getClientIp(req),
      user_agent: (req.headers.get('user-agent') || '').slice(0, 250),
    });
  } catch (err) {
    console.error('Gagal menulis audit_log:', err);
  }
}
