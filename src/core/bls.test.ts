// ABOUTME: Tests for the vendored BLS12-381 primitives exposed through core (BLS12-381 demo branch, armada-poc#674):
// ABOUTME: pinned Poseidon parameters, reduction semantics, Jubjub point packing, and EdDSA tamper rejection.

import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { poseidon, SpendingCurve, signEDDSA, verifyEDDSA, getPublicSpendingKey, jubjubInSubgroup } from './index';

const R = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

describe('BLS12-381 primitives via core', () => {
  // WHY: the parameter file is a verbatim copy of armada-circuits bls/params/poseidon-bls12-381.json; any edit
  // would make the SDK's hashes diverge from the circuits and the contracts.
  it('Poseidon parameters match the armada-circuits copy (sha256 pinned)', () => {
    const file = readFileSync(
      fileURLToPath(new URL('../../vendor/railgun-engine/src/utils/bls/poseidon-bls12-381.json', import.meta.url)),
    );
    expect(createHash('sha256').update(file).digest('hex')).toBe(
      '12d3ba86fd939605e0e81bbbb4e8039ee491bf25beb6f71524a4636c01c50c6a',
    );
  });

  // WHY: the engine passes raw 256-bit values (e.g. the viewing private key) to poseidon; like the BN254
  // implementations it replaced, the wrapper reduces them mod r first.
  it('poseidon reduces inputs mod r and matches the reference vector', () => {
    expect(poseidon([1n, 2n])).toBe(18456658763349757341014058622209659766100673761449600566550821987295786346378n);
    expect(poseidon([R + 1n, 2n])).toBe(poseidon([1n, 2n]));
  });

  // WHY: shareable viewing keys carry the spending key packed; packing must round-trip and reject non-points.
  it('Jubjub packPoint / unpackPoint round-trip and reject a non-point', () => {
    const pub = getPublicSpendingKey(new Uint8Array(32).fill(7));
    expect(jubjubInSubgroup(pub)).toBe(true);
    const packed = SpendingCurve.packPoint(pub);
    expect(packed).toHaveLength(32);
    expect(SpendingCurve.unpackPoint(packed)).toEqual(pub);
    const bad = Buffer.alloc(32, 0xff);
    bad[31] = 0x7f; // y = 2^255 - 1 >= r
    expect(SpendingCurve.unpackPoint(bad)).toBeNull();
  });

  // WHY: spend authorization — a signature must verify only for its own message and key, and S >= order
  // (malleated) must be rejected.
  it('EdDSA verifies its own signature and rejects tampering', () => {
    const prv = new Uint8Array(32).fill(9);
    const pub = getPublicSpendingKey(prv);
    const msg = 123456789n;
    const sig = signEDDSA(prv, msg);
    expect(verifyEDDSA(msg, sig, pub)).toBe(true);
    expect(verifyEDDSA(msg + 1n, sig, pub)).toBe(false);
    expect(verifyEDDSA(msg, { ...sig, S: sig.S + 6554484396890773809930967563523245729705921265872317281365359162392183254199n }, pub)).toBe(false);
    expect(verifyEDDSA(msg, sig, getPublicSpendingKey(new Uint8Array(32).fill(10)))).toBe(false);
  });
});
