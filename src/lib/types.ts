import type { SplitMethod } from './ledger';

export type UserStatus = 'active' | 'invited';
export type GroupType = 'home' | 'trip' | 'couple' | 'other';
export type RepeatInterval = 'none' | 'weekly' | 'fortnightly' | 'monthly' | 'yearly';

export interface EmailNotifications {
  expenseAdded: boolean;
  expenseEdited: boolean;
  commentAdded: boolean;
  weeklySummary: boolean;
}

export interface User {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  avatarUrl?: string;
  defaultCurrency: string;
  status: UserStatus;
  emailNotifications: EmailNotifications;
}

export interface Friendship {
  id: string;
  userAId: string;
  userBId: string;
  invitedById: string;
  status: 'pending' | 'accepted' | 'removed';
  createdAt: string;
}

export interface Group {
  id: string;
  name: string;
  groupType: GroupType;
  simplifyDebts: boolean;
  memberIds: string[];
  createdById: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  iconKey: string;
}

export interface ExpenseShare {
  userId: string;
  paidCents: number;
  owedCents: number;
}

export interface Expense {
  id: string;
  groupId: string | null;
  description: string;
  costCents: number;
  currencyCode: string;
  categoryId: string;
  expenseDate: string; // YYYY-MM-DD
  notes: string;
  splitMethod: SplitMethod;
  isPayment: boolean;
  repeatInterval: RepeatInterval;
  shares: ExpenseShare[];
  createdById: string;
  updatedById: string;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Comment {
  id: string;
  expenseId: string;
  userId: string;
  content: string;
  deletedAt: string | null;
  createdAt: string;
}

export type ActivityAction =
  | 'group_created'
  | 'group_updated'
  | 'group_deleted'
  | 'expense_created'
  | 'expense_updated'
  | 'expense_deleted'
  | 'expense_restored'
  | 'payment_recorded'
  | 'comment_added'
  | 'friend_invited';

export interface ActivityLog {
  id: string;
  actorId: string;
  groupId: string | null;
  expenseId: string | null;
  action: ActivityAction;
  summary: string;
  createdAt: string;
}

export interface AppState {
  currentUserId: string | null;
  users: User[];
  friendships: Friendship[];
  groups: Group[];
  categories: Category[];
  expenses: Expense[];
  comments: Comment[];
  activityLogs: ActivityLog[];
}
