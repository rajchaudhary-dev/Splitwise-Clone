import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { activityLogs, groupMembers, groups, users } from '@/db/schema';
import { requireAppUser } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/rate-limit';

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(120),
  groupType: z.enum(['home', 'trip', 'couple', 'other']).default('other'),
  simplifyDebts: z.boolean().default(true),
  memberEmails: z.array(z.string().email()).max(50).default([]),
});

export async function GET() {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const memberships = await db
    .select({ groupId: groupMembers.groupId })
    .from(groupMembers)
    .where(eq(groupMembers.userId, auth.appUser.id));

  if (memberships.length === 0) {
    return NextResponse.json({ groups: [] });
  }

  const rows = await db
    .select()
    .from(groups)
    .where(
      and(
        inArray(
          groups.id,
          memberships.map((m) => m.groupId)
        ),
        isNull(groups.deletedAt)
      )
    );

  return NextResponse.json({ groups: rows });
}

export async function POST(req: Request) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!checkRateLimit(`create-group:${auth.appUser.id}`, 15, 60_000).allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  const { name, groupType, simplifyDebts, memberEmails } = parsed.data;

  const created = await db.transaction(async (tx) => {
    const [group] = await tx
      .insert(groups)
      .values({
        name,
        groupType,
        simplifyDebts,
        createdById: auth.appUser.id,
      })
      .returning();

    const memberIds = new Set<string>([auth.appUser.id]);
    const invitedEmails: string[] = [];

    for (const rawEmail of memberEmails) {
      const emailLower = rawEmail.toLowerCase();
      const [existing] = await tx
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${emailLower}`)
        .limit(1);

      if (existing) {
        memberIds.add(existing.id);
      } else {
        const [shadow] = await tx
          .insert(users)
          .values({
            firstName: emailLower.split('@')[0],
            email: emailLower,
            status: 'invited',
          })
          .returning();
        memberIds.add(shadow.id);
        invitedEmails.push(emailLower);
      }
    }

    await tx.insert(groupMembers).values(
      Array.from(memberIds).map((uid) => ({
        groupId: group.id,
        userId: uid,
        role: uid === auth.appUser.id ? 'admin' : 'member',
      }))
    );

    await tx.insert(activityLogs).values({
      actorId: auth.appUser.id,
      groupId: group.id,
      action: 'group_created',
      metadata: { name: group.name },
    });

    return { group };
  });

  return NextResponse.json({ group: created.group }, { status: 201 });
}
