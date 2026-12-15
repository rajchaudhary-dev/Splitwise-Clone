'use client';

import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Edit2,
  HandCoins,
  MessageSquare,
  Receipt,
  Repeat,
  Trash2,
} from 'lucide-react';
import { formatCents } from '@/lib/ledger';
import { useStore, userDisplayName } from '@/lib/store';
import type { Expense } from '@/lib/types';
import { Button } from './ui/Button';
import { ExpenseModal } from './ExpenseModal';

export function ExpenseRow({ expense }: { expense: Expense }) {
  const {
    state,
    currentUser,
    getUserById,
    deleteExpense,
    restoreExpense,
    addComment,
    deleteComment,
    pushToast,
  } = useStore();

  const [expanded, setExpanded] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [commentText, setCommentText] = useState('');

  const myShare = expense.shares.find((s) => s.userId === currentUser?.id);
  const myNet = myShare ? myShare.paidCents - myShare.owedCents : 0;
  const payers = expense.shares.filter((s) => s.paidCents > 0);
  const payerSummary =
    payers.length === 1
      ? `${payers[0].userId === currentUser?.id ? 'You' : userDisplayName(getUserById(payers[0].userId))} paid ${formatCents(payers[0].paidCents, expense.currencyCode)}`
      : `${payers.length} people paid ${formatCents(expense.costCents, expense.currencyCode)}`;

  const category = state.categories.find((c) => c.id === expense.categoryId);
  const comments = state.comments.filter((c) => c.expenseId === expense.id && !c.deletedAt);

  const handleDelete = () => {
    deleteExpense(expense.id);
    pushToast({
      variant: 'info',
      message: `Deleted "${expense.description}".`,
      undoLabel: 'Undo',
      onUndo: () => restoreExpense(expense.id),
    });
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addComment(expense.id, commentText);
    if (res.ok) setCommentText('');
  };

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((v) => !v)}
        className="w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        <div className="w-11 shrink-0 text-center rounded-sm bg-surface-subtle py-1">
          <span className="block text-xs font-medium text-text-muted uppercase">
            {expense.expenseDate.slice(5, 7)}/{expense.expenseDate.slice(8, 10)}
          </span>
        </div>

        <div className="w-8 h-8 rounded-sm bg-surface-subtle text-text-muted flex items-center justify-center shrink-0">
          {expense.isPayment ? (
            <HandCoins className="w-4 h-4 text-success" aria-hidden="true" />
          ) : (
            <Receipt className="w-4 h-4" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-text truncate">{expense.description}</span>
            {expense.repeatInterval !== 'none' && (
              <Repeat className="w-3.5 h-3.5 text-text-muted shrink-0" aria-label="Recurring" />
            )}
            {comments.length > 0 && (
              <span className="inline-flex items-center gap-0.5 text-xs text-text-muted shrink-0">
                <MessageSquare className="w-3 h-3" aria-hidden="true" />
                {comments.length}
              </span>
            )}
          </div>
          <p className="text-xs text-text-muted truncate">
            {payerSummary} · {category?.name ?? 'General'}
          </p>
        </div>

        <div className="text-right shrink-0">
          {myNet === 0 ? (
            <span className="text-xs text-text-muted">Not involved</span>
          ) : myNet > 0 ? (
            <>
              <span className="block text-xs text-text-muted">you lent</span>
              <span className="font-mono text-sm font-semibold text-success tabular-nums">
                {formatCents(myNet, expense.currencyCode)}
              </span>
            </>
          ) : (
            <>
              <span className="block text-xs text-text-muted">you owe</span>
              <span className="font-mono text-sm font-semibold text-danger tabular-nums">
                {formatCents(Math.abs(myNet), expense.currencyCode)}
              </span>
            </>
          )}
        </div>

        {expanded ? (
          <ChevronUp className="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-text-muted shrink-0" aria-hidden="true" />
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-2 bg-surface/60 border-t border-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-text-muted">
              Total: <span className="font-mono font-semibold text-text">{formatCents(expense.costCents, expense.currencyCode)}</span>
              {' · '}Split: <span className="capitalize">{expense.splitMethod}</span>
              {expense.notes && <span> · Note: {expense.notes}</span>}
            </div>
            <div className="flex items-center gap-2">
              {!expense.isPayment && (
                <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
                  <Edit2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit
                </Button>
              )}
              <Button size="sm" variant="danger" onClick={handleDelete}>
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Delete
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {expense.shares.map((s) => {
              const u = getUserById(s.userId);
              return (
                <div key={s.userId} className="flex items-center justify-between px-2.5 py-1.5 rounded-sm bg-bg border border-border">
                  <span className="font-medium text-text">{userDisplayName(u)}</span>
                  <span className="font-mono text-text-muted">
                    paid {formatCents(s.paidCents, expense.currencyCode)} · owes {formatCents(s.owedCents, expense.currencyCode)}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Comments */}
          <div className="space-y-2 pt-1">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-text-muted">Comments</h4>
            {comments.map((c) => (
              <div key={c.id} className="flex items-start justify-between gap-2 px-3 py-2 rounded-sm bg-bg border border-border text-xs">
                <div>
                  <span className="font-semibold text-text">{userDisplayName(getUserById(c.userId))}: </span>
                  <span className="text-text">{c.content}</span>
                </div>
                {c.userId === currentUser?.id && (
                  <button
                    type="button"
                    onClick={() => deleteComment(c.id)}
                    className="text-text-muted hover:text-danger shrink-0"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
            <form onSubmit={handleAddComment} className="flex gap-2">
              <input
                type="text"
                placeholder="Add a comment..."
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                aria-label="Add a comment"
                className="flex-1 h-8 px-2.5 bg-bg border border-border-input rounded-sm text-xs text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
              <Button size="sm" type="submit" variant="secondary">
                Post
              </Button>
            </form>
          </div>
        </div>
      )}

      {editOpen && (
        <ExpenseModal
          open={editOpen}
          onClose={() => setEditOpen(false)}
          existingExpense={expense}
        />
      )}
    </div>
  );
}
