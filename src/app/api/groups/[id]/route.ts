import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { expenses, groupMembers, groups } from '@/db/schema';
import { requireAppUser } from '@/lib/supabase/server';

const patchGroupSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  groupType: z.enum(['home', 'trip', 'couple', 'other']).optional(),
  simplifyDebts: z.boolean().optional(),
});

async function assertGroupMember(groupId: string, userId: string) {
  const [membership] = await db
    .select()
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)))
    .limit(1);
  return Boolean(membership);
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  if (!(await assertGroupMember(id, auth.appUser.id))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [group] = await db
    .select()
    .from(groups)
    .where(and(eq(groups.id, id), isNull(groups.deletedAt)))
    .limit(1);

  if (!group) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const groupExpenses = await db
    .select()
    .from(expenses)
    .where(and(eq(expenses.groupId, id), isNull(expenses.deletedAt)));

  return NextResponse.json({ group, expenses: groupExpenses });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  if (!(await assertGroupMember(id, auth.appUser.id))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchGroupSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const [updated] = await db
    .update(groups)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(groups.id, id))
    .returning();

  return NextResponse.json({ group: updated });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await params;
  if (!(await assertGroupMember(id, auth.appUser.id))) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const [deleted] = await db
    .update(groups)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(eq(groups.id, id))
    .returning();

  return NextResponse.json({ group: deleted });
}
