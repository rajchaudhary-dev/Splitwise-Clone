import { db } from './index';
import { categories, users, groups, groupMembers, expenses, expenseShares } from './schema';

async function seed() {
  console.log('Seeding categories...');
  await db
    .insert(categories)
    .values([
      { name: 'General', iconKey: 'receipt' },
      { name: 'Food & Drink', iconKey: 'utensils' },
      { name: 'Groceries', iconKey: 'shopping-cart' },
      { name: 'Home & Rent', iconKey: 'home' },
      { name: 'Utilities', iconKey: 'zap' },
      { name: 'Transport', iconKey: 'car' },
      { name: 'Entertainment', iconKey: 'film' },
    ])
    .onConflictDoNothing();

  console.log('Seeding demo users...');
  const [alex] = await db
    .insert(users)
    .values({
      firstName: 'Alex',
      lastName: 'Rivera',
      email: 'alex.demo@example.com',
      defaultCurrency: 'USD',
      status: 'active',
    })
    .onConflictDoNothing()
    .returning();

  const [sam] = await db
    .insert(users)
    .values({
      firstName: 'Sam',
      lastName: 'Patel',
      email: 'sam.demo@example.com',
      defaultCurrency: 'USD',
      status: 'active',
    })
    .onConflictDoNothing()
    .returning();

  if (alex && sam) {
    const [group] = await db
      .insert(groups)
      .values({
        name: 'Apartment 4B (Seed)',
        groupType: 'home',
        simplifyDebts: true,
        createdById: alex.id,
      })
      .returning();

    await db.insert(groupMembers).values([
      { groupId: group.id, userId: alex.id, role: 'admin' },
      { groupId: group.id, userId: sam.id, role: 'member' },
    ]);

    const [expense] = await db
      .insert(expenses)
      .values({
        groupId: group.id,
        description: 'Fiber Internet',
        costCents: 8000,
        currencyCode: 'USD',
        splitMethod: 'equal',
        createdById: alex.id,
        updatedById: alex.id,
      })
      .returning();

    await db.insert(expenseShares).values([
      { expenseId: expense.id, userId: alex.id, paidCents: 8000, owedCents: 4000 },
      { expenseId: expense.id, userId: sam.id, paidCents: 0, owedCents: 4000 },
    ]);
  }

  console.log('Seed complete.');
  process.exit(0);
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
