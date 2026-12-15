import { NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { expenseShares, expenses, users } from '@/db/schema';
import { requireAppUser } from '@/lib/supabase/server';

const patchAccountSchema = z.object({
  firstName: z.string().trim().min(1).max(80).optional(),
  lastName: z.string().trim().max(80).optional(),
  defaultCurrency: z.string().length(3).optional(),
  emailNotifications: z
    .object({
      expense_added: z.boolean(),
      expense_edited: z.boolean(),
      comment_added: z.boolean(),
      weekly_summary: z.boolean(),
    })
    .optional(),
});

export async function GET() {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ user: auth.appUser });
}

export async function PATCH(req: Request) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await req.json().catch(() => null);
  const parsed = patchAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const [updated] = await db
    .update(users)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(users.id, auth.appUser.id))
    .returning();

  return NextResponse.json({ user: updated });
}

export async function DELETE() {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  // Verify user has no unsettled non-zero balances
  const rows = await db
    .select({
      currency: expenses.currencyCode,
      net: sql<number>`sum(${expenseShares.paidCents} - ${expenseShares.owedCents})`,
    })
    .from(expenseShares)
    .innerJoin(expenses, eq(expenses.id, expenseShares.expenseId))
    .where(sql`${expenseShares.userId} = ${auth.appUser.id} AND ${expenses.deletedAt} IS NULL`)
    .groupBy(expenses.currencyCode);

  const hasNonZero = rows.some((r) => Number(r.net) !== 0);
  if (hasNonZero) {
    return NextResponse.json(
      { error: 'Settle all open balances before deleting your account.' },
      { status: 409 }
    );
  }

  // Anonymize user row to preserve ledger integrity for other group members
  await db
    .update(users)
    .set({
      authUserId: null,
      firstName: 'Deleted',
      lastName: 'User',
      email: `deleted-${auth.appUser.id}@anonymized.local`,
      avatarUrl: null,
      updatedAt: new Date(),
    })
    .where(eq(users.id, auth.appUser.id));

  return NextResponse.json({ ok: true });
}
