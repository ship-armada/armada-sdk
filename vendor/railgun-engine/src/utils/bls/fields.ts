// ABOUTME: BLS12-381 scalar-field constant and modular helpers (inverse, square root) for the BLS12-381 demo primitives.
// ABOUTME: Port of armada-circuits bls/js/fields.js (feature/bls12-381); see docs/BLS_PRIMITIVES.md there.

/** Order of the BLS12-381 scalar field (the circuit field). */
export const BLS12_381_FR = 52435875175126190479447740508185965837690552500527637822603658699938581184513n;

export function mod(a: bigint, p: bigint): bigint {
  const r = a % p;
  return r < 0n ? r + p : r;
}

export function powMod(base: bigint, exp: bigint, p: bigint): bigint {
  let result = 1n;
  let b = mod(base, p);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % p;
    b = (b * b) % p;
    e >>= 1n;
  }
  return result;
}

export function invMod(a: bigint, p: bigint): bigint {
  if (mod(a, p) === 0n) throw new Error('inverse of zero');
  return powMod(a, p - 2n, p);
}

/** Tonelli-Shanks square root returning the root <= (p-1)/2, or null for a non-square. */
export function sqrtMod(a: bigint, p: bigint): bigint | null {
  a = mod(a, p);
  if (a === 0n) return 0n;
  if (powMod(a, (p - 1n) / 2n, p) !== 1n) return null;
  let q = p - 1n;
  let s = 0n;
  while ((q & 1n) === 0n) {
    q >>= 1n;
    s += 1n;
  }
  let z = 2n;
  while (powMod(z, (p - 1n) / 2n, p) !== p - 1n) z += 1n;
  let m = s;
  let c = powMod(z, q, p);
  let t = powMod(a, q, p);
  let r = powMod(a, (q + 1n) / 2n, p);
  while (t !== 1n) {
    let i = 0n;
    let t2 = t;
    while (t2 !== 1n) {
      t2 = (t2 * t2) % p;
      i += 1n;
    }
    const b = powMod(c, 1n << (m - i - 1n), p);
    m = i;
    c = (b * b) % p;
    t = (t * c) % p;
    r = (r * b) % p;
  }
  return r <= (p - 1n) / 2n ? r : p - r;
}
