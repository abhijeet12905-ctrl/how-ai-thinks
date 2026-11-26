import { CORPORA, NET } from './data.js';
import { Core, useEngine, useReducedMotion, GuessBars, Panel, Btn, Chapter, Simplified, Engineers, Eq, fmtInt, fmtLoss } from './ui.jsx';

const { useState, useEffect, useRef, useCallback } = React;

export const HOOK_TEXT = CORPORA.map((c) => c.text).join('\n\n');
const TRAIN_MS = 20000;
const STARTERS = ['the fox ', 'i like the ', 'a small red '];

export function Hook({ onInfo }) {
  const [info, setInfo] = useState(null);
  const [st, setSt] = useState(null);
  const [everDone, setEverDone] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [asked, setAsked] = useState('');
  const [out, setOut] = useState('');
  const [shown, setShown] = useState(0);
  const [age, setAge] = useState(0);
  const [guesses, setGuesses] = useState(null);
  const [note, setNote] = useState('');
  const run = useRef(0);
  const probId = useRef(0);
  const reqId = useRef(0);
  const bornAt = useRef(0);
  const debounce = useRef(null);
  const reduced = useReducedMotion();
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  const send = useEngine((m) => {
    if (m.run !== undefined && m.run !== run.current) return; // from a network that was replaced
    if (m.type === 'ready') { setInfo(m); if (onInfo) onInfo(m); }
    else if (m.type === 'stats') {
      setSt({ step: m.step, trainedMs: m.trainedMs, limitMs: m.limitMs, running: m.running, evalTrain: m.evalTrain, evalVal: m.evalVal, initLoss: m.initLoss, sps: m.sps });
      if (m.done) setEverDone(true);
    } else if (m.type === 'probs' && m.id === probId.current) {
      setGuesses({ prompt: m.prompt, result: m.result });
    } else if (m.type === 'generated' && m.id === reqId.current) {
      setOut(m.text);
      setShown(reducedRef.current ? m.text.length : 0);
      setAge(Math.max(1, Math.round((Date.now() - bornAt.current) / 1000)));
    }
  });

  const boot = useCallback(() => {
    if (debounce.current) clearTimeout(debounce.current);
    reqId.current++;
    bornAt.current = Date.now();
    run.current++;
    setEverDone(false); setPrompt(''); setAsked(''); setOut(''); setShown(0); setSt(null); setGuesses(null); setNote('');
    send({ type: 'init', run: run.current, text: HOOK_TEXT, cfg: NET, seed: 1, lr: 0.006, speed: 'fast', limitMs: TRAIN_MS, autostart: true });
  }, [send]);

  useEffect(() => { boot(); return () => { if (debounce.current) clearTimeout(debounce.current); }; }, [boot]);

  const ask = useCallback((text) => {
    // The model only knows the characters in its training text. Keep the rest
    // out, and say so instead of changing the prompt silently.
    const vocab = info ? info.vocab : '';
    const raw = String(text);
    const dropped = [];
    // whole letters, so Hindi vowel signs stay attached to their letter
    const pieces = typeof Intl !== 'undefined' && Intl.Segmenter
      ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(raw.toLowerCase()), (x) => x.segment)
      : Array.from(raw.toLowerCase());
    for (const ch of pieces) {
      if (/\s/.test(ch)) continue;
      const n = Core.normalizeText(ch);
      if (!n || (vocab && vocab.indexOf(n) < 0)) { if (dropped.indexOf(ch) < 0) dropped.push(ch); }
    }
    let clean = Core.cleanPrompt(raw).replace(/\n+/g, ' ');
    if (vocab) clean = Array.from(clean).filter((c) => c === ' ' || vocab.indexOf(c) >= 0).join('');
    clean = clean.replace(/ +/g, ' ').replace(/^ /, '');
    const caps = /[A-Z]/.test(raw);
    const parts = [];
    if (caps) parts.push('capitals became lowercase');
    if (dropped.length) parts.push('it left out ' + dropped.slice(0, 6).map((c) => '"' + c + '"').join(' ') + (dropped.length > 6 ? ' and more' : ''));
    setNote(parts.length ? 'This tiny model only knows lowercase English letters, spaces and basic punctuation, so ' + parts.join(', and ') + '.' : '');
    if (!clean.trim()) { setAsked(''); setOut(''); setGuesses(null); return; }
    reqId.current++;
    probId.current++;
    setAsked(clean); setOut(''); setShown(0); setGuesses(null);
    send({ type: 'generate', id: reqId.current, prompt: clean, n: 90, temp: 0.75 });
    send({ type: 'probs', id: probId.current, prompt: clean });
  }, [send, info]);

  // reveal the continuation one letter at a time
  useEffect(() => {
    if (shown >= out.length) return undefined;
    const t = setTimeout(() => setShown((s) => s + 1), 28);
    return () => clearTimeout(t);
  }, [shown, out]);

  const onType = (v) => {
    setPrompt(v);
    if (debounce.current) clearTimeout(debounce.current);
    debounce.current = setTimeout(() => ask(v), 650);
  };

  const progress = st ? Math.min(1, st.limitMs > 0 ? st.trainedMs / st.limitMs : 1) : 0;
  const revealed = everDone && asked && out.length > 0 && shown >= out.length;
  const ageText = age <= 90 ? age + ' seconds ago' : 'a few minutes ago';

  const panel = (
    <Panel fig="0" title="A brand-new brain" onReset={boot} resetLabel="Start over">
      {!everDone && (
        <div>
          <p className="text-[1.05rem] leading-relaxed text-ink">
            Something is warming up in the background while you read.
          </p>
          <div className="mt-4 h-2.5 overflow-hidden rounded-full border-[1.5px] border-ink bg-paper" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)} aria-label="Warm-up progress">
            <div className="h-full bg-blue" style={{ width: (progress * 100).toFixed(1) + '%', transition: 'width 200ms linear' }} />
          </div>
          <div className="mt-2 flex justify-between font-mono text-xs tabular-nums text-muted">
            <span>{st ? 'practice round ' + fmtInt(st.step) : 'starting'}</span>
            <span>{Math.round(progress * 100)}%</span>
          </div>
          <div className="mt-5 rounded-xl border-[1.5px] border-dashed border-line px-4 py-6 text-center text-muted">
            The box for your sentence appears here in about 20 seconds.
          </div>
        </div>
      )}

      {everDone && (
        <div>
          <label htmlFor="hook-input" className="block font-display text-2xl font-semibold leading-tight text-ink">
            Type the start of a sentence.
          </label>
          <div className="mt-3 flex gap-2">
            <input
              id="hook-input" type="text" value={prompt} autoComplete="off" spellCheck="false" maxLength={60}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { if (debounce.current) clearTimeout(debounce.current); ask(prompt); } }}
              placeholder="the fox ..."
              className="min-w-0 flex-1 rounded-lg border-[1.5px] border-ink bg-white px-3 py-2.5 font-mono text-base text-ink placeholder:text-muted/60"
            />
            <Btn variant="primary" onClick={() => { if (debounce.current) clearTimeout(debounce.current); ask(prompt || STARTERS[0]); if (!prompt) setPrompt(STARTERS[0]); }}>
              Continue
            </Btn>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span>or pick one:</span>
            {STARTERS.map((s) => (
              <button
                key={s} type="button"
                onClick={() => { if (debounce.current) clearTimeout(debounce.current); setPrompt(s); ask(s); }}
                className="rounded-md border-[1.5px] border-line bg-paper px-2 py-0.5 font-mono text-[13px] text-ink hover:border-ink"
              >
                {s.trim()}
              </button>
            ))}
          </div>

          <div className="mt-4 min-h-[7.5rem] rounded-xl border-[1.5px] border-ink bg-white px-4 py-3" aria-live="polite">
            {asked ? (
              <p className="whitespace-pre-wrap break-words font-mono text-[1.02rem] leading-relaxed">
                <span className="text-ink">{asked}</span>
                <span className="text-blue">{out.slice(0, shown)}</span>
                {shown < out.length && <span className="caret" aria-hidden="true" />}
              </p>
            ) : (
              <p className="font-mono text-sm text-muted">Your words appear here in black. The brain adds the blue letters, one at a time.</p>
            )}
          </div>

          {note && <p className="mt-2 text-sm text-muted" role="status">{note}</p>}

          {revealed && guesses && (
            <div className="mt-4">
              <div className="text-sm font-medium text-ink">
                Its top guesses for the letter right after "<span className="font-mono">{guesses.prompt.replace(/ $/, '_')}</span>":
              </div>
              <div className="mt-2"><GuessBars guesses={guesses.result} label="The network's top guesses for the next letter" /></div>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Each blue letter is picked by a dice roll weighted towards the tall bars. Training makes the real next letter's bar taller: loss is low when the real next letter gets a tall bar.
              </p>
            </div>
          )}

          {revealed && (
            <div className="mt-4 rounded-xl bg-hi px-4 py-3">
              <p className="font-display text-xl font-semibold leading-snug text-ink">
                This brain didn't exist {ageText}. It learned the patterns of what it read while you were reading. Let's find out how.
              </p>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <Btn onClick={() => ask(asked || prompt || STARTERS[0])} disabled={!asked}>Write it again</Btn>
            <Btn onClick={() => send({ type: 'start', ms: 10000 })} disabled={st && st.running}>
              {st && st.running ? 'Training...' : 'Train 10 more seconds'}
            </Btn>
          </div>

          {info && st && (
            <div className="mt-4 border-t-[1.5px] border-line pt-3">
              <dl className="grid grid-cols-3 gap-x-4 gap-y-2 font-mono text-xs text-muted">
                <div><dt>dials</dt><dd className="text-sm tabular-nums text-ink">{fmtInt(info.params)}</dd></div>
                <div><dt>practice rounds</dt><dd className="text-sm tabular-nums text-ink">{fmtInt(st.step)}</dd></div>
                <div><dt>letters read</dt><dd className="text-sm tabular-nums text-ink">{fmtInt(info.nChars)}</dd></div>
              </dl>
              <dl className="mt-2 space-y-1 font-mono text-xs text-muted">
                <div className="flex flex-wrap justify-between gap-x-3"><dt>loss on text it read</dt><dd className="tabular-nums text-ink">{fmtLoss(st.initLoss)} at the start, <b className="text-blue">{fmtLoss(st.evalTrain)}</b> now</dd></div>
                <div className="flex flex-wrap justify-between gap-x-3"><dt>loss on text it never saw</dt><dd className="tabular-nums text-ink"><b>{fmtLoss(st.evalVal)}</b> now (pure guessing: {fmtLoss(info.uniform)})</dd></div>
              </dl>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Loss is high when the model gave the right next letter a low chance, and zero when it was completely sure and right every time. Low on text it read, high on text it never saw: it has mostly memorised what it read, so anything new trips it up.
              </p>
            </div>
          )}
          <div className="mt-3">
            <Simplified>
              It has only read {info ? fmtInt(info.nChars) : 'a few thousand'} letters of rhymes, a short story and plain sentences written for this page, all in lowercase. So it writes in that style and makes spelling slips.
            </Simplified>
          </div>
        </div>
      )}
    </Panel>
  );

  return (
    <Chapter
      n={0}
      pinned={false}
      kicker="about 10 minutes, hands on"
      title="How AI Thinks"
      lead="You are about to build a tiny AI, watch it learn, and see why it works. No maths beyond adding and multiplying."
      panel={panel}
      wrap={
        <React.Fragment>
          <p className="text-[1.08rem] leading-[1.7] text-ink">
            Scroll down when you are ready. Every chapter has one idea and one thing to play with.
          </p>
          <Engineers>
            <p>
              A character-level multilayer perceptron started training the moment this page opened, in a Web Worker so the page stays smooth. It reads the previous {NET.T} characters and predicts the next one.
            </p>
            <Eq>{`x      = concat(E[c1], ..., E[c${NET.T}])     E: V x ${NET.E}
h      = tanh(W1 x + b1)               ${NET.H} hidden units
logits = W2 h + b2                     V outputs
p      = softmax(logits)
loss   = -log p[next character]`}</Eq>
            <p>
              Optimiser: Adam, learning rate 0.006, batch size 32, about 20 seconds of wall-clock time. Sampling temperature is 0.75, which sharpens the probabilities a little before each dice roll; the guess bars show the raw probabilities (temperature 1). Both loss figures are mean cross-entropy in nats: one on a fixed set of 200 training positions, one on the last 10% of the text, which is never trained on. Forward pass, backpropagation and Adam are written by hand on Float64Array. Chapter 5 shows a gradient check.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        When you type on a phone, it suggests the next word. An AI like Claude does a grown-up version of the same trick: it looks at what has been written so far and guesses what comes next. Then it does that again, and again.
      </p>
      <p>
        That sounds too simple to be true. So this page does not ask you to believe it. A small one is being built in your browser right now, and in a moment you can test it yourself.
      </p>
    </Chapter>
  );
}
