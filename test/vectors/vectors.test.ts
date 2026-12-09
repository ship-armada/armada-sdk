// ABOUTME: Sanity test for the differential vectors — asserts every fixture is present, parses, and carries the
// ABOUTME: BLS12-381 provenance stamp (regenerated from the armada-circuits reference by scripts/regen-bls-vectors.mjs).

import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));

const EXPECTED = [
  'keyset-vectors.json',
  'poseidon-vectors.json',
  'npk-vectors.json',
  'commitment-vectors.json',
  'nullifier-vectors.json',
  'eddsa-spend-auth-vectors.json',
  'boundparams-hash-vectors.json',
  'merkle-vectors.json',
  'note-ciphertext-vectors.json',
  'transaction-struct-vectors.json',
];

describe('Phase 0 differential vectors', () => {
  const files = readdirSync(HERE).filter((f) => f.endsWith('.json'));

  it('has all expected fixture files', () => {
    for (const name of EXPECTED) expect(files).toContain(name);
  });

  for (const name of EXPECTED) {
    it(`${name} parses and is stamped as BLS12-381 reference output`, () => {
      const parsed = JSON.parse(readFileSync(join(HERE, name), 'utf8'));
      expect(parsed.curve).toBe('bls12381');
      expect(parsed.generatedBy).toMatch(/armada-circuits bls\/js/);
    });
  }
});
