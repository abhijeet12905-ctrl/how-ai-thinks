import { SCALE } from './data.js';
import { Panel, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis, fmtInt, fmtBig } from './ui.jsx';

const { useState } = React;

const LOG_MIN = 3, LOG_MAX = 13;
const TICKS = [{ p: 3, t: 'thousand' }, { p: 6, t: 'million' }, { p: 9, t: 'billion' }, { p: 12, t: 'trillion' }];
const pct = (params) => ((Math.log10(params) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100;

function stack(sheets) {
  const mm = sheets * 0.1; // one sheet of office paper is about 0.1 mm thick
  if (mm < 10) return mm.toFixed(1) + ' mm';
  if (mm < 1000) return Math.round(mm / 10) + ' cm';
  if (mm < 1e6) return (mm / 1000).toFixed(mm < 1e5 ? 1 : 0) + ' m';
  return (mm / 1e6).toFixed(1) + ' km';
}

export function Scale({ toy }) {
  const [i, setI] = useState(0);
  const toyParams = toy ? toy.params : 12364;
  const s = SCALE[i];
  const params = s.id === 'toy' ? toyParams : s.params;
  const known = params !== null;
  const ratio = known ? params / toyParams : null;

  const panel = (
    <Panel fig="7" title="From this toy to Claude" onReset={() => setI(0)}>
      <label htmlFor="scale-slider" className="block text-sm font-medium text-ink">Drag to scale up</label>
      <input id="scale-slider" type="range" min={0} max={SCALE.length - 1} step={1} value={i} onChange={(e) => setI(parseInt(e.target.value, 10))} className="mt-1 w-full" />
      <div className="mt-1 grid font-mono text-[10px] text-muted" style={{ gridTemplateColumns: 'repeat(' + SCALE.length + ', minmax(0, 1fr))' }}>
        {SCALE.map((x, k) => (
          <button key={x.id} type="button" onClick={() => setI(k)}
            className={'px-0.5 py-1 ' + (k === 0 ? 'text-left' : k === SCALE.length - 1 ? 'text-right' : 'text-center') + (k === i ? ' font-bold text-blue' : ' hover:text-ink')}>
            {x.year}
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-display text-2xl font-semibold leading-tight text-ink">{s.name}</h3>
        <span className="font-mono text-xs uppercase tracking-wider text-muted">{s.year}</span>
      </div>

      <div className="mt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm font-medium text-ink">Dials (parameters)</span>
          <span className="font-mono text-lg font-semibold tabular-nums text-blue">{known ? fmtBig(params) : 'not published'}</span>
        </div>
        <div className="relative mt-1 h-6 overflow-hidden rounded-md border-[1.5px] border-ink bg-white">
          {known
            ? <div className="h-full bg-blue" style={{ width: pct(params).toFixed(2) + '%', transition: 'width 450ms ease' }} />
            : <div className="hatch absolute inset-y-0 right-0" style={{ left: pct(1e11).toFixed(2) + '%' }} />}
          {TICKS.map((t) => <div key={t.p} className="absolute inset-y-0 w-px bg-ink/25" style={{ left: ((t.p - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100 + '%' }} />)}
        </div>
        <div className="relative h-4 font-mono text-[10px] text-muted">
          {TICKS.map((t) => <span key={t.p} className="absolute -translate-x-1/2" style={{ left: ((t.p - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 100 + '%' }}>{t.t}</span>)}
        </div>
        <p className="mt-1 text-xs text-muted">Each mark is 1,000 times the one before it.</p>
      </div>

      <div className="mt-3 rounded-xl bg-hi/50 px-3 py-2.5 text-[0.95rem] leading-relaxed text-ink">
        {s.id === 'toy' && <span>Print this toy's dials on <b>one sheet of paper</b>. Keep that sheet in mind as you drag.</span>}
        {s.id !== 'toy' && known && (
          <span>
            That is <b className="font-mono">{fmtInt(ratio)}</b> times the toy. At one sheet of paper per toy, the stack would be <b>{stack(ratio)}</b> tall.
          </span>
        )}
        {!known && s.id !== 'toy' && (
          <span>The companies that build these models do not publish their size. Outside estimates start in the hundreds of billions of dials. Nobody outside the labs can measure the paper stack.</span>
        )}
      </div>

      <dl className="mt-3 divide-y divide-line border-y-[1.5px] border-line text-[0.95rem]">
        <div className="grid gap-x-3 py-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]"><dt className="text-sm font-medium text-muted">Text it learned from</dt><dd className="text-ink">{s.data}</dd></div>
        <div className="grid gap-x-3 py-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]"><dt className="text-sm font-medium text-muted">Computer power</dt><dd className="text-ink">{s.compute}</dd></div>
        <div className="grid gap-x-3 py-2 sm:grid-cols-[9.5rem_minmax(0,1fr)]"><dt className="text-sm font-medium text-muted">What shows up</dt><dd className="font-medium text-ink">{s.emerges}</dd></div>
      </dl>
      <div className="mt-3">
        <Simplified>
          Size is not the whole story. Better designs, cleaner data and longer training also matter, and a smaller model can beat a bigger one.
        </Simplified>
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={7}
      kicker="same recipe, bigger kitchen"
      title="From toy to Claude"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>Same recipe as your toy: guess what comes next, measure the mistake, nudge the dials. Just vastly more of everything, and assistants like Claude then get further training on top.</Takeaway>
          <div className="rounded-xl border-[1.5px] border-ink bg-card px-4 py-3">
            <div className="mb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">The honest part</div>
            <p className="text-[1.02rem] leading-relaxed text-ink">
              We can read every single number inside these models. We still cannot fully explain how those numbers add up to what the model does. Working that out is an open research field called interpretability.
            </p>
          </div>
          <TryThis>
            Drag slowly from 2019 to 2020 and watch the paper stack. Then scroll back to chapter 5 and look at your own network's dial count again.
          </TryThis>
          <Engineers>
            <p>What stays the same from the toy to published large models: next-token prediction, cross-entropy loss, backpropagation, an Adam-family optimiser. Anthropic has not published Claude's architecture, size or training details, so the right-hand column describes published models in general.</p>
            <p>What changes:</p>
            <Eq>{`tokens        characters            ->  sub-word pieces (tens of thousands of them)
context       8 characters          ->  up to hundreds of thousands of tokens
architecture  one tanh MLP layer    ->  many Transformer layers (attention + MLP)
training      seconds, one CPU core ->  weeks to months on thousands of GPUs
afterwards    nothing               ->  fine-tuning, feedback and safety training`}</Eq>
            <p>
              Sources for the figures: Vaswani et al. 2017 (65M parameters, 4.5M sentence pairs, 8 GPUs for 12 hours); OpenAI's GPT-2 release (1.5B parameters, 40 GB of text from 8 million pages); Brown et al. 2020 (175B parameters, 300 billion training tokens, several thousand petaflop/s-days); Meta's Llama 3.1 announcement (405B parameters, over 15 trillion tokens, over 16,000 H100 GPUs). Anthropic, OpenAI and Google do not publish parameter counts for their flagship assistant models.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        Your network has about 12,000 dials and read a few thousand letters. It can spell a little.
      </p>
      <p>
        Now keep the recipe and make everything bigger. More dials. More text. More computers. Swap the simple middle layer for stacks of attention from chapter 6.
      </p>
      <p>
        Drag the slider and watch what grows. The surprising part is the last row. Nobody hand-wrote rules for grammar or coding. Those came from training on far more text. The helpful question-answering style comes later, from extra training on human examples and feedback.
      </p>
      <p>
        Claude sits at the far end of that slider. Its first stage of training follows the same recipe you just played with, at a scale that is hard to picture. After that it gets further training to become a helpful assistant. Anthropic has not published Claude's exact design or size.
      </p>
    </Chapter>
  );
}
