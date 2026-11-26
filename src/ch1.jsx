import { COUNT_TEXT } from './data.js';
import { useReducedMotion, Panel, Btn, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis } from './ui.jsx';

const { useState, useEffect, useRef, useMemo, useCallback } = React;

const ALPHA = ' abcdefghijklmnopqrstuvwxyz';
const N = 27;
const show = (i) => (i === 0 ? '_' : ALPHA[i]);
const name = (i) => (i === 0 ? 'a space' : '"' + ALPHA[i] + '"');
const cleanText = (t) => t.toLowerCase().replace(/[^a-z]+/g, ' ').replace(/ +/g, ' ').trim();

function countPairs(t) {
  const c = new Int32Array(N * N);
  for (let i = 0; i + 1 < t.length; i++) c[ALPHA.indexOf(t[i]) * N + ALPHA.indexOf(t[i + 1])]++;
  return c;
}

function sampleRow(counts, row, rnd) {
  let total = 0;
  for (let j = 0; j < N; j++) total += counts[row * N + j];
  if (total === 0) return -1;
  let u = rnd * total;
  for (let j = 0; j < N; j++) { u -= counts[row * N + j]; if (u < 0) return j; }
  return N - 1;
}

export function Counting() {
  const [text, setText] = useState(COUNT_TEXT);
  const [sel, setSel] = useState(ALPHA.indexOf('q'));
  const [hover, setHover] = useState(null);
  const [gen, setGen] = useState('');
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const svgRef = useRef(null);
  const reduced = useReducedMotion();

  const clean = useMemo(() => cleanText(text), [text]);
  const counts = useMemo(() => countPairs(clean), [clean]);
  const max = useMemo(() => { let m = 1; for (let i = 0; i < counts.length; i++) if (counts[i] > m) m = counts[i]; return m; }, [counts]);

  const stop = useCallback(() => { if (timer.current) clearTimeout(timer.current); timer.current = null; setBusy(false); }, []);
  useEffect(() => stop, [stop]);

  const reset = () => { stop(); setText(COUNT_TEXT); setSel(ALPHA.indexOf('q')); setGen(''); setHover(null); };

  const generate = () => {
    stop();
    let row = sel;
    let rowTotal = 0;
    for (let j = 0; j < N; j++) rowTotal += counts[row * N + j];
    if (rowTotal === 0) row = ALPHA.indexOf('t');
    let s = ALPHA[row] === ' ' ? '' : ALPHA[row];
    const LEN = 70;
    const step = () => {
      let next = sampleRow(counts, row, Math.random());
      if (next < 0) next = 0; // a letter nothing ever followed: start a new word
      s += ALPHA[next];
      row = next;
      return s.length < LEN;
    };
    if (reduced) {
      while (step()) { /* run to the end */ }
      setGen(s); setSel(row);
      return;
    }
    setBusy(true); setGen(s);
    const tick = () => {
      const more = step();
      setGen(s); setSel(row);
      if (more) timer.current = setTimeout(tick, 75); else { timer.current = null; setBusy(false); }
    };
    timer.current = setTimeout(tick, 75);
  };

  const cellAt = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * (N + 1)) - 1;
    const y = Math.floor(((e.clientY - r.top) / r.height) * (N + 1)) - 1;
    if (y < 0 || y >= N) return null;
    return { row: y, col: x >= 0 && x < N ? x : -1 };
  };

  const cells = useMemo(() => {
    const out = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const v = counts[r * N + c];
        out.push(
          <rect
            key={r * N + c} x={c + 1.04} y={r + 1.04} width={0.92} height={0.92} rx={0.12}
            fill={v ? '#2F5BFF' : '#1B1B1F'} fillOpacity={v ? 0.16 + 0.84 * Math.sqrt(v / max) : 0.035}
          />
        );
      }
    }
    return out;
  }, [counts, max]);

  const rowTotal = useMemo(() => { let t = 0; for (let j = 0; j < N; j++) t += counts[sel * N + j]; return t; }, [counts, sel]);
  const top = useMemo(() => {
    const arr = [];
    for (let j = 0; j < N; j++) if (counts[sel * N + j] > 0) arr.push({ j, v: counts[sel * N + j] });
    arr.sort((a, b) => b.v - a.v);
    return arr.slice(0, 5);
  }, [counts, sel]);

  const status = hover && hover.col >= 0
    ? name(hover.row) + ' then ' + name(hover.col) + ': ' + counts[hover.row * N + hover.col] + ' times'
    : 'Tap a row (or use the arrow keys) to see what follows that letter.';

  const panel = (
    <Panel fig="1" title="Which letter follows which" onReset={reset}>
      <label htmlFor="count-text" className="mb-1 block text-sm font-medium text-ink">The text being counted (you can edit it)</label>
      <textarea
        id="count-text" value={text} rows={2} maxLength={700} spellCheck="false"
        onChange={(e) => { stop(); setGen(''); setText(e.target.value); }}
        className="w-full resize-y rounded-lg border-[1.5px] border-line bg-white px-3 py-2 font-mono text-[13px] leading-relaxed text-ink focus:border-ink"
      />
      <div className="mt-3 grid gap-4 sm:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
        <div>
          <div className="mb-1 flex justify-between font-mono text-[10px] uppercase tracking-wider text-muted">
            <span>rows: this letter</span><span>columns: the next letter</span>
          </div>
          <svg
            ref={svgRef} viewBox={'0 0 ' + (N + 1) + ' ' + (N + 1)} className="block w-full cursor-pointer select-none"
            role="img" tabIndex={0}
            aria-label={'Table of how often each letter follows each other letter. Selected row: ' + name(sel) + '. Use the up and down arrow keys to pick a row.'}
            onKeyDown={(e) => {
              const k = { ArrowUp: -1, ArrowDown: 1, Home: -N, End: N }[e.key];
              if (k === undefined) return;
              e.preventDefault(); stop();
              setSel((r) => Math.max(0, Math.min(N - 1, r + k)));
            }}
            onClick={(e) => { const c = cellAt(e); if (c) { stop(); setSel(c.row); } }}
            onMouseMove={(e) => setHover(cellAt(e))}
            onMouseLeave={() => setHover(null)}
          >
            {Array.from({ length: N }, (_, i) => (
              <React.Fragment key={i}>
                <text x={i + 1.5} y={0.74} textAnchor="middle" fontSize={0.7} fontFamily="JetBrains Mono, monospace" fill="#6B6A73">{show(i)}</text>
                <text x={0.5} y={i + 1.75} textAnchor="middle" fontSize={0.7} fontFamily="JetBrains Mono, monospace" fill={i === sel ? '#1B1B1F' : '#6B6A73'} fontWeight={i === sel ? 700 : 400}>{show(i)}</text>
              </React.Fragment>
            ))}
            {cells}
            <rect x={0.06} y={sel + 1} width={N + 0.9} height={1} rx={0.18} fill="#FFD23F" fillOpacity={0.28} stroke="#1B1B1F" strokeWidth={0.07} style={{ transition: reduced ? 'none' : 'y 60ms linear' }} />
          </svg>
          <div className="mt-1 min-h-[1.25rem] font-mono text-xs text-muted">{status}</div>
        </div>
        <div>
          <div className="text-sm font-medium text-ink">After {name(sel)} comes:</div>
          {rowTotal === 0 && <p className="mt-2 text-sm text-muted">Nothing. This letter is never followed by anything in the text.</p>}
          <ul className="mt-2 space-y-1.5">
            {top.map((t) => (
              <li key={t.j} className="flex items-center gap-2 font-mono text-xs tabular-nums">
                <span className="w-4 text-center text-sm text-ink">{show(t.j)}</span>
                <span className="h-3 flex-1 overflow-hidden rounded-sm bg-paper">
                  <span className="block h-full bg-blue" style={{ width: (t.v / rowTotal) * 100 + '%' }} />
                </span>
                <span className="w-[4.5rem] text-right text-muted">{Math.round((t.v / rowTotal) * 100)}% ({t.v})</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">"_" means a space.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Btn variant="primary" onClick={generate} disabled={busy || clean.length < 2}>{busy ? 'Writing...' : 'Generate'}</Btn>
        <span className="text-sm text-muted">Starts from the selected letter and rolls dice using the table.</span>
      </div>
      <div className="mt-3 min-h-[4.5rem] rounded-xl border-[1.5px] border-ink bg-white px-4 py-3 font-mono text-[0.98rem] leading-relaxed text-blue" aria-live="polite">
        {gen || <span className="text-sm text-muted">Text made from the counts appears here.</span>}
        {busy && <span className="caret" aria-hidden="true" />}
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={1}
      kicker="the simplest possible guesser"
      title="Guessing the next letter"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>That's already a (bad) language model.</Takeaway>
          <TryThis>
            Tap the <b>q</b> row. One letter follows it every single time. Then tap <b>t</b> and see how much less sure the table is. Last, delete the text and type your own name ten times. What has the table learned now?
          </TryThis>
          <Simplified>
            This table looks only one letter back. That is why its words fall apart after two or three letters.
          </Simplified>
          <Engineers>
            <p>This is a bigram model, a first-order Markov chain over 27 symbols (a to z plus space).</p>
            <Eq>{`P(next = b | current = a) = count(a, b) / sum_k count(a, k)`}</Eq>
            <p>
              Generation samples from that row, then moves to the row of the letter it just picked. Looking further back with a table gets out of hand quickly: 8 letters of context would need 27^8 = 282,429,536,481 rows. The network in chapter 5 replaces the table with a function that has about 12,000 adjustable numbers and still looks 8 letters back.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        Here is the cheapest way to guess the next letter. Take some text and count. How often does <b>h</b> come after <b>t</b>? How often does <b>u</b> come after <b>q</b>?
      </p>
      <p>
        Every square in the grid is one of those counts. A darker blue square means that pair of letters showed up more often.
      </p>
      <p>
        Now press <b>Generate</b>. The page picks a letter, looks along its row, and rolls weighted dice to choose the next one. Then it jumps to that letter's row and repeats. Watch the yellow bar jump around.
      </p>
      <p>
        The result is nonsense, but it is nonsense with the right flavour. You get "th" and "qu" and words that end in "e". Nobody typed in a spelling rule. The counts did it.
      </p>
    </Chapter>
  );
}
