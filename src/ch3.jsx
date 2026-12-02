import { Core, useSize, useReducedMotion, Panel, Btn, Slider, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis } from './ui.jsx';

const { useState, useEffect, useRef, useMemo, useCallback } = React;

const LIM = 6;
const N_DOTS = 24;
const clampW = (v) => Math.max(-LIM, Math.min(LIM, v));

function makeDots(seed) {
  const r = Core.rngFactory(seed * 9973 + 5);
  const ang = r() * Math.PI * 2;
  const nx = Math.cos(ang), ny = Math.sin(ang), off = (r() - 0.5) * 0.4;
  const pts = [], count = [0, 0];
  let guard = 0;
  while (pts.length < N_DOTS && guard++ < 5000) {
    const x = r() * 1.8 - 0.9, y = r() * 1.8 - 0.9;
    const d = nx * x + ny * y - off;
    if (Math.abs(d) < 0.13) continue;
    const label = d > 0 ? 1 : 0;
    if (count[label] >= N_DOTS / 2) continue;
    count[label]++;
    pts.push({ x, y, label });
  }
  // a deliberately bad starting guess
  const a2 = ang + 1.9;
  const w0 = { w1: Math.round(Math.cos(a2) * 20) / 10, w2: Math.round(Math.sin(a2) * 20) / 10, b: 0.5 };
  return { pts, w0 };
}

const score = (pts, w) => pts.reduce((n, p) => n + ((w.w1 * p.x + w.w2 * p.y + w.b > 0 ? 1 : 0) === p.label ? 1 : 0), 0);

// one step of gradient descent on the log loss
function learnStep(pts, w, lr) {
  let g1 = 0, g2 = 0, gb = 0;
  for (const p of pts) {
    const z = w.w1 * p.x + w.w2 * p.y + w.b;
    const out = 1 / (1 + Math.exp(-z));
    const err = out - p.label;
    g1 += err * p.x; g2 += err * p.y; gb += err;
  }
  const n = pts.length;
  return { w1: clampW(w.w1 - (lr * g1) / n), w2: clampW(w.w2 - (lr * g2) / n), b: clampW(w.b - (lr * gb) / n) };
}

// the part of the square where w1*x + w2*y + b >= 0 (or <= 0 when sign is -1)
function halfPlane(w, sign) {
  const sq = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const f = (p) => sign * (w.w1 * p[0] + w.w2 * p[1] + w.b);
  const out = [];
  for (let i = 0; i < 4; i++) {
    const a = sq[i], b = sq[(i + 1) % 4], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  }
  return out;
}

