// BLS12-381 demo branch (armada-poc#674): the class keeps its engine-wide name, but packs and unpacks
// Jubjub points (utils/bls/jubjub.ts) in circomlib's 32-byte format.
import { packPoint, unpackPoint } from '../utils/bls/jubjub';

export class Babyjubjub {
  static packPoint = packPoint;

  static unpackPoint = unpackPoint;
}
