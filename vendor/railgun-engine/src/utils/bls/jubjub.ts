// ABOUTME: Jubjub (a = -1 twisted Edwards over BLS12-381 Fr) arithmetic and circomlib-format point packing.
// ABOUTME: Port of armada-circuits bls/js/edwards.js; replaces circomlibjs babyjub on the BLS12-381 demo branch.
import { BLS12_381_FR, invMod, mod, sqrtMod } from './fields';

export type Point = [bigint, bigint];

const P = BLS12_381_FR;
const A = P - 1n;
export const JUBJUB_D = 19257038036680949359750312669786877991949435402254120286184196891950884077233n;
/** Prime subgroup order (cofactor 8). */
export const JUBJUB_ORDER = 6554484396890773809930967563523245729705921265872317281365359162392183254199n;
/** 8 * the @noble/curves jubjub base point: generator of the prime-order subgroup. */
export const JUBJUB_BASE8: Point = [
  52363696936650001301287582521711853146588465673974699354184720335305084401224n,
  12024993157431732930272824407495979791132374572895036891122288541794509830761n,
];
export const JUBJUB_IDENTITY: Point = [0n, 1n];

export function inCurve([x, y]: Point): boolean {
  if (x < 0n || x >= P || y < 0n || y >= P) return false;
  const x2 = (x * x) % P;
  const y2 = (y * y) % P;
  return mod(A * x2 + y2 - 1n - ((JUBJUB_D * x2) % P) * y2, P) === 0n;
}

export function addPoint([x1, y1]: Point, [x2, y2]: Point): Point {
  const t = (((((JUBJUB_D * x1) % P) * ((x2 * y1) % P)) % P) * y2) % P;
  return [mod((x1 * y2 + y1 * x2) * invMod(1n + t, P), P), mod((y1 * y2 - A * x1 * x2) * invMod(mod(1n - t, P), P), P)];
}

/** k * pt for k >= 0 (not reduced mod the order). */
export function mulPointEscalar(pt: Point, k: bigint): Point {
  if (k < 0n) throw new Error('negative scalar');
  let acc = JUBJUB_IDENTITY;
  let q = pt;
  let e = k;
  while (e > 0n) {
    if (e & 1n) acc = addPoint(acc, q);
    q = addPoint(q, q);
    e >>= 1n;
  }
  return acc;
}

export function inSubgroup(pt: Point): boolean {
  if (!inCurve(pt)) return false;
  const r = mulPointEscalar(pt, JUBJUB_ORDER);
  return r[0] === 0n && r[1] === 1n;
}

/** 32 bytes: y little-endian, top bit set when x > (p-1)/2 (circomlib packPoint format). */
export function packPoint([x, y]: Point): Buffer {
  const out = Buffer.alloc(32);
  let v = y;
  for (let i = 0; i < 32; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  if (x > (P - 1n) / 2n) out[31] |= 0x80;
  return out;
}

/** Inverse of packPoint; null when the encoding is not a curve point. */
export function unpackPoint(bytes: Uint8Array): Point | null {
  if (bytes.length !== 32) return null;
  const b = Uint8Array.from(bytes);
  const negative = (b[31] & 0x80) !== 0;
  b[31] &= 0x7f;
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(b[i]);
  if (y >= P) return null;
  const y2 = (y * y) % P;
  const den = mod(A - JUBJUB_D * y2, P);
  if (den === 0n) return null;
  const root = sqrtMod(mod((1n - y2) * invMod(den, P), P), P);
  if (root === null || (root === 0n && negative)) return null;
  return [negative ? mod(P - root, P) : root, y];
}
