// ABOUTME: EdDSA-Poseidon over Jubjub (circomlibjs semantics, BLAKE2b-512 key expansion and nonce) for spend authorization.
// ABOUTME: Port of armada-circuits bls/js/eddsa.js; same Signature shape ({ R8, S }) as circomlibjs.
import { blake2b } from '@noble/hashes/blake2b';
import { BLS12_381_FR } from './fields';
import { JUBJUB_BASE8, JUBJUB_ORDER, Point, addPoint, inCurve, mulPointEscalar } from './jubjub';
import { poseidonBls } from './poseidon';

export type Signature = { R8: Point; S: bigint };

const leToBigInt = (bytes: Uint8Array): bigint => {
  let v = 0n;
  for (let i = bytes.length - 1; i >= 0; i--) v = (v << 8n) | BigInt(bytes[i]);
  return v;
};
const bigIntToLe32 = (value: bigint): Uint8Array => {
  const out = new Uint8Array(32);
  let v = value;
  for (let i = 0; i < 32; i++) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  return out;
};
const h512 = (bytes: Uint8Array): Uint8Array => blake2b(bytes, { dkLen: 64 });

function expand(prv: Uint8Array): { s: bigint; prefix: Uint8Array } {
  const h = h512(Uint8Array.from(prv));
  const sBuff = h.slice(0, 32);
  sBuff[0] &= 0xf8;
  sBuff[31] &= 0x7f;
  sBuff[31] |= 0x40;
  return { s: leToBigInt(sBuff), prefix: h.slice(32, 64) };
}

/** Public key A = (s >> 3) * Base8. */
export function prv2pub(prv: Uint8Array): Point {
  return mulPointEscalar(JUBJUB_BASE8, expand(prv).s >> 3n);
}

/** Deterministic signature over one canonical field element. */
export function signPoseidon(prv: Uint8Array, msg: bigint): Signature {
  if (msg < 0n || msg >= BLS12_381_FR) throw new Error('message is not a canonical field element');
  const { s, prefix } = expand(prv);
  const A = mulPointEscalar(JUBJUB_BASE8, s >> 3n);
  const composed = new Uint8Array(64);
  composed.set(prefix, 0);
  composed.set(bigIntToLe32(msg), 32);
  const r = leToBigInt(h512(composed)) % JUBJUB_ORDER;
  const R8 = mulPointEscalar(JUBJUB_BASE8, r);
  const hm = poseidonBls([R8[0], R8[1], A[0], A[1], msg]);
  return { R8, S: (r + hm * s) % JUBJUB_ORDER };
}

/** Checks S < order, R8 and A on the curve, and S*Base8 == R8 + (8*hm)*A. */
export function verifyPoseidon(msg: bigint, sig: Signature, A: Point): boolean {
  if (!sig || !Array.isArray(sig.R8) || sig.R8.length !== 2 || typeof sig.S !== 'bigint') return false;
  if (!Array.isArray(A) || A.length !== 2) return false;
  if (!inCurve(sig.R8) || !inCurve(A)) return false;
  if (sig.S < 0n || sig.S >= JUBJUB_ORDER || msg < 0n || msg >= BLS12_381_FR) return false;
  const hm = poseidonBls([sig.R8[0], sig.R8[1], A[0], A[1], msg]);
  const left = mulPointEscalar(JUBJUB_BASE8, sig.S);
  const right = addPoint(sig.R8, mulPointEscalar(A, hm * 8n));
  return left[0] === right[0] && left[1] === right[1];
}
