import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { activityLogs, expenseShares, expenses, groupMembers } from '@/db/schema';
import { computeSplitShares } from '@/lib/ledger';
import { requireAppUser } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/rate-limit';

const createExpenseSchema = z.object({
  groupId: z.string().uuid().nullable().default(null),
  description: z.string().trim().min(1).max(200),
  costCents: z.number().int().positive(),
  currencyCode: z.string().length(3).default('USD'),
  categoryId: z.string().uuid().nullable().default(null),
  expenseDate: z.string().optional(),
  notes: z.string().max(2000).default(''),
  splitMethod: z.enum(['equal', 'exact', 'percent', 'shares', 'adjustment']),
  repeatInterval: z.enum(['none', 'weekly', 'fortnightly', 'monthly', 'yearly']).default('none'),
  idempotencyKey: z.string().min(8).max(128).optional(),
  payers: z.array(z.object({ userId: z.string().uuid(), paidCents: z.number().int().nonnegative() })).min(1),
  participants: z.array(z.object({ userId: z.string().uuid(), value: z.number().optional() })).min(1),
});

export async function GET(req: Request) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { searchParams } = new URL(req.url);
  const groupId = searchParams.get('groupId');

  const userShares = await db
    .select({ expenseId: expenseShares.expenseId })
    .from(expenseShares)
    .where(eq(expenseShares.userId, auth.appUser.id));

  if (userShares.length === 0) return NextResponse.json({ expenses: [] });

  const conditions = [
    inArray(
      expenses.id,
      userShares.map((s) => s.expenseId)
    ),
    isNull(expenses.deletedAt),
  ];
  if (groupId) conditions.push(eq(expenses.groupId, groupId));

  const rows = await db
    .select()
    .from(expenses)
    .where(and(...conditions))
    .orderBy(desc(expenses.expenseDate))
    .limit(100);

  return NextResponse.json({ expenses: rows });
}

export async function POST(req: Request) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if (!checkRateLimit(`expense:${auth.appUser.id}`, 60, 60_000).allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }

  const body = await req.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;

  if (data.groupId) {
    const [member] = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, data.groupId), eq(groupMembers.userId, auth.appUser.id)))
      .limit(1);
    if (!member) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const computed = computeSplitShares({
    costCents: data.costCents,
    payers: data.payers,
    participants: data.participants,
    method: data.splitMethod,
  });

  if (!computed.ok) {
    return NextResponse.json({ error: computed.error }, { status: 422 });
  }

  const created = await db.transaction(async (tx) => {
    const [expense] = await tx
      .insert(expenses)
      .values({
        groupId: data.groupId,
        description: data.description,
        costCents: data.costCents,
        currencyCode: data.currencyCode.toUpperCase(),
        categoryId: data.categoryId,
        expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
        notes: data.notes,
        splitMethod: data.splitMethod,
        isPayment: false,
        repeatInterval: data.repeatInterval,
        idempotencyKey: data.idempotencyKey ?? null,
        createdById: auth.appUser.id,
        updatedById: auth.appUser.id,
      })
      .returning();

    await tx.insert(expenseShares).values(
      computed.shares.map((s) => ({
        expenseId: expense.id,
        userId: s.userId,
        paidCents: s.paidCents,
        owedCents: s.owedCents,
      }))
    );

    await tx.insert(activityLogs).values({
      actorId: auth.appUser.id,
      groupId: data.groupId,
      expenseId: expense.id,
      action: 'expense_created',
      metadata: { description: expense.description, costCents: expense.costCents },
    });

    return expense;
  });

  return NextResponse.json({ expense: created }, { status: 201 });
}
