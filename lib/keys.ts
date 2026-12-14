import { randomBytes } from 'crypto';

/**
 * Crockford base32 with ambiguous glyphs removed.
 * Standard Crockford already omits I, L, O, and U. This alphabet also omits 0 and 1.
 * Must stay identical to generate_sponsor_code() in the SQL migration.
 */
export const SPONSOR_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

const CODE_RE =
  /^TR-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}-[23456789ABCDEFGHJKMNPQRSTVWXYZ]{4}$/;

export function isValidSponsorCode(code: string): boolean {
  return CODE_RE.test(code);
}

export function normalizeSponsorCode(input: string): string {
  return input.trim().toUpperCase();
}

function randomAlphabetIndex(): number {
  // 256 % 30 = 16, so values 240..255 would bias the low indexes. Discard them.
  const limit = 256 - (256 % SPONSOR_CODE_ALPHABET.length);
  while (true) {
    const value = randomBytes(1)[0]!;
    if (value < limit) return value % SPONSOR_CODE_ALPHABET.length;
  }
}

/** Cryptographic TR-XXXX-XXXX code. The database function is what inserts use. */
export function generateSponsorCode(): string {
  let left = '';
  let right = '';
  for (let i = 0; i < 4; i += 1) {
    left += SPONSOR_CODE_ALPHABET[randomAlphabetIndex()];
    right += SPONSOR_CODE_ALPHABET[randomAlphabetIndex()];
  }
  return `TR-${left}-${right}`;
}
