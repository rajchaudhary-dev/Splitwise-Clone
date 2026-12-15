import { NextResponse } from 'next/server';
import { z } from 'zod';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { activityLogs, expenseShares, expenses, groupMembers } from '@/db/schema';
import { requireAppUser } from '@/lib/supabase/server';

const settlementSchema = z.object({
  groupId: z.string().uuid().nullable().default(null),
  payerId: z.string().uuid(),
  recipientId: z.string().uuid(),
  amountCents: z.number().int().positive(),
  currencyCode: z.string().length(3).default('USD'),
  expenseDate: z.string().optional(),
  notes: z.string().max(1000).default(''),
  idempotencyKey: z.string().min(8).max(128).optional(),
});

export async function POST(req: Request) {
  const auth = await requireAppUser();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await req.json().catch(() => null);
  const parsed = settlementSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input' }, { status: 400 });
  }

  const data = parsed.data;
  if (data.payerId === data.recipientId) {
    return NextResponse.json({ error: 'Payer and recipient must differ.' }, { status: 422 });
  }

  if (data.groupId) {
    const [member] = await db
      .select()
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, data.groupId), eq(groupMembers.userId, auth.appUser.id)))
      .limit(1);
    if (!member) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  } else if (auth.appUser.id !== data.payerId && auth.appUser.id !== data.recipientId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const settlement = await db.transaction(async (tx) => {
    const [exp] = await tx
      .insert(expenses)
      .values({
        groupId: data.groupId,
        description: 'Settlement payment',
        costCents: data.amountCents,
        currencyCode: data.currencyCode.toUpperCase(),
        expenseDate: data.expenseDate ? new Date(data.expenseDate) : new Date(),
        notes: data.notes,
        splitMethod: 'settlement',
        isPayment: true,
        idempotencyKey: data.idempotencyKey ?? null,
        createdById: auth.appUser.id,
        updatedById: auth.appUser.id,
      })
      .returning();

    await tx.insert(expenseShares).values([
      { expenseId: exp.id, userId: data.payerId, paidCents: data.amountCents, owedCents: 0 },
      { expenseId: exp.id, userId: data.recipientId, paidCents: 0, owedCents: data.amountCents },
    ]);

    await tx.insert(activityLogs).values({
      actorId: auth.appUser.id,
      groupId: data.groupId,
      expenseId: exp.id,
      action: 'payment_recorded',
      metadata: { amountCents: data.amountCents, currencyCode: data.currencyCode },
    });

    return exp;
  });

  return NextResponse.json({ settlement }, { status: 201 });
}
