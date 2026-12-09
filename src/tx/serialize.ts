// ABOUTME: transact() calldata serializer (SPEC §4.6) — the inverse of decodeTransact. Encodes proved
// ABOUTME: Transaction structs (SnarkProof in the pool's EIP-2537 BLS12-381 layout) into transact() calldata.

import { Interface } from 'ethers';
import { TRANSACT_ABI } from './decode';
import type { TransactCalldata } from './index';
import type { Groth16Proof } from '../prover/index';
import type { CommitmentCiphertextV2 } from '../sync/index';

const iface = new Interface(TRANSACT_ABI as unknown as string[]);

const b32 = (n: bigint): string => `0x${n.toString(16).padStart(64, '0')}`;
const hx = (s: string): string => (s.startsWith('0x') ? s : `0x${s}`);
const bytesToHex = (b: Uint8Array): string => `0x${Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')}`;

/** The bound params carried on a Transaction (with the output note ciphertexts). */
export interface TransactionBoundParams {
  readonly treeNumber: number;
  readonly minGasPrice: bigint;
  readonly unshield: number;
  readonly chainID: bigint;
  readonly adaptContract: `0x${string}`;
  readonly adaptParams: `0x${string}`;
  readonly commitmentCiphertext: readonly CommitmentCiphertextV2[];
}

/** One proved Transaction ready for calldata serialization. */
export interface TransactionData {
  readonly proof: Groth16Proof;
  readonly merkleRoot: bigint;
  readonly nullifiers: readonly bigint[];
  readonly commitments: readonly bigint[];
  readonly boundParams: TransactionBoundParams;
  /** Present only for unshields (UnshieldType != NONE). */
  readonly unshieldPreimage?: {
    readonly npk: bigint;
    readonly tokenType: number;
    readonly tokenAddress: `0x${string}`;
    readonly tokenSubID: bigint;
    readonly value: bigint;
  };
}

const ZERO_PREIMAGE = [b32(0n), [0, '0x0000000000000000000000000000000000000000', 0n], 0n];

function ciphertextTuple(ct: CommitmentCiphertextV2): unknown[] {
  return [
    ct.ciphertext.map(hx),
    bytesToHex(ct.blindedSenderViewingKey),
    bytesToHex(ct.blindedReceiverViewingKey),
    hx(ct.annotationData),
    hx(ct.memo),
  ];
}

/** BLS12-381 base-field modulus p (point coordinates must be canonical: 0 <= c < p). */
const BLS12_381_FP =
  0x1a0111ea397fe69a4b1ba7b6434bacd764774b84f38512bf6730d2a0f6b0f6241eabfffeb153ffffb9feffffffffaaabn;
const TWO_256 = 1n << 256n;

/** One base-field coordinate as the EIP-2537 [hi, lo] word pair (64-byte big-endian, top 16 bytes zero). */
function fpWords(value: string): [bigint, bigint] {
  const v = BigInt(value);
  if (v < 0n || v >= BLS12_381_FP) throw new Error('proof coordinate is not a canonical BLS12-381 base-field element');
  return [v / TWO_256, v % TWO_256];
}

/**
 * SnarkProof struct from a Groth16Proof in the pool's EIP-2537 layout (BLS12-381 demo branch, armada-poc#674):
 * G1 = (x[hi, lo], y[hi, lo]); G2 = (x[c0.hi, c0.lo, c1.hi, c1.lo], y[...]). snarkjs already emits Fp2
 * elements as [c0, c1], which is EIP-2537's order, so there is no BN254-style swap.
 */
function proofTuple(p: Groth16Proof): unknown[] {
  const g1 = (pt: [string, string]) => [fpWords(pt[0]), fpWords(pt[1])];
  const fp2 = (c: [string, string]) => [...fpWords(c[0]), ...fpWords(c[1])];
  return [g1(p.a), [fp2(p.b[0]), fp2(p.b[1])], g1(p.c)];
}

/**
 * The on-chain `Transaction` struct as an ABI positional tuple (proof in EIP-2537 layout, fields b32-encoded).
 * Exposed so consumers can embed a proved transaction inside a WRAPPER call (e.g.
 * `atomicCrossChainUnshield(transaction, ...)`, `lendAndShield(transaction, ...)`) via
 * `Interface.encodeFunctionData` — without re-deriving the proof encoding. For a bare `transact()` use
 * `buildTransactCalldata` instead.
 */
export function transactionToTuple(tx: TransactionData): unknown[] {
  const bp = tx.boundParams;
  const preimage = tx.unshieldPreimage
    ? [
        b32(tx.unshieldPreimage.npk),
        [tx.unshieldPreimage.tokenType, tx.unshieldPreimage.tokenAddress, tx.unshieldPreimage.tokenSubID],
        tx.unshieldPreimage.value,
      ]
    : ZERO_PREIMAGE;
  return [
    proofTuple(tx.proof),
    b32(tx.merkleRoot),
    tx.nullifiers.map(b32),
    tx.commitments.map(b32),
    [bp.treeNumber, bp.minGasPrice, bp.unshield, bp.chainID, bp.adaptContract, bp.adaptParams, bp.commitmentCiphertext.map(ciphertextTuple)],
    preimage,
  ];
}

/**
 * Serialize proved transactions into `transact(Transaction[])` calldata. `to` is the pool address;
 * `value` is 0 (a shielded transaction carries no native value).
 */
export function buildTransactCalldata(transactions: readonly TransactionData[], poolAddress: `0x${string}`): TransactCalldata {
  const data = iface.encodeFunctionData('transact', [transactions.map(transactionToTuple)]) as `0x${string}`;
  return { to: poolAddress, data, value: 0n };
}
