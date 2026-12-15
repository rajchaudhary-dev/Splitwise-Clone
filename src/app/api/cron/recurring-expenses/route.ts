import { NextResponse } from 'next/server';
import { and, eq, isNull, lte, ne } from 'drizzle-orm';
import { db } from '@/db';
import { activityLogs, expenseShares, expenses } from '@/db/schema';

function computeNextRepeat(current: Date, interval: string): Date {
  const next = new Date(current);
  if (interval === 'weekly') next.setUTCDate(next.getUTCDate() + 7);
  else if (interval === 'fortnightly') next.setUTCDate(next.getUTCDate() + 14);
  else if (interval === 'monthly') next.setUTCMonth(next.getUTCMonth() + 1);
  else if (interval === 'yearly') next.setUTCFullYear(next.getUTCFullYear() + 1);
  return next;
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const authHeader = req.headers.get('authorization');
  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const due = await db
    .select()
    .from(expenses)
    .where(
      and(
        isNull(expenses.deletedAt),
        ne(expenses.repeatInterval, 'none'),
        lte(expenses.nextRepeatAt, now)
      )
    )
    .limit(100);

  let cloned = 0;
  for (const exp of due) {
    const shares = await db
      .select()
      .from(expenseShares)
      .where(eq(expenseShares.expenseId, exp.id));

    await db.transaction(async (tx) => {
      const [newExp] = await tx
        .insert(expenses)
        .values({
          groupId: exp.groupId,
          description: exp.description,
          costCents: exp.costCents,
          currencyCode: exp.currencyCode,
          categoryId: exp.categoryId,
          expenseDate: now,
          notes: exp.notes,
          splitMethod: exp.splitMethod,
          isPayment: false,
          repeatInterval: 'none',
          createdById: exp.createdById,
          updatedById: exp.updatedById,
        })
        .returning();

      if (shares.length > 0) {
        await tx.insert(expenseShares).values(
          shares.map((s) => ({
            expenseId: newExp.id,
            userId: s.userId,
            paidCents: s.paidCents,
            owedCents: s.owedCents,
          }))
        );
      }

      await tx
        .update(expenses)
        .set({
          nextRepeatAt: computeNextRepeat(exp.nextRepeatAt ?? now, exp.repeatInterval),
          updatedAt: now,
        })
        .where(eq(expenses.id, exp.id));

      await tx.insert(activityLogs).values({
        actorId: exp.createdById,
        groupId: exp.groupId,
        expenseId: newExp.id,
        action: 'expense_created',
        metadata: { recurringFrom: exp.id },
      });
    });

    cloned++;
  }

  return NextResponse.json({ processed: cloned });
}
