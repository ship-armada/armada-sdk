// ABOUTME: Poseidon over the BLS12-381 scalar field with circomlib sponge semantics (state [0, ...inputs], output state[0]).
// ABOUTME: Parameters: armada-circuits bls/params/poseidon-bls12-381.json (copied verbatim; sha256 pinned in tests).
import params from './poseidon-bls12-381.json';
import { BLS12_381_FR } from './fields';

type Width = { C: bigint[]; M: bigint[][] };
const cache = new Map<number, Width>();
const widths = params.widths as Record<string, { R_P: number; C: string[]; M: string[][] }>;

function widthParams(t: number): Width {
  let w = cache.get(t);
  if (!w) {
    const raw = widths[String(t)];
    if (!raw) throw new Error(`Poseidon: unsupported width ${t}`);
    w = { C: raw.C.map(BigInt), M: raw.M.map((row) => row.map(BigInt)) };
    cache.set(t, w);
  }
  return w;
}

const pow5 = (x: bigint, p: bigint): bigint => {
  const x2 = (x * x) % p;
  return (((x2 * x2) % p) * x) % p;
};

/** Poseidon(inputs) for 1..16 canonical inputs (0 <= x < r). Non-canonical inputs throw. */
export function poseidonBls(inputs: bigint[]): bigint {
  if (inputs.length < 1 || inputs.length > 16) throw new Error('Poseidon takes 1..16 inputs');
  const p = BLS12_381_FR;
  for (const x of inputs) if (x < 0n || x >= p) throw new Error('Poseidon input is not a canonical field element');
  const t = inputs.length + 1;
  const { C, M } = widthParams(t);
  const RF = params.R_F;
  const RP = C.length / t - RF;
  let s = [0n, ...inputs];
  for (let r = 0; r < RF + RP; r++) {
    s = s.map((v, i) => (v + C[r * t + i]) % p);
    if (r < RF / 2 || r >= RF / 2 + RP) s = s.map((v) => pow5(v, p));
    else s[0] = pow5(s[0], p);
    s = M.map((row) => row.reduce((acc, m, j) => (acc + m * s[j]) % p, 0n));
  }
  return s[0];
}
