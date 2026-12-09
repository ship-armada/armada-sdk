pragma circom 2.0.0;

// Tiny multiplier fixture for the prover tests: one public output c = a * b.
// Built for BLS12-381 by scripts/build-prover-fixture.sh (UNSAFE single-contribution dev setup).
template Mul() {
    signal input a;
    signal input b;
    signal output c;
    c <== a * b;
}

component main = Mul();
