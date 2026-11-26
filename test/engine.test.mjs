// Checks the hand-written network with no browser needed:
//  1. backprop's gradients match finite differences (at the start and after training)
//  2. training makes the loss go down on every built-in text
// Usage: npm test
import { engineFactory } from '../src/engine.js';
import { CORPORA, NET } from '../src/data.js';

const C = engineFactory();
let failed = 0;
const check = (ok, msg) => { console.log((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };

for (const corpus of CORPORA) {
  const data = C._buildData(C.normalizeText(corpus.text), NET.T);
  const M = C._createModel(data.chars.length, NET, 7932);
  const rand = C.rngFactory(1);
  const B = 32, X = new Int32Array(B * NET.T), Y = new Int32Array(B);
  // a fixed set of 400 training positions to measure loss on
  const r = C.rngFactory(5), N = 400, eX = new Int32Array(N * NET.T), eY = new Int32Array(N);
  for (let n = 0; n < N; n++) { const i = Math.floor(r() * data.nTrain); C._fillContext(data, i, eX, n * NET.T); eY[n] = data.ids[i]; }

  const g0 = C._gradCheck(M, data, 40, 1e-4);
  check(g0.pass, `${corpus.id}: gradient check at step 0, max relative error ${g0.maxRel.toExponential(2)} over ${g0.checked} dials`);
  const before = C._lossAndGrad(M, eX, eY, N, false);
  for (let s = 0; s < 1500; s++) {
    for (let n = 0; n < B; n++) { const i = Math.floor(rand() * data.nTrain); C._fillContext(data, i, X, n * NET.T); Y[n] = data.ids[i]; }
    const L = C._lossAndGrad(M, X, Y, B, true);
    if (!isFinite(L)) { check(false, `${corpus.id}: loss became ${L} at step ${s}`); break; }
    C._adamStep(M, 0.0063);
  }
  const after = C._lossAndGrad(M, eX, eY, N, false);
  check(after < before * 0.6, `${corpus.id}: loss fell from ${before.toFixed(3)} to ${after.toFixed(3)} in 1,500 steps`);
  const g1 = C._gradCheck(M, data, 40, 1e-4);
  check(g1.pass, `${corpus.id}: gradient check after training, max relative error ${g1.maxRel.toExponential(2)}`);
}
console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
