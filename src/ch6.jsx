import { ATT, ATT_WORDS } from './data.js';
import { useSize, Panel, Btn, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis } from './ui.jsx';

const { useState, useMemo } = React;

const ROW = 25;
const START = 10; // "tired"

export function Attention() {
  const [variant, setVariant] = useState('tired');
  const [sel, setSel] = useState(START);
  const [boxRef, W] = useSize();

  const words = useMemo(() => ATT_WORDS.map((w, i) => (i === 10 ? variant : w)), [variant]);
  const weights = useMemo(() => {
    const row = new Array(words.length).fill(0);
    (ATT[variant][sel] || [[sel, 100]]).forEach(([j, v]) => { row[j] = v / 100; });
    return row;
  }, [variant, sel, words.length]);
  // the earlier word it leans on most (itself only if there is nothing before it)
  const top = sel === 0 ? 0 : weights.reduce((best, v, i) => (i < sel && v > weights[best] ? i : best), 0);
  const reset = () => { setVariant('tired'); setSel(START); };
  const later = (i) => i > sel;

  const H = words.length * ROW + 12;
  const xl = Math.max(86, W * 0.33), xr = Math.min(W - 108, W * 0.62);
  const cy = (i) => 6 + i * ROW + ROW / 2;

  let summary;
  if (sel === 0) summary = <span><b className="text-blue">"The"</b> is the first word, so there is nothing earlier to look at. It can only look at itself.</span>;
  else {
    summary = (
      <span>
        <b className="text-blue">"{words[sel]}"</b> looks back mostly at <b className="marker">"{words[top]}"</b> ({Math.round(weights[top] * 100)}%).
        {sel === 10 && <span> It also gives "it" {Math.round(weights[7] * 100)}%, which is how "it" gets tied to the {variant === 'tired' ? 'animal' : 'street'}.</span>}
        {sel === 7 && <span> At this point the model has not seen the last word yet, so it splits between "animal" and "street".</span>}
      </span>
    );
  }

  const panel = (
    <Panel fig="6" title="Where each word looks back" onReset={reset}>
      <p className="mb-2 font-mono text-[11px] uppercase tracking-wider text-muted">Tap a word</p>
      <div className="flex flex-wrap gap-x-1.5 gap-y-2 text-[1.15rem] leading-none sm:text-[1.3rem]">
        {words.map((w, i) => {
          const a = i === sel || later(i) ? 0 : Math.min(1, weights[i] * 1.5);
          return (
            <button
              key={i} type="button" onClick={() => setSel(i)} aria-pressed={i === sel}
              aria-label={later(i) ? w + ', not written yet' : w}
              className={
                'rounded-md border-[1.5px] px-1.5 py-1.5 font-display font-semibold transition-colors duration-300 ' +
                (i === sel ? 'border-blue bg-blue text-white' : later(i) ? 'border-dashed border-line text-muted/50' : 'border-transparent text-ink hover:border-line')
              }
              style={i === sel || later(i) ? undefined : { backgroundColor: 'rgba(255,210,63,' + a.toFixed(2) + ')' }}
            >
              {w}
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-[0.98rem] text-ink" aria-live="polite">{summary}</p>

      <div ref={boxRef} className="mt-3 rounded-xl border-[1.5px] border-line bg-white">
        {W > 0 && (
          <svg width={W} height={H} className="block" role="img" aria-label={'Lines from ' + words[sel] + ' back to the earlier words it attends to'}>
            {sel < words.length - 1 && (
              <rect x={xr - 6} y={cy(sel + 1) - ROW / 2} width={W - xr + 2} height={(words.length - sel - 1) * ROW} rx={6} fill="#1B1B1F" fillOpacity={0.035} />
            )}
            {words.map((w, j) => {
              const v = weights[j];
              if (later(j) || v <= 0) return null;
              return (
                <g key={'ln' + j}>
                  <line x1={xl} y1={cy(sel)} x2={xr} y2={cy(j)} stroke="#2F5BFF" strokeLinecap="round" className="att-line" style={{ strokeWidth: v * 26, strokeOpacity: 0.16 }} />
                  <line x1={xl} y1={cy(sel)} x2={xr} y2={cy(j)} stroke="#2F5BFF" strokeLinecap="round" className="att-line" style={{ strokeWidth: 0.8 + v * 9, strokeOpacity: 0.25 + v * 0.75 }} />
                </g>
              );
            })}
            {words.map((w, i) => (
              <g key={'l' + i} onClick={() => setSel(i)} style={{ cursor: 'pointer' }}>
                <rect x={0} y={cy(i) - ROW / 2} width={xl} height={ROW} fill="transparent" />
                <text x={xl - 10} y={cy(i) + 5} textAnchor="end" fontFamily="Inter, system-ui, sans-serif" fontSize={14.5}
                  fontWeight={i === sel ? 700 : 500} fill={i === sel ? '#2F5BFF' : '#6B6A73'}>{w}</text>
              </g>
            ))}
            {words.map((w, j) => (
              <g key={'r' + j}>
                <text x={xr + 10} y={cy(j) + 5} fontFamily="Inter, system-ui, sans-serif" fontSize={14.5}
                  fontWeight={!later(j) && weights[j] >= 0.3 ? 700 : 500}
                  fill={later(j) ? '#6B6A73' : weights[j] > 0 ? '#1B1B1F' : '#6B6A73'} fillOpacity={later(j) ? 0.4 : weights[j] > 0 ? 1 : 0.55}>{w}</text>
                {later(j) && j === sel + 1 && (
                  <text x={W - 10} y={cy(j) + 4} textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize={10.5} fill="#6B6A73">not written yet</text>
                )}
                {!later(j) && weights[j] > 0 && (
                  <text x={W - 10} y={cy(j) + 4} textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize={11} fill="#2F5BFF">{Math.round(weights[j] * 100)}%</text>
                )}
              </g>
            ))}
          </svg>
        )}
      </div>
      <p className="mt-1.5 text-xs text-muted">Grey words come later in the sentence. They are not written yet, so the selected word cannot look at them.</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn variant="primary" onClick={() => { setVariant((v) => (v === 'tired' ? 'wide' : 'tired')); setSel(START); }}>
          {variant === 'tired' ? 'Change "tired" to "wide"' : 'Change "wide" back to "tired"'}
        </Btn>
      </div>
      <div className="mt-3">
        <Simplified label="Hand-built">
          A person wrote these percentages to show how attention behaves. No model computed them. Each word's shares add up to 100%. Real models have many attention patterns stacked in layers, and a single one is rarely this tidy.
        </Simplified>
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={6}
      kicker="the idea behind modern AI"
      title="Attention: deciding what matters"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>Attention lets each word look back at earlier words and pick the ones that matter.</Takeaway>
          <TryThis>
            Tap <b>it</b>: at that moment the model cannot yet tell the animal from the street. Then tap <b>tired</b>, swap it for <b>wide</b>, and watch where the attention goes. Last, tap <b>it</b> again. Did anything change? Why not?
          </TryThis>
          <Engineers>
            <p>Scaled dot-product attention (Vaswani et al., 2017). Each token produces a query q, a key k and a value v, all learned linear maps of its current vector.</p>
            <Eq>{`score[i][j]   = q_i . k_j / sqrt(d_k)
score[i][j]   = -infinity  for every j > i      (causal mask)
weights[i][j] = softmax over j of score[i][j]   -> 0 for every later word
output[i]     = sum over j of weights[i][j] * v_j`}</Eq>
            <p>
              The causal mask is what makes a model look back only. Models that generate text one token at a time, as Claude does, are trained with it, so that during training no token can use the tokens that come after it, just as none exist yet when the model is writing. This also means changing a later word cannot change the attention of any earlier word, which is why only the last two rows differ between "tired" and "wide".
            </p>
            <p>
              The example sentence comes from Google's August 2017 blog post introducing the Transformer. That model translated between languages: its encoder read the whole input sentence and could look both ways, while its decoder wrote the translation left to right with a causal mask.
            </p>
            <p>
              The percentages here play the role of weights[i][j] for one chosen i. A real Transformer runs many such heads side by side and stacks many layers, with an MLP like the one in chapter 5 after each attention step. The toy network in chapter 5 has no attention: it sees its 8 characters as one fixed-size input.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        The network you just trained can only see 8 letters back. That is why it loses the plot so quickly. Real models read thousands of words at once, and they need a way to pick out the ones that matter.
      </p>
      <p>
        Read this sentence: <i>The animal didn't cross the street because it was too tired.</i> What does "it" mean? You know straight away that it is the animal. Streets do not get tired.
      </p>
      <p>
        A model works that out with <b>attention</b>. When it reaches a word, that word looks back at the words before it and gives each one a share of its attention. It cannot look ahead. A model like Claude writes one word (or piece of a word) at a time, so the later words are not written yet.
      </p>
      <p>
        Tap <b>tired</b>. It looks back at "animal", and also at "it". That is how the model ties "it" to the animal. Thicker lines and brighter yellow mean a bigger share.
      </p>
      <p>
        Now change "tired" to "wide". Animals are not wide, but streets are, so "wide" looks back at "street" instead. Every word before it stays exactly the same. They were written before the last word existed, so they cannot know about it.
      </p>
    </Chapter>
  );
}
