// ABOUTME: Tests for spending-public-key validation on the BLS12-381 demo branch (Jubjub): accepts derived keys,
// ABOUTME: rejects identity, zero, off-curve and non-subgroup points.

import { describe, it, expect } from 'vitest';
import { assertValidBabyJubjubPublicKey } from './keys-validate';
import { deriveKeyset } from './derive';
import { InvalidKeyMaterialError } from '../errors';

const R = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

describe('assertValidBabyJubjubPublicKey (Jubjub, BLS12-381 demo branch)', () => {
  // WHY: a key the SDK derives must always pass its own validation, or no wallet could load.
  it('accepts a derived spending public key', async () => {
    const ks = await deriveKeyset(new Uint8Array(32).fill(0x22));
    expect(() => assertValidBabyJubjubPublicKey(ks.spendingPublicKey)).not.toThrow();
  });

  // WHY: the identity and the zero point would give a master public key nobody can sign for.
  it('rejects the identity and the zero point', () => {
    expect(() => assertValidBabyJubjubPublicKey([0n, 1n])).toThrow(InvalidKeyMaterialError);
    expect(() => assertValidBabyJubjubPublicKey([0n, 0n])).toThrow(InvalidKeyMaterialError);
  });

  // WHY: an off-curve point must never reach address derivation.
  it('rejects an off-curve point', async () => {
    const ks = await deriveKeyset(new Uint8Array(32).fill(0x22));
    const [x, y] = ks.spendingPublicKey;
    expect(() => assertValidBabyJubjubPublicKey([x, (y + 1n) % R])).toThrow(/not on the Jubjub curve/);
  });

  // WHY: Jubjub has cofactor 8. (0, -1) is on the curve with order 2; accepting it (or a key with such a
  // component) would yield a silently wrong master public key / 0zk address.
  it('rejects a small-order point outside the prime-order subgroup', () => {
    expect(() => assertValidBabyJubjubPublicKey([0n, R - 1n])).toThrow(/prime-order subgroup/);
  });
});
