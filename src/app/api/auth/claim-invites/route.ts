import { NextResponse } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { friendships, groupMembers, users } from '@/db/schema';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for') ?? 'unknown';
  if (!checkRateLimit(`claim:${ip}`, 20, 60_000).allowed) {
    return NextResponse.json({ error: 'Too many requests' }, { status: 429 });
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: 'Supabase not configured' }, { status: 503 });
  }

  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser || !authUser.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const emailLower = authUser.email.toLowerCase();
  const [existing] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${emailLower}`)
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(users)
      .set({
        authUserId: authUser.id,
        status: 'active',
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    await db
      .update(friendships)
      .set({ status: 'accepted', updatedAt: new Date() })
      .where(sql`(${friendships.userAId} = ${existing.id} OR ${friendships.userBId} = ${existing.id}) AND ${friendships.status} = 'pending'`);

    const memberships = await db
      .select()
      .from(groupMembers)
      .where(eq(groupMembers.userId, existing.id));

    return NextResponse.json({ user: updated, claimedGroupCount: memberships.length });
  }

  const metaName = (authUser.user_metadata?.first_name as string | undefined) ?? emailLower.split('@')[0];
  const [created] = await db
    .insert(users)
    .values({
      authUserId: authUser.id,
      firstName: metaName,
      lastName: (authUser.user_metadata?.last_name as string | undefined) ?? '',
      email: emailLower,
      status: 'active',
    })
    .returning();

  return NextResponse.json({ user: created, claimedGroupCount: 0 }, { status: 201 });
}
