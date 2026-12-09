// BLS12-381 demo branch (armada-poc#674): Poseidon over the BLS12-381 scalar field (utils/bls/poseidon.ts)
// replaces poseidon-hash-wasm / circomlibjs. Inputs are reduced mod r first, matching the reduction the
// BN254 wasm/circomlibjs implementations applied, so callers' semantics are unchanged.
import { ByteLength, ByteUtils } from './bytes';
import { BLS12_381_FR, mod } from './bls/fields';
import { poseidonBls } from './bls/poseidon';

/** Kept for API compatibility: the TypeScript implementation needs no initialisation. */
export const initPoseidonPromise: Promise<void> = Promise.resolve();

export const poseidon = (args: Array<bigint>): bigint => poseidonBls(args.map((x) => mod(x, BLS12_381_FR)));

export const poseidonHex = (args: Array<string>): string =>
  ByteUtils.nToHex(poseidon(args.map((x) => ByteUtils.hexToBigInt(x))), ByteLength.UINT_256);
