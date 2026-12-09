// ABOUTME: Regenerates test/vectors/*.json for the BLS12-381 demo branch: keeps each vector's inputs and recomputes
// ABOUTME: the curve-dependent outputs with the independent armada-circuits reference (bls/js), not with this SDK.
//
// Usage: node scripts/regen-bls-vectors.mjs   ($ARMADA_CIRCUITS_DIR defaults to ../armada-circuits,
//        which must be on branch feature/bls12-381). Run `npm run build:vendor` first: the 0zk address
//        encoding (curve-independent bech32) comes from the vendored engine's encodeAddress.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { AbiCoder } from 'ethers';
import { getPublicKey } from '@noble/ed25519';

const require = createRequire(import.meta.url);
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CIRCUITS = process.env.ARMADA_CIRCUITS_DIR || path.join(ROOT, '..', 'armada-circuits');
const S = require(path.join(CIRCUITS, 'bls/js/primitives')).blsSuite;
const { encodeAddress } = require(path.join(ROOT, 'vendor/railgun-engine/dist/key-derivation/bech32.js'));
const circuitsSha = execFileSync('git', ['-C', CIRCUITS, 'rev-parse', '--short', 'HEAD']).toString().trim();

const VEC = path.join(ROOT, 'test/vectors');
const load = (f) => JSON.parse(fs.readFileSync(path.join(VEC, f), 'utf8'));
const save = (f, v) => fs.writeFileSync(path.join(VEC, f), JSON.stringify(v, null, 2) + '\n');
const B = (x) => BigInt(x.startsWith('0x') ? x : '0x' + x);
const h66 = (v) => '0x' + v.toString(16).padStart(64, '0');
const h64 = (v) => v.toString(16).padStart(64, '0');
const hex = (bytes) => Buffer.from(bytes).toString('hex');

/** Replace the BN254 capture stamp with the BLS12-381 provenance stamp. */
function stamp(v, extraNote) {
  const { engineVersion, capturedFromMainSha, base410Sha, ...rest } = v;
  return {
    ...rest,
    curve: 'bls12381',
    generatedBy: `scripts/regen-bls-vectors.mjs from armada-circuits bls/js @ ${circuitsSha}`,
    note: `BLS12-381 demo branch: inputs kept from the BN254 capture, curve-dependent outputs recomputed with the reference.${extraNote ? ' ' + extraNote : ''}`,
  };
}

const BOUND_PARAMS_TYPE =
  'tuple(uint16 treeNumber, uint48 minGasPrice, uint8 unshield, uint64 chainID, address adaptContract, bytes32 adaptParams, tuple(bytes32[4] ciphertext, bytes32 blindedSenderViewingKey, bytes32 blindedReceiverViewingKey, bytes annotationData, bytes memo)[] commitmentCiphertext) boundParams';
const boundParamsHash = (bp) => S.boundParamsHash(Buffer.from(AbiCoder.defaultAbiCoder().encode([BOUND_PARAMS_TYPE], [bp]).slice(2), 'hex'));

