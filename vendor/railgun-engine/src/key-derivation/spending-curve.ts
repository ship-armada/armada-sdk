// Spending-key curve point packing (BLS12-381 demo branch, armada-poc#674: Jubjub, circomlib's 32-byte format).
// Curve-neutral name so the class reads correctly whichever embedded curve the build targets.
import { packPoint, unpackPoint } from '../utils/bls/jubjub';

export class SpendingCurve {
  static packPoint = packPoint;

  static unpackPoint = unpackPoint;
}
