import { CORPORA, NET } from './data.js';
import { Core, useEngine, useSize, GuessBars, Panel, Btn, Slider, Segmented, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis, fmtInt, fmtLoss } from './ui.jsx';

const { useState, useEffect, useRef, useCallback } = React;

const DEFAULT_LR_EXP = -2.2;
const MIN_CHARS = 300, MAX_CHARS = 20000;
const oneLine = (t) => t.replace(/\n+/g, ' / ');
const plural = (n, one, many) => fmtInt(n) + ' ' + (n === 1 ? one : many);
const LEARNABLE = /[a-z0-9 .,;:'!?\-\u2018\u2019`\u00b4\u2013\u2014]/;

// What the network will actually read from pasted text, and what it has to leave out.
function analyse(raw) {
  const clean = Core.normalizeText(raw);
  const finalText = clean.length > MAX_CHARS ? Core.normalizeText(clean.slice(0, MAX_CHARS)) : clean;
  let dropped = 0, visible = 0;
  for (const ch of String(raw).toLowerCase()) {
    if (/\s/.test(ch)) continue;
    visible++;
    if (!LEARNABLE.test(ch)) dropped++;
  }
  return { text: finalText, usable: finalText.length, cut: clean.length > MAX_CHARS, dropped, visible };
}

const CAP = 9;
function drawCurve(canvas, W, H, pts, vals, uniform) {
  if (!canvas || !W) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const L = 30, R = 30, T = 14, B = 22;
  const lastStep = pts.length ? pts[pts.length - 2] : 0;
  const xMax = Math.max(200, lastStep);
  // fit every line on the chart: training curve, both evaluation lines, pure guessing
  let hi = uniform || 3.3, over = 0;
  for (let i = 1; i < pts.length; i += 2) if (isFinite(pts[i])) hi = Math.max(hi, pts[i]);
  for (let i = 0; i < vals.length; i += 3) {
    if (isFinite(vals[i + 1])) hi = Math.max(hi, vals[i + 1]);
    if (isFinite(vals[i + 2])) hi = Math.max(hi, vals[i + 2]);
  }
  if (hi > CAP) over = hi;
  const yMax = Math.min(CAP, hi * 1.08);
  const X = (s) => L + (s / xMax) * (W - L - R);
  const Y = (v) => T + (1 - Math.min(v, yMax) / yMax) * (H - T - B);
  g.font = '10px "JetBrains Mono", monospace';
  g.textBaseline = 'middle';
  const stepY = yMax > 6 ? 2 : 1;
  for (let v = 0; v <= yMax + 1e-9; v += stepY) {
    g.strokeStyle = 'rgba(27,27,31,0.08)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(W - R, Y(v)); g.stroke();
    g.fillStyle = '#6B6A73'; g.textAlign = 'right'; g.fillText(String(v), L - 6, Y(v));
  }
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  for (let k = 0; k <= 4; k++) {
    const s = Math.round((xMax * k) / 4);
    g.fillStyle = '#6B6A73'; g.fillText(s.toLocaleString('en-US'), X(s), H - 7);
  }
  if (uniform) {
    g.setLineDash([2, 4]); g.strokeStyle = 'rgba(27,27,31,0.5)';
    g.beginPath(); g.moveTo(L, Y(uniform)); g.lineTo(W - R, Y(uniform)); g.stroke();
    g.setLineDash([]);
    g.textAlign = 'right'; g.fillStyle = '#6B6A73'; g.fillText('pure guessing', W - R - 2, Y(uniform) - 5);
  }
  g.setLineDash([6, 4]); g.strokeStyle = '#6B6A73'; g.lineWidth = 1.5; g.beginPath();
  let started = false;
  for (let i = 0; i < vals.length; i += 3) {
    if (!isFinite(vals[i + 2])) continue;
    if (!started) { g.moveTo(X(vals[i]), Y(vals[i + 2])); started = true; } else g.lineTo(X(vals[i]), Y(vals[i + 2]));
  }
  if (started) g.stroke();
  g.setLineDash([]);
  if (pts.length >= 4) {
    g.strokeStyle = '#2F5BFF'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
    g.moveTo(X(pts[0]), Y(pts[1]));
    for (let i = 2; i < pts.length; i += 2) g.lineTo(X(pts[i]), Y(pts[i + 1]));
    g.stroke();
    const ex = X(pts[pts.length - 2]), ey = Y(pts[pts.length - 1]);
    g.fillStyle = '#2F5BFF'; g.beginPath(); g.arc(ex, ey, 4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
  }
  if (over) {
    const label = 'off the chart \u2191 ' + over.toFixed(1);
    g.font = '600 10px "JetBrains Mono", monospace';
    const w = g.measureText(label).width + 10;
    g.fillStyle = '#C62F35'; g.fillRect(L + 4, 2, w, 14);
    g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(label, L + 9, 9);
  }
}

function Box({ big, small }) {
  return (
    <div className="min-w-0 flex-1 rounded-lg border-[1.5px] border-ink bg-white px-2 py-1.5 text-center">
      <div className="font-mono text-sm font-semibold tabular-nums text-ink">{big}</div>
      <div className="text-[11px] leading-tight text-muted">{small}</div>
    </div>
  );
}

export function Trainer() {
  const [corpus, setCorpus] = useState('rhymes');
  const [active, setActive] = useState('Made-up rhymes');
  const [custom, setCustom] = useState('');
  const [customErr, setCustomErr] = useState('');
  const [info, setInfo] = useState(null);
  const [st, setSt] = useState(null);
  const [samples, setSamples] = useState([]);
  const [probe, setProbe] = useState(null);
  const [gc, setGc] = useState(null);
  const [gcBusy, setGcBusy] = useState(false);
  const [guard, setGuard] = useState(null);
  const [notice, setNotice] = useState('');
  const [speed, setSpeed] = useState('normal');
  const [lrExp, setLrExp] = useState(DEFAULT_LR_EXP);
  const [guide, setGuide] = useState(false);
  const [armed, setArmed] = useState(false);
  // Esc closes the how-to-use guide
  useEffect(() => {
    if (!guide) return;
    const k = (e) => { if (e.key === 'Escape') setGuide(false); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [guide]);
  // "Discard training?" asks for a second click, then gives up after 3.5 s
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3500);
    return () => clearTimeout(t);
  }, [armed]);
  const seed = useRef(1);
  const run = useRef(0);
  const pts = useRef([]);
  const vals = useRef([]);
  const lastText = useRef(CORPORA[0].text);
  const canvasRef = useRef(null);
  const listRef = useRef(null);
  const [boxRef, W] = useSize();
  const H = 106;

  const checkGradients = () => { setGc(null); setGcBusy(true); send({ type: 'gradcheck', id: Date.now() }); };

  const send = useEngine((m) => {
    if (m.run !== undefined && m.run !== run.current) return; // left over from a replaced network
    if (m.type === 'ready') setInfo(m);
    else if (m.type === 'stats') {
      for (let i = 0; i < m.points.length; i++) pts.current.push(m.points[i]);
      for (let i = 0; i < m.valPoints.length; i++) vals.current.push(m.valPoints[i]);
      if (pts.current.length > 6000) {
        const keep = [];
        for (let i = 0; i < pts.current.length; i += 4) keep.push(pts.current[i], pts.current[i + 1]);
        pts.current = keep;
      }
      if (m.samples.length) {
        setSamples((old) => {
          const all = old.concat(m.samples);
          // always keep step 0 and step 100; otherwise the newest 40
          const pinned = all.filter((x) => x.step === 0 || x.step === 100);
          const rest = all.filter((x) => x.step !== 0 && x.step !== 100).slice(-40);
          return pinned.concat(rest).sort((a, b) => a.step - b.step);
        });
        setProbe(m.samples[m.samples.length - 1].probe);
      }
      setSt({ step: m.step, loss: m.loss, evalTrain: m.evalTrain, evalVal: m.evalVal, initLoss: m.initLoss, sps: m.sps, running: m.running, guardTrips: m.guardTrips });
    } else if (m.type === 'gradcheck') { setGc(m.result); setGcBusy(false); }
    else if (m.type === 'guard') {
      pts.current = []; vals.current = [];
      setSamples([]);
      setGuard({ atStep: m.atStep, reason: m.reason, trips: m.trips });
      checkGradients(); // the old result was for the network that was just thrown away
    }
  });

  const boot = useCallback((text, lrE, spd, autostart) => {
    seed.current++;
    run.current = seed.current;
    lastText.current = text;
    pts.current = []; vals.current = [];
    setSamples([]); setProbe(null); setGuard(null); setGc(null); setGcBusy(true); setSt(null); setInfo(null);
    send({ type: 'init', run: run.current, text, cfg: NET, seed: seed.current, lr: Math.pow(10, lrE), speed: spd, sampleEvery: 100, sampleLen: 54, temp: 0.8, autostart: !!autostart });
    send({ type: 'gradcheck', id: seed.current });
  }, [send]);

  useEffect(() => { boot(CORPORA[0].text, DEFAULT_LR_EXP, 'normal', false); }, [boot]);
  useEffect(() => { drawCurve(canvasRef.current, W, H, pts.current, vals.current, info ? info.uniform : 0); }, [st, W, info]);
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [samples]);

  const running = !!(st && st.running);
  const lr = Math.pow(10, lrExp);
  const fmtLr = (v) => (v < 0.01 ? v.toFixed(4) : v.toFixed(3));

  // New text always means a new network. Say so, and put the learning rate back.
  const changeText = (text, label, extra) => {
    const hadProgress = !!(st && st.step > 0);
    const lrChanged = Math.abs(lrExp - DEFAULT_LR_EXP) > 1e-9;
    setLrExp(DEFAULT_LR_EXP);
    setActive(label);
    boot(text, DEFAULT_LR_EXP, speed, running);
    const parts = [];
    if (hadProgress) parts.push(running ? 'New text, fresh brain: training restarted from step 0.' : 'New text, fresh brain: the network starts again from step 0.');
    if (lrChanged) parts.push('The learning rate went back to ' + fmtLr(Math.pow(10, DEFAULT_LR_EXP)) + '.');
    if (extra) parts.push(extra);
    setNotice(parts.join(' '));
  };

  const pick = (id) => {
    setCorpus(id); setCustomErr('');
    if (id === 'custom') return;
    const c = CORPORA.find((x) => x.id === id);
    changeText(c.text, c.label);
  };
  const a = analyse(custom);
  const useCustom = () => {
    if (a.visible === 0) { setCustomErr('The box is empty. Paste at least ' + MIN_CHARS + ' characters of English text.'); return; }
    if (a.usable < MIN_CHARS && a.dropped > 0 && a.dropped >= a.visible - a.dropped) {
      setCustomErr('This tiny model only learns English letters a\u2013z, spaces and basic punctuation. Real models handle every language and emoji. Paste at least ' + MIN_CHARS + ' characters of English text to try it.');
      return;
    }
    if (a.usable < MIN_CHARS) { setCustomErr('That is ' + plural(a.usable, 'usable character', 'usable characters') + '. Paste at least ' + MIN_CHARS + ' so there is something to learn from.'); return; }
    setCustomErr('');
    changeText(a.text, 'Your text', a.dropped > 0 ? 'It left out ' + plural(a.dropped, 'character', 'characters') + ' it cannot learn, such as other alphabets or emoji.' : '');
  };
  // After 300+ steps, Reset asks once before throwing the training away.
  const askReset = () => {
    if (st && st.step >= 300 && !armed) { setArmed(true); return; }
    setArmed(false);
    reset();
  };
  const reset = () => { setSpeed('normal'); setLrExp(DEFAULT_LR_EXP); setNotice(''); boot(lastText.current, DEFAULT_LR_EXP, 'normal', false); };
  const sample = (s) => (
    <li key={s.step} className="grid grid-cols-[4.6rem_minmax(0,1fr)] gap-2 border-t border-line py-1.5 first:border-t-0">
      <span className="font-mono text-[11px] tabular-nums text-muted">{'step ' + fmtInt(s.step)}</span>
      <span className={'break-words font-mono text-[12.5px] leading-snug ' + (s.step === 0 ? 'text-muted' : 'text-ink')}>{oneLine(s.text)}</span>
    </li>
  );

  const panel = (
      <Panel
        fig="5" title="Train a network yourself"
        action={
          <button type="button" onClick={() => setGuide((g) => !g)} aria-expanded={guide} aria-controls="train-guide"
            className={'shrink-0 rounded-md border-[1.5px] px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider ' + (guide ? 'border-ink bg-ink text-paper' : 'border-ink bg-hi text-ink hover:bg-hi/40')}>
            {guide ? 'Hide guide' : 'How to use'}
          </button>
        }
        bodyClass={guide ? 'g-on' : ''}
      >
        {guide && (
          <div id="train-guide" className="mb-3 rounded-xl border-[1.5px] border-ink bg-hi/50 px-4 py-3" style={{ marginBottom: '1.4rem' }} role="region" aria-label="How to use this panel">
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink">How to use this</span>
              <button type="button" onClick={() => setGuide(false)} className="font-mono text-xs text-ink" style={{ textDecoration: 'underline' }}>Got it</button>
            </div>
            <ol className="g-steps space-y-1.5 text-[0.95rem] leading-snug text-ink">
              <li key={0}><span className="g-num" aria-hidden="true">1</span><span><b>Pick a text</b> for it to read, or paste your own.</span></li>
              <li key={1}><span className="g-num" aria-hidden="true">2</span><span><b>Press Start.</b> Choose Slow if you want to follow along step by step.</span></li>
              <li key={2}><span className="g-num" aria-hidden="true">3</span><span><b>Watch the blue line fall.</b> Lower means fewer wrong guesses about the next letter.</span></li>
              <li key={3}><span className="g-num" aria-hidden="true">4</span><span><b>Read what it writes.</b> Step 0 is gibberish. Real words start showing up after a few hundred steps.</span></li>
              <li key={4}><span className="g-num" aria-hidden="true">5</span><span><b>Break it on purpose:</b> drag the learning rate all the way right while it trains. Then press Reset and try again.</span></li>
            </ol>
            <p className="mt-2 text-xs text-muted">The yellow numbers mark each control below. Press Esc or Got it to hide them.</p>
          </div>
        )}
        <div className="text-sm font-medium text-ink">1. Choose what it reads</div>
        <div className="mt-1.5 flex flex-wrap gap-1.5" data-g={guide ? '1' : undefined}>
          {CORPORA.map((c) => (
            <button key={c.id} type="button" id={'corpus-' + c.id} aria-pressed={corpus === c.id} onClick={() => pick(c.id)}
              className={'rounded-lg border-[1.5px] px-3 py-1.5 text-sm font-semibold ' + (corpus === c.id ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-ink hover:border-ink')}>
              {c.label}
            </button>
          ))}
          <button type="button" id="corpus-custom" aria-pressed={corpus === 'custom'} onClick={() => pick('custom')}
            className={'rounded-lg border-[1.5px] px-3 py-1.5 text-sm font-semibold ' + (corpus === 'custom' ? 'border-ink bg-ink text-paper' : 'border-line bg-paper text-ink hover:border-ink')}>
            Paste your own
          </button>
        </div>
        {corpus === 'custom' && (
          <div className="mt-2">
            <label htmlFor="custom-text" className="sr-only">Your own training text</label>
            <textarea id="custom-text" aria-describedby="custom-help" rows={4} value={custom} onChange={(e) => setCustom(e.target.value)} spellCheck="false"
              placeholder="Paste any text here: an essay, song words you wrote, a chat with a friend..."
              className="w-full resize-y rounded-lg border-[1.5px] border-line bg-white px-3 py-2 font-mono text-[13px] leading-relaxed text-ink focus:border-ink" />
            <p id="custom-help" className="mt-1 text-xs text-muted">
              Paste at least {MIN_CHARS} characters (up to {fmtInt(MAX_CHARS)}). It learns English letters a–z, spaces and basic punctuation. Capitals become lowercase; anything else is left out. Your text stays in this browser tab.
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Btn variant="primary" onClick={useCustom}>Train on this text</Btn>
              <span className="font-mono text-xs text-muted">{plural(a.usable, 'usable character', 'usable characters')}{a.cut ? ' (cut off at ' + fmtInt(MAX_CHARS) + ')' : ''}</span>
            </div>
            {customErr && <p className="mt-1.5 text-sm font-medium text-bad" role="alert">{customErr}</p>}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="The network, left to right">
          <Box big={NET.T} small="letters in" />
          <span className="font-mono text-muted" aria-hidden="true">&gt;</span>
          <Box big={NET.T + ' x ' + NET.E} small="numbers" />
          <span className="font-mono text-muted" aria-hidden="true">&gt;</span>
          <Box big={NET.H} small="neurons" />
          <span className="font-mono text-muted" aria-hidden="true">&gt;</span>
          <Box big={info ? info.V : '...'} small="scores out" />
        </div>
        {notice && (
          <div className="mt-2 flex items-start gap-2 rounded-lg border-[1.5px] border-blue bg-blue/[0.06] px-3 py-1.5 text-sm text-ink" role="status">
            <span className="min-w-0 flex-1">{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="shrink-0 font-mono text-xs text-muted hover:text-ink" aria-label="Dismiss this notice">close</button>
          </div>
        )}
        <p className="mt-1.5 text-xs text-muted">
          Reading: <b className="text-ink">{active}</b>, {info ? fmtInt(info.nChars) : '...'} characters. Dials: <b className="font-mono text-ink">{info ? fmtInt(info.params) : '...'}</b>.
        </p>

        <div className="mt-3 text-sm font-medium text-ink">2. Train it</div>
        <div className="mt-1.5 grid items-end gap-x-4 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-wrap items-center gap-2" data-g={guide ? '2' : undefined}>
            <Btn variant="primary" className="min-w-[5.5rem]" onClick={() => send({ type: running ? 'pause' : 'start' })} disabled={!info}>
              {running ? 'Pause' : st && st.step > 0 ? 'Resume' : 'Start'}
            </Btn>
            <Btn variant="quiet" onClick={askReset} disabled={!info} style={armed ? { borderColor: 'var(--bad)', color: 'var(--bad)' } : undefined} aria-live="polite">
              {armed ? 'Discard training?' : 'Reset'}
            </Btn>
            <Segmented label="Training speed" idBase="speed" value={speed} onChange={(v) => { setSpeed(v); send({ type: 'set', speed: v }); }}
              options={[{ value: 'slow', label: 'Slow' }, { value: 'normal', label: 'Normal' }, { value: 'fast', label: 'Fast' }]} />
          </div>
          <div data-g={guide ? '5' : undefined}>
            <Slider id="train-lr" label="Learning rate" min={-3.5} max={-0.5} step={0.05} value={lrExp}
              onChange={(v) => { setLrExp(v); send({ type: 'set', lr: Math.pow(10, v) }); }}
              display={fmtLr(lr)} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 font-mono text-xs text-muted">
          <span>step <b className="text-sm tabular-nums text-ink">{st ? fmtInt(st.step) : 0}</b></span>
          <span>loss at start <b className="text-sm tabular-nums text-ink">{st ? fmtLoss(st.initLoss) : '...'}</b></span>
          <span>loss now <b className="text-sm tabular-nums text-blue">{st ? fmtLoss(st.evalTrain) : '...'}</b></span>
        </div>

        <div ref={boxRef} className="mt-1.5" data-g={guide ? '3' : undefined}>
          <canvas ref={canvasRef} style={{ width: '100%', height: H + 'px' }} className="block rounded-xl border-[1.5px] border-line bg-white" role="img"
            aria-label={'Loss curve. Step ' + (st ? st.step : 0) + ', loss ' + (st ? fmtLoss(st.loss) : 'not started')} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="inline-block h-[3px] w-5 bg-blue" />loss on the text it trains on</span>
          {(!info || info.nVal > 0) && <span className="inline-flex items-center gap-1.5"><span className="inline-block h-0 w-5 border-t-2 border-dashed border-muted" />loss on text it never trains on</span>}
          <span className="ml-auto font-mono">across: steps</span>
        </div>
        {info && info.nVal === 0 && (
          <p className="mt-1 text-xs text-muted">No dashed line this time: the dashed line needs a slice of text the network never trains on, and texts under 600 characters are too short to spare one.</p>
        )}

        <div className="mt-3 text-sm font-medium text-ink" data-g={guide ? '4' : undefined}>3. Watch what it writes <span className="font-normal text-muted">(a new sample every 100 steps, "/" is a line break)</span></div>
        <ul ref={listRef} tabIndex={0} aria-label="Samples written during training, oldest first" className="mt-1.5 max-h-[6rem] min-h-[4.6rem] overflow-y-auto rounded-xl border-[1.5px] border-ink bg-white px-3 py-1" aria-live="off">
          {samples.map((s) => sample(s))}
          {!samples.length && <li className="py-2 font-mono text-xs text-muted">Getting the network ready...</li>}
        </ul>
        {probe && (
          <div className="mt-3 grid items-start gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="text-sm text-ink">
              <div className="font-medium">4. Fill in the blank</div>
              <p className="mt-1 break-words font-mono text-[13px]">
                <span className="text-muted">...</span>{oneLine(probe.before)}<span className="rounded bg-hi px-1 font-semibold">{probe.truth === ' ' ? '_' : probe.truth}</span>
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                The real next letter is <b className="text-ink">"{probe.truth === ' ' ? '_' : probe.truth}"</b>, and the network gives it <b className="text-ink">{Math.round(probe.pTruth * 100)}%</b>. Loss is low when the real next letter gets a tall bar.
              </p>
            </div>
            <GuessBars guesses={probe} compact label="The network's guesses for the blank" />
          </div>
        )}

        {guard && (
          <div className="mt-3 rounded-lg border-[1.5px] border-bad bg-bad/10 px-3 py-2 text-sm text-ink" role="status">
            <b>Safety guard tripped at step {fmtInt(guard.atStep)}:</b> {guard.reason}. The network was reset to fresh random dials{running ? ' and training carried on from step 0' : ''}. The gradient check runs again on the new network.
          </div>
        )}
      </Panel>
  );

  const hood = (
      <details open className="rounded-2xl border-[1.5px] border-ink bg-card shadow-note">
        <summary className="cursor-pointer px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink">Under the hood</summary>
        <div className="space-y-4 border-t-[1.5px] border-ink p-4 text-sm">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">Gradient check</span>
              {gc && !gcBusy && (
                <span className={'rounded px-2 py-0.5 font-mono text-xs font-bold text-white ' + (gc.pass ? 'bg-good' : 'bg-bad')}>{gc.pass ? 'PASS' : 'FAIL'}</span>
              )}
              {gcBusy && <span className="font-mono text-xs text-muted">running...</span>}
              <Btn variant="quiet" className="ml-auto !min-h-[30px] !px-2.5 !py-1 !text-xs" disabled={!info || gcBusy}
                onClick={checkGradients}>Run again</Btn>
            </div>
            {gc && (
              <div className="mt-1.5">
                <div className="font-mono text-[13px] text-ink">
                  max relative error <b className={gc.pass ? 'text-good' : 'text-bad'}>{gc.maxRel.toExponential(2)}</b>
                  <span className="text-muted"> (must be below {gc.threshold.toExponential(0)})</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  Backprop's answer was compared with a slow, brute-force measurement on {gc.checked} dials of the live network at step {fmtInt(gc.atStep)}.
                  {gc.skipped > 0 ? ' ' + plural(gc.skipped, 'dial was', 'dials were') + ' skipped because ' + (gc.skipped === 1 ? 'its slope was' : 'their slope was') + ' too close to zero to measure.' : ''} Took {Math.round(gc.ms)} ms.
                </p>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full min-w-[300px] font-mono text-xs tabular-nums">
                    <thead><tr className="text-left text-muted"><th className="py-0.5 font-normal">weights</th><th className="font-normal">checked</th><th className="text-right font-normal">max rel. error</th></tr></thead>
                    <tbody>
                      {gc.rows.map((r) => (
                        <tr key={r.name} className="border-t border-line text-ink"><td className="py-0.5">{r.name}</td><td>{r.checked}</td><td className="text-right">{r.maxRel.toExponential(2)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-line pt-3">
            <div className="font-semibold text-ink">Parameters: <span className="font-mono">{info ? fmtInt(info.params) : '...'}</span></div>
            {info && (
              <div className="mt-1 overflow-x-auto">
                <table className="w-full min-w-[300px] font-mono text-xs tabular-nums">
                  <thead><tr className="text-left text-muted"><th className="py-0.5 font-normal">weights</th><th className="font-normal">shape</th><th className="text-right font-normal">dials</th></tr></thead>
                  <tbody>
                    {info.tensors.map((t) => (
                      <tr key={t.name} className="border-t border-line text-ink"><td className="py-0.5">{t.name}</td><td className="text-muted">{t.shape}</td><td className="text-right">{fmtInt(t.size)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-line pt-3">
            <div>
              <div className="font-semibold text-ink">Speed</div>
              <div className="font-mono text-xl tabular-nums text-ink">{st && st.sps > 0 ? fmtInt(st.sps) : '0'}<span className="text-xs text-muted"> steps/s</span></div>
              <div className="text-xs text-muted">{info ? info.batch : 32} examples per step</div>
            </div>
            <div>
              <div className="font-semibold text-ink">Runs in</div>
              <div className="font-mono text-sm text-ink">{info ? (info.mode === 'worker' ? 'a Web Worker' : 'the page itself') : '...'}</div>
              <div className="text-xs text-muted">{info && info.mode === 'worker' ? 'Training never blocks scrolling.' : 'A few milliseconds per frame.'}</div>
            </div>
          </div>

          <div className="border-t border-line pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-ink">NaN / Infinity guard</span>
              <span className="rounded bg-ink px-2 py-0.5 font-mono text-xs text-paper">armed</span>
              <span className="font-mono text-xs text-muted">trips: {guard ? guard.trips : 0}</span>
              <Btn variant="quiet" className="ml-auto !min-h-[30px] !px-2.5 !py-1 !text-xs" disabled={!info} onClick={() => send({ type: 'poison' })}>Break a dial on purpose</Btn>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Every step checks that the loss is a normal number, and every 20 steps checks every dial. If anything is NaN or Infinity, the network is rebuilt from fresh random dials. The button sets one dial to NaN so you can watch that happen.
            </p>
          </div>
        </div>
      </details>
  );

  return (
    <Chapter
      n={5}
      kicker="the main event"
      title="Train it yourself"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>Nobody taught it spelling. It guessed, measured its mistakes, and nudged its dials downhill.</Takeaway>
          {hood}
          <TryThis>
            Set the speed to <b>Slow</b>, press <b>Start</b>, and find the first sample with a real word in it. Then drag the learning rate all the way to the right while it trains and watch the blue line. After that, press <b>Reset</b> and try a different text.
          </TryThis>
          <Simplified>
            With the built-in texts, this network has more dials than its text has letters, so it mostly memorises. The dashed line shows that: it stops falling, then climbs, while the blue line keeps dropping. More on this under "Memorising" at the bottom of the page.
          </Simplified>
          <Engineers>
            <p>A character-level MLP language model in the style of Bengio et al. (2003). Everything is plain JavaScript on Float64Array.</p>
            <Eq>{`x      = concat(E[c1..c${NET.T}])          E: V x ${NET.E}     -> ${NET.T * NET.E} inputs
h      = tanh(W1 x + b1)            W1: ${NET.H} x ${NET.T * NET.E}
logits = W2 h + b2                  W2: V x ${NET.H}
loss   = mean over batch of -log softmax(logits)[target]`}</Eq>
            <p>Backward pass, per example, with B the batch size:</p>
            <Eq>{`dlogits = (softmax(logits) - onehot(target)) / B
dW2 += dlogits h^T      db2 += dlogits      dh = W2^T dlogits
dz   = dh * (1 - h^2)
dW1 += dz x^T           db1 += dz           dx = W1^T dz
dE[c_t] += dx[slice t]`}</Eq>
            <p>
              Optimiser: Adam with beta1 = 0.9, beta2 = 0.999, epsilon = 1e-8 and bias correction. Batch size 32, sampled uniformly from the training positions. Initial weights are Gaussian: embedding std 0.5, W1 std 1/sqrt(fan-in), W2 std 0.5/sqrt(fan-in), biases zero.
             Unlike the plain gradient descent in chapter 4, the size of an Adam step depends very little on how steep the slope is: each dial moves by roughly the learning rate, in the direction of its averaged slope.</p>
            <p>
              <b>Gradient check.</b> For a fixed batch of 16 examples, each sampled parameter is moved by plus and minus epsilon = 1e-4 and the loss is recomputed with the same forward function training uses.
            </p>
            <Eq>{`numeric  = (L(theta + eps) - L(theta - eps)) / (2 eps)
relative = |analytic - numeric| / (|analytic| + |numeric|)`}</Eq>
            <p>
              It samples up to 40 parameters from each of the five tensors (embedding rows are taken from tokens present in the batch, since other rows have zero gradient). Parameters with |analytic| + |numeric| below 1e-6 are skipped, because finite differences cannot resolve them. It passes when the largest relative error is below 1e-5.
            </p>
            <p>
              <b>Curves.</b> Blue is an exponential moving average (0.96) of the batch loss. The dashed line is the loss on the last 10% of the text, which is never used for training, measured every 100 steps on up to 200 positions. "Loss now" is measured on a fixed set of 200 training positions. Samples use temperature 0.8.
             Texts under 600 characters keep no held-out slice, so they get no dashed line. The fill-in-the-blank bars are the softmax probabilities (temperature 1) at one fixed position in the training text, refreshed with every sample; the loss at that position is -log p(right letter).</p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        Time to put the pieces together. This network reads 8 letters and guesses the 9th. Each letter becomes 12 numbers (chapter 2). Those feed 96 neurons (chapter 3). The neurons vote on what comes next.
      </p>
      <p>
        It starts with every dial set at random, so its first writing is pure noise. Look at the sample marked <b>step 0</b>.
      </p>
      <p>
        Press <b>Start</b>. Each step, the network guesses the next letter for 32 spots in the text, measures its loss, and rolls every dial a little downhill (chapter 4). Loss is high when the network gave the right letter a low chance. The blue line is that loss. The dotted line near the top is what pure guessing would score.
      </p>
      <p>
        The dashed line is the loss on a slice of the text the network never trains on. If the blue line keeps falling but the dashed line stops, the network is memorising its text, not learning to write.
      </p>
      <p>
        Keep an eye on the samples. First come the right letters in the wrong order. Then spaces land in sensible places. Then short words appear, and after a while whole phrases.
      </p>
    </Chapter>
  );
}