export function Neuron() {
  const [seed, setSeed] = useState(3);
  const data = useMemo(() => makeDots(seed), [seed]);
  const [w, setW] = useState(data.w0);
  const [steps, setSteps] = useState(0);
  const [learning, setLearning] = useState(false);
  const [boxRef, W] = useSize();
  const timer = useRef(null);
  const wRef = useRef(w);
  wRef.current = w;
  const reduced = useReducedMotion();
  const S = Math.max(240, Math.min(430, W));

  const stop = useCallback(() => { if (timer.current) clearInterval(timer.current); timer.current = null; setLearning(false); }, []);
  useEffect(() => stop, [stop]);
  useEffect(() => { stop(); setW(data.w0); setSteps(0); }, [data, stop]);

  const reset = () => { stop(); setW(data.w0); setSteps(0); };
  const manual = (key) => (v) => { stop(); setSteps(0); setW((o) => ({ ...o, [key]: v })); };

  const learn = () => {
    stop();
    const done = (cur, n) => (score(data.pts, cur) === N_DOTS && n >= 40) || n >= 400;
    if (reduced) {
      let cur = wRef.current, n = 0;
      while (!done(cur, n)) { cur = learnStep(data.pts, cur, 1.0); n++; }
      setW(cur); setSteps(n);
      return;
    }
    let n = 0;
    setSteps(0); setLearning(true);
    timer.current = setInterval(() => {
      let cur = wRef.current;
      cur = learnStep(data.pts, cur, 1.0); n++;
      wRef.current = cur;
      setW(cur); setSteps(n);
      if (done(cur, n)) stop();
    }, 50);
  };

  const sx = (x) => ((x + 1) / 2) * S;
  const sy = (y) => ((1 - y) / 2) * S;
  const poly = (pts) => pts.map((p) => sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1)).join(' ');
  const pos = halfPlane(w, 1), neg = halfPlane(w, -1);
  // the boundary = the edge shared by the two regions
  const edge = pos.filter((p) => Math.abs(w.w1 * p[0] + w.w2 * p[1] + w.b) < 1e-9);
  const right = score(data.pts, w);
  const allRight = right === N_DOTS;
  const f1 = (v) => (v >= 0 ? '+' : '-') + ' ' + Math.abs(v).toFixed(1);

  const panel = (
    <Panel fig="3" title="One neuron sorting dots" onReset={reset}>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
        <div ref={boxRef}>
          {W > 0 && (
            <svg width={S} height={S} className="mx-auto block rounded-xl border-[1.5px] border-line bg-white" role="img" aria-label={'Dots sorted by the neuron. ' + right + ' of ' + N_DOTS + ' correct.'}>
              {pos.length > 2 && <polygon points={poly(pos)} fill="#2F5BFF" fillOpacity={0.1} />}
              {neg.length > 2 && <polygon points={poly(neg)} fill="#FFD23F" fillOpacity={0.22} />}
              {edge.length === 2 && <line x1={sx(edge[0][0])} y1={sy(edge[0][1])} x2={sx(edge[1][0])} y2={sy(edge[1][1])} stroke="#1B1B1F" strokeWidth={2.5} />}
              {data.pts.map((p, i) => {
                const guess = w.w1 * p.x + w.w2 * p.y + w.b > 0 ? 1 : 0;
                const wrong = guess !== p.label;
                const cx = sx(p.x), cy = sy(p.y);
                return (
                  <g key={i}>
                    {wrong && <circle cx={cx} cy={cy} r={12} fill="none" stroke="#C62F35" strokeWidth={2.5} />}
                    {p.label === 1
                      ? <circle cx={cx} cy={cy} r={6} fill="#2F5BFF" stroke="#1B1B1F" strokeWidth={1.2} />
                      : <rect x={cx - 5.5} y={cy - 5.5} width={11} height={11} fill="#FFD23F" stroke="#1B1B1F" strokeWidth={1.2} />}
                  </g>
                );
              })}
            </svg>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border border-ink bg-blue" />blue circles</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 border border-ink bg-hi" />yellow squares</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 w-3 rounded-full border-2 border-bad" />sorted wrong</span>
          </div>
        </div>
        <div className="space-y-3">
          <div className={'rounded-xl border-[1.5px] px-3 py-2 ' + (allRight ? 'border-good bg-good/10' : 'border-line bg-paper')}>
            <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Sorted correctly</div>
            <div className={'font-mono text-3xl font-semibold tabular-nums ' + (allRight ? 'text-good' : 'text-ink')}>
              {right}<span className="text-lg text-muted"> / {N_DOTS}</span>
            </div>
            <div className="font-mono text-xs text-muted">{learning ? 'learning, step ' + steps : steps > 0 ? 'learned in ' + steps + ' steps' : 'your turn'}</div>
          </div>
          <Slider id="n-w1" label="Dial 1 (weight): left-right matters" min={-LIM} max={LIM} step={0.1} value={w.w1} onChange={manual('w1')} display={w.w1.toFixed(1)} />
          <Slider id="n-w2" label="Dial 2 (weight): up-down matters" min={-LIM} max={LIM} step={0.1} value={w.w2} onChange={manual('w2')} display={w.w2.toFixed(1)} />
          <Slider id="n-b" label="Dial 3 (bias): the nudge" min={-LIM} max={LIM} step={0.1} value={w.b} onChange={manual('b')} display={w.b.toFixed(1)} />
          <div className="rounded-lg bg-paper px-3 py-2 font-mono text-xs leading-relaxed text-ink">
            <div>score = {w.w1.toFixed(1)} x across {f1(w.w2)} x up {f1(w.b)}</div>
            <div className="text-muted">above 0: blue. below 0: yellow.</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" onClick={learn} disabled={learning}>{learning ? 'Learning...' : 'Let it learn'}</Btn>
            <Btn onClick={() => setSeed((s) => s + 1)}>New dots</Btn>
          </div>
        </div>
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={3}
      kicker="the building block"
      title="One neuron"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>A neuron is a few dials and one rule. Learning means turning the dials.</Takeaway>
          <TryThis>
            Get all 24 right using only the three sliders. Then press <b>Reset</b>, press <b>Let it learn</b>, and compare its time with yours. Press <b>New dots</b> for a fresh puzzle.
          </TryThis>
          <Simplified>
            A real network wires thousands or millions of neurons together, and each one feeds many others. One neuron alone can only draw a single straight line.
          </Simplified>
          <Engineers>
            <p>w1 and w2 are the weights and b is the bias. The picture shows a hard threshold. Training uses the smooth version underneath it, a logistic unit.</p>
            <Eq>{`z = w1*x + w2*y + b
p = sigmoid(z) = 1 / (1 + e^-z)          p = "how sure it is blue"
loss = -[ t*log(p) + (1-t)*log(1-p) ]     t = 1 for blue, 0 for yellow

dloss/dw1 = (p - t) * x
dloss/dw2 = (p - t) * y
dloss/db  = (p - t)`}</Eq>
            <p>
              "Let it learn" runs full-batch gradient descent on the mean loss over the 24 dots with learning rate 1.0, 20 steps a second, and stops once every dot is on the right side (after at least 40 steps). The dials are clipped to the slider range of -6 to 6.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        The table in chapter 1 could count, but it could not decide anything. For deciding, AI uses a tiny part called a neuron.
      </p>
      <p>
        This neuron looks at one dot and answers one question: blue circle or yellow square? It takes the dot's position, multiplies each number by a dial, adds them up, adds a nudge, and checks whether the total is above zero.
      </p>
      <p>
        The multiplying dials are called <b>weights</b>. The nudge is called the <b>bias</b>. Turning the dials swings and slides the black line. Everything on one side gets called blue. Try to sort all the dots by hand. A red ring marks every dot the neuron gets wrong.
      </p>
      <p>
        Then press <b>Let it learn</b>. The neuron checks how wrong it is and turns its own dials a little. It repeats that a few dozen times, and the puzzle is solved in a few seconds.
      </p>
    </Chapter>
  );
}
