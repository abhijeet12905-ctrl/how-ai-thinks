import { useSize, useReducedMotion, Panel, Btn, Slider, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis } from './ui.jsx';

const { useState, useEffect, useRef, useCallback } = React;

const loss = (w) => w * w;
const slope = (w) => 2 * w;
const W_MIN = -3, W_MAX = 3, L_MAX = 9.6, START = -2.6, MAX_STEPS = 40;

function zone(lr) {
  if (lr < 0.065) return 'Tiny steps. It will get there, slowly.';
  if (Math.abs(lr - 0.5) < 0.005) return 'One perfect jump.';
  if (lr < 0.5) return 'Smooth roll to the bottom.';
  if (lr < 0.935) return 'Overshoots, swings back, settles.';
  if (lr < 0.995) return 'Swings from side to side for a very long time.';
  if (Math.abs(lr - 1) < 0.005) return 'Bounces from side to side forever.';
  return 'Too big. Every bounce is larger than the last.';
}

export function Descent() {
  const [lr, setLr] = useState(0.1);
  const [w, setW] = useState(START);          // where the ball is drawn
  const [trail, setTrail] = useState([START]); // where it has rested
  const [state, setState] = useState('idle');  // idle | rolling | bottom | slow | exploded
  const [boxRef, W] = useSize();
  const reduced = useReducedMotion();
  const anim = useRef({ raf: 0, timer: 0, run: 0 });
  const live = useRef({ w: START, trail: [START], lr: 0.1 });
  live.current.lr = lr;
  const H = Math.max(220, Math.min(265, Math.round(W * 0.6)));
  const PAD = { l: 14, r: 14, t: 16, b: 30 };

  const halt = useCallback(() => {
    const a = anim.current;
    a.run++;
    if (a.raf) cancelAnimationFrame(a.raf);
    if (a.timer) clearTimeout(a.timer);
    a.raf = 0; a.timer = 0;
  }, []);
  useEffect(() => halt, [halt]);

  const place = useCallback((w0) => {
    halt();
    live.current.w = w0; live.current.trail = [w0];
    setW(w0); setTrail([w0]); setState('idle');
  }, [halt]);

  const verdict = (wNow, n) => {
    if (Math.abs(wNow) > W_MAX) return 'exploded';
    if (Math.abs(wNow) < 0.01) return 'bottom';
    if (n >= MAX_STEPS) return 'slow';
    return null;
  };

  // one learning step: w <- w - lr * slope
  const stepOnce = useCallback((keepGoing) => {
    const L = live.current;
    const from = L.w;
    const to = from - L.lr * slope(from);
    const run = anim.current.run;
    const land = () => {
      L.w = to; L.trail = L.trail.concat([to]);
      setW(to); setTrail(L.trail);
      const v = verdict(to, L.trail.length - 1);
      if (v) { setState(v); return; }
      if (keepGoing) anim.current.timer = setTimeout(() => { if (anim.current.run === run) stepOnce(true); }, 90);
      else setState('idle');
    };
    setState('rolling');
    if (reduced) { land(); return; }
    const t0 = performance.now(), dur = 300;
    const frame = (t) => {
      if (anim.current.run !== run) return;
      const k = Math.min(1, (t - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      setW(from + (to - from) * e);
      if (k < 1) anim.current.raf = requestAnimationFrame(frame); else land();
    };
    anim.current.raf = requestAnimationFrame(frame);
  }, [reduced]);

  const roll = () => {
    halt();
    if (state === 'bottom' || state === 'slow' || state === 'exploded') { live.current.w = START; live.current.trail = [START]; setTrail([START]); setW(START); }
    stepOnce(true);
  };
  const single = () => {
    halt();
    if (state === 'bottom' || state === 'slow' || state === 'exploded') return;
    stepOnce(false);
  };

  const sx = (v) => PAD.l + ((v - W_MIN) / (W_MAX - W_MIN)) * (W - PAD.l - PAD.r);
  const sy = (l) => PAD.t + (1 - l / L_MAX) * (H - PAD.t - PAD.b);
  let curve = '';
  for (let i = 0; i <= 80; i++) {
    const v = W_MIN + ((W_MAX - W_MIN) * i) / 80;
    curve += (i ? ' L ' : 'M ') + sx(v).toFixed(1) + ' ' + sy(loss(v)).toFixed(1);
  }
  const onChart = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const v = W_MIN + ((e.clientX - r.left - PAD.l) / (W - PAD.l - PAD.r)) * (W_MAX - W_MIN);
    place(Math.max(-2.9, Math.min(2.9, v)));
  };
  // keyboard: left and right arrows move the ball's starting point
  const onChartKey = (e) => {
    const d = { ArrowLeft: -0.1, ArrowRight: 0.1 }[e.key];
    if (!d || state === 'rolling') return;
    e.preventDefault();
    place(Math.max(-2.9, Math.min(2.9, Math.round((live.current.w + d) * 10) / 10)));
  };

  const n = trail.length - 1;
  const rest = trail[trail.length - 1];
  const finished = state === 'bottom' || state === 'slow' || state === 'exploded';
  const bx = sx(w), by = sy(loss(w));
  // a short line showing how steep the ground is under the ball
  const tl = 0.42, s = slope(w);
  const tx1 = sx(w - tl), ty1 = sy(loss(w) - s * tl), tx2 = sx(w + tl), ty2 = sy(loss(w) + s * tl);
  const fmtL = (v) => (v >= 1000 ? Math.round(v).toLocaleString('en-US') : v.toFixed(v < 0.01 ? 4 : 2));

  const message = {
    idle: n === 0 ? 'Press Roll, or tap the valley (or use the arrow keys) to drop the ball somewhere else.' : 'Paused after ' + n + (n === 1 ? ' step.' : ' steps.'),
    rolling: 'Rolling. Step ' + (n + 1) + '.',
    bottom: 'Reached the bottom in ' + n + (n === 1 ? ' step.' : ' steps.'),
    slow: n + ' steps and still not at the bottom. Loss is ' + fmtL(loss(rest)) + '.',
    exploded: 'Exploded on step ' + n + '. The ball left the valley and the loss is ' + fmtL(loss(rest)) + '.'
  }[state];
  const tone = state === 'bottom' ? 'border-good bg-good/10 text-ink' : state === 'exploded' ? 'border-bad bg-bad/10 text-ink' : 'border-line bg-paper text-ink';

  const panel = (
    <Panel fig="4" title="Rolling downhill" onReset={() => { setLr(0.1); place(START); }}>
      <div ref={boxRef}>
        {W > 0 && (
          <svg width={W} height={H} tabIndex={0} onKeyDown={onChartKey} onClick={onChart} className="block cursor-crosshair overflow-hidden rounded-xl border-[1.5px] border-line bg-white" role="img" aria-label={'A valley-shaped loss curve with a ball on it. Use the left and right arrow keys to move the ball. ' + message}>
            <line x1={PAD.l} y1={sy(0)} x2={W - PAD.r} y2={sy(0)} stroke="#1B1B1F" strokeOpacity={0.15} />
            <line x1={sx(0)} y1={sy(0) - 5} x2={sx(0)} y2={sy(0) + 5} stroke="#1B1B1F" strokeOpacity={0.4} />
            <text x={sx(0)} y={H - 9} textAnchor="middle" fontSize={11} fontFamily="JetBrains Mono, monospace" fill="#6B6A73">best dial setting</text>
            <text x={PAD.l + 2} y={PAD.t + 4} fontSize={11} fontFamily="JetBrains Mono, monospace" fill="#6B6A73">high = more wrong</text>
            <path d={curve} fill="none" stroke="#1B1B1F" strokeWidth={2.5} />
            {trail.map((v, i) => i > 0 && (
              <line key={'l' + i} x1={sx(trail[i - 1])} y1={sy(loss(trail[i - 1]))} x2={sx(v)} y2={sy(loss(v))} stroke="#2F5BFF" strokeOpacity={0.35} strokeWidth={1.5} strokeDasharray="3 3" />
            ))}
            {trail.map((v, i) => <circle key={'d' + i} cx={sx(v)} cy={sy(loss(v))} r={3} fill="#2F5BFF" fillOpacity={0.45} />)}
            <line x1={tx1} y1={ty1} x2={tx2} y2={ty2} stroke="#FFD23F" strokeWidth={5} strokeLinecap="round" />
            <circle cx={bx} cy={by - 9} r={9} fill={state === 'exploded' ? '#E5484D' : '#2F5BFF'} stroke="#1B1B1F" strokeWidth={1.5} />
          </svg>
        )}
      </div>
      <div className={'mt-3 rounded-lg border-[1.5px] px-3 py-2 text-sm font-medium ' + tone} aria-live="polite">{message}</div>
      <div className="mt-3 grid grid-cols-3 gap-2 font-mono text-xs text-muted">
        <div className="rounded-lg bg-paper px-2.5 py-1.5"><div>steps</div><div className="text-base tabular-nums text-ink">{n}</div></div>
        <div className="rounded-lg bg-paper px-2.5 py-1.5"><div>dial</div><div className="text-base tabular-nums text-ink">{Math.abs(rest) > 999 ? rest.toExponential(1) : rest.toFixed(3)}</div></div>
        <div className="rounded-lg bg-paper px-2.5 py-1.5"><div>loss</div><div className="text-base tabular-nums text-ink">{fmtL(loss(rest))}</div></div>
      </div>
      <div className="mt-4">
        <Slider
          id="gd-lr" label="Learning rate" min={0.01} max={1.2} step={0.01} value={lr}
          onChange={(v) => { setLr(v); if (finished) place(START); }}
          display={lr.toFixed(2)} hint={zone(lr)}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Btn variant="primary" onClick={roll} disabled={state === 'rolling'}>{finished ? 'Roll again' : 'Roll'}</Btn>
        <Btn onClick={single} disabled={state === 'rolling' || finished}>One step</Btn>
        <Btn onClick={() => { halt(); setW(live.current.w); setState('idle'); }} disabled={state !== 'rolling'}>Pause</Btn>
      </div>
      <div className="mt-3">
        <Simplified>
          One dial and a perfectly smooth valley. The network in chapter 5 has about 12,000 dials, and its valley has bumps and flat stretches. A real ball also builds up speed. This one does not.
        </Simplified>
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={4}
      kicker="gradient descent"
      title="Learning from mistakes"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>Learning = nudging dials downhill.</Takeaway>
          <TryThis>
            Find the one learning rate that lands on the bottom in a single jump. Then find the largest rate that still reaches the bottom within 40 steps.
          </TryThis>
          <Engineers>
            <p>Gradient descent on a single parameter, with loss L(w) = w squared:</p>
            <Eq>{`w_next = w - lr * dL/dw = w - lr * 2w = (1 - 2*lr) * w`}</Eq>
            <p>
              Each step multiplies w by (1 - 2 lr). It converges when |1 - 2 lr| is below 1, so for 0 &lt; lr &lt; 1. At lr = 0.5 it lands in one step, at lr = 1 it flips sign forever, and above 1 it diverges. For many parameters the same condition reads lr &lt; 2 / (largest eigenvalue of the Hessian).
            </p>
            <p>
              The demo stops at |w| &lt; 0.01 (bottom), |w| &gt; 3 (exploded) or 40 steps. Chapter 5 uses Adam, which keeps running averages of each gradient and its square to set a separate step size per parameter.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        How did the neuron know which way to turn its dials? It measured how wrong it was. That number is called the <b>loss</b>. Loss is high when the model gave the right answer a low chance. Zero means it was completely sure and right every time.
      </p>
      <p>
        Picture the loss as a valley. Left to right is the setting of one dial. Height is how wrong that setting is. The best setting is at the bottom.
      </p>
      <p>
        The ball cannot see the whole valley. It can only feel the slope under it, shown by the yellow line. So it takes a step downhill, feels the slope again, and takes another step.
      </p>
      <p>
        The <b>learning rate</b> sets how big each step is compared with the slope: a steep slope means a bigger step. Too small and the ball crawls. Too big and it jumps clean over the bottom, lands higher on the other side, and gets thrown out of the valley.
      </p>
    </Chapter>
  );
}
