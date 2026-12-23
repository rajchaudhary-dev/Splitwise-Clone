import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return {};
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  const out = {};
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const idx = trimmed.indexOf('=');
    if (idx > 0) {
      out[trimmed.slice(0, idx).trim()] = trimmed.slice(idx + 1).trim();
    }
  }
  return out;
}

const env = { ...loadEnvLocal(), ...process.env };
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

test('RLS: unauthenticated client cannot read groups, expenses, settlements, or activity', async (t) => {
  if (!url || !anonKey) {
    t.skip('Supabase env vars not configured');
    return;
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  for (const table of ['profiles', 'groups', 'group_members', 'invites', 'expenses', 'expense_splits', 'settlements', 'activity']) {
    const { data, error } = await client.from(table).select('*').limit(5);
    assert.equal(error, null, `Unexpected query error on ${table}: ${error?.message}`);
    assert.deepEqual(data, [], `Expected 0 rows for anon on ${table}`);
  }
});

test('RLS: unauthenticated client cannot execute mutating RPCs', async (t) => {
  if (!url || !anonKey) {
    t.skip('Supabase env vars not configured');
    return;
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: createErr } = await client.rpc('create_group_with_owner', { p_name: 'Hacked' });
  assert.ok(createErr, 'Expected anon create_group_with_owner to fail');

  const { error: joinErr } = await client.rpc('join_group_by_invite', { p_token: 'nonexistent' });
  assert.ok(joinErr, 'Expected anon join_group_by_invite to fail');

  const { error: delErr } = await client.rpc('delete_expense', {
    p_expense_id: '00000000-0000-0000-0000-000000000000',
  });
  assert.ok(delErr, 'Expected anon delete_expense to fail');

  const { error: delSetErr } = await client.rpc('delete_settlement', {
    p_settlement_id: '00000000-0000-0000-0000-000000000000',
  });
  assert.ok(delSetErr, 'Expected anon delete_settlement to fail');

  const { error: transferErr } = await client.rpc('transfer_group_ownership', {
    p_group_id: '00000000-0000-0000-0000-000000000000',
    p_new_owner_id: '00000000-0000-0000-0000-000000000001',
  });
  assert.ok(transferErr, 'Expected anon transfer_group_ownership to fail');

  const { error: leaveErr } = await client.rpc('leave_group', {
    p_group_id: '00000000-0000-0000-0000-000000000000',
  });
  assert.ok(leaveErr, 'Expected anon leave_group to fail');

  const { error: archiveErr } = await client.rpc('archive_group', {
    p_group_id: '00000000-0000-0000-0000-000000000000',
  });
  assert.ok(archiveErr, 'Expected anon archive_group to fail');

  const { error: renameErr } = await client.rpc('rename_group', {
    p_group_id: '00000000-0000-0000-0000-000000000000',
    p_name: 'Hacked',
  });
  assert.ok(renameErr, 'Expected anon rename_group to fail');
});

test('RLS: get_invite_preview rejects invalid token without leaking group data', async (t) => {
  if (!url || !anonKey) {
    t.skip('Supabase env vars not configured');
    return;
  }

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await client.rpc('get_invite_preview', {
    p_token: 'invalid-token-000000',
  });
  assert.equal(error, null);
  assert.equal(data.valid, false);
  assert.equal(data.reason, 'not_found');
});