// poseidon
{
  const v = load('poseidon-vectors.json');
  v.vectors = v.vectors.map((e) => ({ ...e, output: h66(S.poseidon(e.inputs.map(B))) }));
  save('poseidon-vectors.json', stamp(v));
}
// npk
{
  const v = load('npk-vectors.json');
  v.vectors = v.vectors.map((e) => ({ ...e, npk: h66(S.notePublicKey(B(e.masterPublicKey), B(e.random))) }));
  save('npk-vectors.json', stamp(v));
}
// commitment
{
  const v = load('commitment-vectors.json');
  v.vectors = v.vectors.map((e) => ({ ...e, commitment: h66(S.commitment(B(e.npk), B(e.tokenHash), B(e.value))) }));
  save('commitment-vectors.json', stamp(v));
}
// nullifier
{
  const v = load('nullifier-vectors.json');
  v.vectors = v.vectors.map((e) => ({ ...e, nullifier: h66(S.nullifier(B(e.nullifyingKey), e.leafIndex)) }));
  save('nullifier-vectors.json', stamp(v));
}
// merkle: rebuild the tree from the captured leaves (sorted by index) with BLS12-381 Poseidon nodes
{
  const v = load('merkle-vectors.json');
  const sorted = [...v.vectors].sort((a, b) => a.leafIndex - b.leafIndex);
  if (sorted.some((e, i) => e.leafIndex !== i)) throw new Error('merkle vectors must cover leaves 0..n-1');
  const leaves = sorted.map((e) => B(e.leaf));
  const root = S.merkleRoot(leaves);
  v.vectors = v.vectors.map((e) => ({ ...e, pathElements: S.merklePath(leaves, e.leafIndex).map(h64), root: h64(root) }));
  delete v.offlineCrossCheck; // recorded BN254 on-chain values; not meaningful on BLS12-381
  save('merkle-vectors.json', stamp(v, 'The BN254 on-chain cross-check section was dropped.'));
}
// boundParams hash
{
  const v = load('boundparams-hash-vectors.json');
  v.vectors = v.vectors.map((e) => ({ ...e, boundParamsHash: h66(boundParamsHash(e.boundParams)) }));
  save('boundparams-hash-vectors.json', stamp(v));
}
// keyset: rootSecret → internalMnemonic (BIP-39, unchanged) → BLS12-381 keys ("jubjub seed" domain)
const keysets = [];
{
  const v = load('keyset-vectors.json');
  v.vectors = await Promise.all(
    v.vectors.map(async (e) => {
      const k = S.deriveKeys(S.mnemonicToSeed(e.internalMnemonic, ''), 0);
      const viewingPublicKey = await getPublicKey(Buffer.from(k.viewingPrivateKey, 'hex'));
      const keyset = {
        masterPublicKey: h66(k.masterPublicKey),
        nullifyingKey: h66(k.nullifyingKey),
        spendingPublicKey: k.spendingPublicKey.map(h66),
        spendingPrivateKey: '0x' + k.spendingPrivateKey,
        viewingPublicKey: '0x' + hex(viewingPublicKey),
        viewingPrivateKey: '0x' + k.viewingPrivateKey,
        shieldedAddress: encodeAddress({ masterPublicKey: k.masterPublicKey, viewingPublicKey }),
      };
      keysets.push({ ...k, viewingPublicKey });
      return { ...e, keyset };
    }),
  );
  delete v.testnetCrosscheck; // BN254 testnet address; not applicable
  save('keyset-vectors.json', stamp(v, 'The BN254 testnet cross-check and walletId were dropped.'));
}
// EdDSA spend authorization: same public inputs, message recomputed, signed by keyset vector 0
{
  const v = load('eddsa-spend-auth-vectors.json');
  const signer = keysets[0];
  v.vectors = v.vectors.map((e) => {
    const p = e.publicInputs;
    const message = S.spendMessage(B(p.merkleRoot), B(p.boundParamsHash), p.nullifiers.map(B), p.commitmentsOut.map(B));
    const sig = S.eddsa.signPoseidon(Buffer.from(signer.spendingPrivateKey, 'hex'), message);
    return {
      ...e,
      message: h66(message),
      spendingPrivateKey: '0x' + signer.spendingPrivateKey,
      spendingPublicKey: signer.spendingPublicKey.map(h66),
      signature: { R8: sig.R8.map(h66), S: h66(sig.S) },
    };
  });
  save('eddsa-spend-auth-vectors.json', stamp(v, 'Signed by keyset vector 0 (BLS12-381 keys).'));
}
// transaction struct: boundParams hash recomputed; the captured BN254 proof is removed
{
  const v = load('transaction-struct-vectors.json');
  v.vectors = v.vectors.map((e) => {
    const bp = boundParamsHash(e.boundParams);
    const { proof, ...rest } = e;
    const publicSignals = [...e.publicSignals];
    publicSignals[1] = h66(bp);
    return { ...rest, boundParamsHash: h66(bp), publicSignals };
  });
  save('transaction-struct-vectors.json', stamp(v, 'The captured BN254 proof was removed; real BLS12-381 proofs are covered by the prover tests.'));
}
// note ciphertext: curve-independent (ed25519 / X25519 ECIES); only the stamp changes
{
  save('note-ciphertext-vectors.json', stamp(load('note-ciphertext-vectors.json'), 'Encryption is curve-independent; data unchanged.'));
}
console.log(`regenerated test/vectors with armada-circuits @ ${circuitsSha}`);
