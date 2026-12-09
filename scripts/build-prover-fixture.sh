#!/usr/bin/env bash
# ABOUTME: Rebuilds test/fixtures/prover/mul.{wasm,zkey,vkey.json} for BLS12-381 from mul.circom (dev setup, UNSAFE).
# ABOUTME: Needs circom 2.x on PATH; snarkjs comes from node_modules. Output is non-reproducible (random entropy).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FIX="$ROOT/test/fixtures/prover"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
S="node $ROOT/node_modules/snarkjs/build/cli.cjs"

circom "$FIX/mul.circom" --r1cs --wasm --prime bls12381 -o "$WORK" --O1 >/dev/null
$S powersoftau new bls12381 4 "$WORK/p0.ptau" >/dev/null
$S powersoftau contribute "$WORK/p0.ptau" "$WORK/p1.ptau" --name=fixture -e="fixture-$RANDOM-$RANDOM" >/dev/null
$S powersoftau prepare phase2 "$WORK/p1.ptau" "$WORK/pf.ptau" >/dev/null
$S groth16 setup "$WORK/mul.r1cs" "$WORK/pf.ptau" "$WORK/mul0.zkey" >/dev/null
$S zkey contribute "$WORK/mul0.zkey" "$FIX/mul.zkey" --name=fixture -e="zkey-$RANDOM-$RANDOM" >/dev/null
$S zkey export verificationkey "$FIX/mul.zkey" "$FIX/mul.vkey.json" >/dev/null
cp "$WORK/mul_js/mul.wasm" "$FIX/mul.wasm"
echo "rebuilt $FIX/mul.{wasm,zkey,vkey.json} (bls12381)"
