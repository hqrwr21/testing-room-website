import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  SPONSOR_CODE_ALPHABET,
  generateSponsorCode,
  isValidSponsorCode,
  normalizeSponsorCode,
} from '../lib/keys';

const AMBIGUOUS = ['0', 'O', '1', 'I', 'L', 'U'];

test('alphabet is Crockford without ambiguous characters', () => {
  assert.equal(SPONSOR_CODE_ALPHABET.length, 30);
  for (const glyph of AMBIGUOUS) {
    assert.equal(SPONSOR_CODE_ALPHABET.includes(glyph), false);
  }
});

test('generated codes are unique, shaped TR-XXXX-XXXX, and free of ambiguous glyphs', () => {
  const seen = new Set<string>();
  for (let i = 0; i < 2000; i += 1) {
    const code = generateSponsorCode();
    assert.equal(isValidSponsorCode(code), true);
    assert.match(code, /^TR-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/);
    for (const glyph of AMBIGUOUS) assert.equal(code.includes(glyph), false);
    seen.add(code);
  }
  assert.equal(seen.size, 2000);
});

test('normalization uppercases and trims; invalid shapes are rejected', () => {
  assert.equal(normalizeSponsorCode('  tr-9k4m-x7p2 '), 'TR-9K4M-X7P2');
  assert.equal(isValidSponsorCode('TR-9K4M-X7P2'), true);
  assert.equal(isValidSponsorCode('tr-9k4m-x7p2'), false);
  assert.equal(isValidSponsorCode('TR-9K4M-X7P0'), false);
  assert.equal(isValidSponsorCode('TR-IIII-AAAA'), false);
  assert.equal(isValidSponsorCode('TR-9K4M-X7P'), false);
  assert.equal(isValidSponsorCode('TR-9K4MX7P2'), false);
});

test('the SQL generator uses the same alphabet and check constraint', () => {
  const sql = readFileSync('supabase/migrations/20261214120000_init.sql', 'utf8');
  assert.ok(sql.includes(SPONSOR_CODE_ALPHABET));
  assert.match(
    sql,
    /CHECK \(code ~ '\^TR-\[23456789ABCDEFGHJKMNPQRSTVWXYZ\]\{4\}-\[23456789ABCDEFGHJKMNPQRSTVWXYZ\]\{4\}\$'\)/,
  );
  assert.match(sql, /gen_random_bytes/);
  assert.match(sql, /SET search_path = public, extensions/);
  assert.match(sql, /b < 240/);
});
