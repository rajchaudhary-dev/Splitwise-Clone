import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { users } from '@/db/schema';

export async function createSupabaseServerClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Ignore when called from a Server Component without mutable cookies
        }
      },
    },
  });
}

export async function requireAppUser() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { ok: false as const, status: 503, error: 'Supabase is not configured.' };
  }

  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) {
    return { ok: false as const, status: 401, error: 'Unauthorized' };
  }

  const [appUser] = await db
    .select()
    .from(users)
    .where(eq(users.authUserId, authUser.id))
    .limit(1);

  if (!appUser) {
    return { ok: false as const, status: 403, error: 'User profile not initialized. Call /api/auth/claim-invites.' };
  }

  return { ok: true as const, authUser, appUser };
}
