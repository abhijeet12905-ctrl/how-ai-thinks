import { WORDS } from './data.js';
import { useSize, Panel, Btn, Chapter, Simplified, Engineers, Eq, Takeaway, TryThis } from './ui.jsx';

const { useState, useRef, useMemo } = React;

const start = () => WORDS.map((w) => ({ ...w }));
const clamp = (v) => Math.max(0.04, Math.min(0.96, v));
const num = (v) => v.toFixed(2);

export function WordMap() {
  const [pts, setPts] = useState(start);
  const [sel, setSel] = useState(WORDS.findIndex((w) => w.w === 'king'));
  const [showMath, setShowMath] = useState(false);
  const [boxRef, W] = useSize();
  const drag = useRef(null);
  const svgRef = useRef(null);
  const H = Math.max(300, Math.min(360, Math.round(W * 0.86)));

  const px = (p) => ({ x: p.x * W, y: p.y * H });
  const idx = (word) => WORDS.findIndex((w) => w.w === word);
  const dist = (a, b) => Math.hypot((a.x - b.x) * W, (a.y - b.y) * H);

  const near = useMemo(() => {
    if (!W) return [];
    return pts.map((p, i) => ({ i, d: dist(p, pts[sel]) })).filter((o) => o.i !== sel).sort((a, b) => a.d - b.d).slice(0, 3);
  }, [pts, sel, W, H]);

  const iKing = idx('king'), iMan = idx('man'), iWoman = idx('woman');
  const result = { x: pts[iKing].x - pts[iMan].x + pts[iWoman].x, y: pts[iKing].y - pts[iMan].y + pts[iWoman].y };
  const landed = useMemo(() => {
    let best = -1, bd = Infinity;
    pts.forEach((p, i) => {
      if (i === iKing || i === iMan || i === iWoman) return;
      const d = dist(p, result);
      if (d < bd) { bd = d; best = i; }
    });
    return { i: best, d: bd };
  }, [pts, W, H]);

  const move = (i, x, y) => setPts((ps) => ps.map((p, k) => (k === i ? { ...p, x: clamp(x), y: clamp(y) } : p)));

  const onDown = (i) => (e) => {
    setSel(i);
    const r = svgRef.current.getBoundingClientRect();
    drag.current = { i, dx: e.clientX - r.left - pts[i].x * W, dy: e.clientY - r.top - pts[i].y * H };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const r = svgRef.current.getBoundingClientRect();
    move(d.i, (e.clientX - r.left - d.dx) / W, (e.clientY - r.top - d.dy) / H);
  };
  const onUp = () => { drag.current = null; };
  const onKey = (i) => (e) => {
    const step = 0.02;
    const k = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!k) return;
    e.preventDefault();
    setSel(i);
    move(i, pts[i].x + k[0], pts[i].y + k[1]);
  };

  const reset = () => { setPts(start()); setSel(iKing); setShowMath(false); };
  const isNear = (i) => near.some((n) => n.i === i);
  const s = pts[sel];
  const A = px(pts[iMan]), B = px(pts[iWoman]), K = px(pts[iKing]), R = px(result);
  const hit = landed.d < 26;

  const panel = (
    <Panel fig="2" title="A map of meaning" onReset={reset}>
      <div ref={boxRef} className="overflow-hidden rounded-xl border-[1.5px] border-line bg-white">
        {W > 0 && (
          <svg ref={svgRef} width={W} height={H} className="block select-none" role="group" aria-label="Words placed on a map. Drag a word to move it.">
            <defs>
              <marker id="arrowY" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#1B1B1F" />
              </marker>
            </defs>
            {near.map((n) => {
              const a = px(s), b = px(pts[n.i]);
              return <line key={n.i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#2F5BFF" strokeWidth={2} strokeOpacity={0.55} />;
            })}
            {showMath && (
              <g>
                <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#FFD23F" strokeWidth={7} strokeLinecap="round" />
                <line x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke="#1B1B1F" strokeWidth={1.5} markerEnd="url(#arrowY)" />
                <line x1={K.x} y1={K.y} x2={R.x} y2={R.y} stroke="#FFD23F" strokeWidth={7} strokeLinecap="round" />
                <line x1={K.x} y1={K.y} x2={R.x} y2={R.y} stroke="#1B1B1F" strokeWidth={1.5} strokeDasharray="5 4" markerEnd="url(#arrowY)" />
                <circle cx={R.x} cy={R.y} r={13} fill="none" stroke={hit ? '#2DA44E' : '#E5484D'} strokeWidth={2.5} />
              </g>
            )}
            {pts.map((p, i) => {
              const q = px(p);
              const on = i === sel;
              const nb = isNear(i);
              return (
                <g
                  key={p.w} transform={'translate(' + q.x + ',' + q.y + ')'} tabIndex={0} role="button"
                  aria-label={p.w + ', position ' + num(p.x) + ', ' + num(1 - p.y) + '. Use arrow keys to move.'}
                  onPointerDown={onDown(i)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey(i)}
                  style={{ cursor: 'grab', touchAction: 'none' }} className="word"
                >
                  <rect x={-26} y={-24} width={52} height={34} fill="transparent" />
                  <circle r={on ? 6 : 4.5} fill={on ? '#2F5BFF' : nb ? '#2F5BFF' : '#1B1B1F'} />
                  <text
                    y={-10} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontSize={13}
                    fontWeight={on || nb ? 700 : 500} fill={on || nb ? '#2F5BFF' : '#1B1B1F'}
                    stroke="#fff" strokeWidth={3.5} paintOrder="stroke"
                  >
                    {p.w}
                  </text>
                </g>
              );
            })}
          </svg>
        )}
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-paper px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">This word as numbers</div>
          <div className="font-mono text-[0.95rem] text-ink">{s.w} = [{num(s.x)}, {num(1 - s.y)}]</div>
        </div>
        <div className="rounded-lg bg-paper px-3 py-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-muted">Nearest neighbours</div>
          <div className="text-[0.95rem] font-semibold text-blue">{near.map((n) => pts[n.i].w).join(', ')}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Btn variant={showMath ? 'ghost' : 'primary'} onClick={() => setShowMath((v) => !v)} aria-pressed={showMath}>
          {showMath ? 'Hide the arrows' : 'Show king - man + woman'}
        </Btn>
        {showMath && (
          <span className="text-sm text-ink">
            The dashed arrow lands {hit ? 'on' : 'nearest to'} <b className={hit ? 'text-good' : 'text-bad'}>{pts[landed.i].w}</b>{hit ? '.' : ', but misses.'}
          </span>
        )}
      </div>
      {showMath && (
        <p className="mt-2 text-sm leading-relaxed text-muted">
          The solid arrow is the step from <b>man</b> to <b>woman</b>. The dashed arrow is the same step, starting from <b>king</b>.
        </p>
      )}
      <div className="mt-3">
        <Simplified>
          These positions were placed by hand in 2 dimensions. Real models learn them from text and use hundreds or thousands of dimensions. In real models this arrow trick works only roughly.
        </Simplified>
      </div>
    </Panel>
  );

  return (
    <Chapter
      n={2}
      kicker="embeddings"
      title="Turning words into numbers"
      panel={panel}
      wrap={
        <React.Fragment>
          <Takeaway>To a model, a word is a place on a map. Words used in similar ways end up close together.</Takeaway>
          <TryThis>
            Press the king button, then drag <b>queen</b> somewhere else. The arrow still lands in the old spot, and now nothing is there. Then drag <b>mango</b> in among the animals and watch who its neighbours become.
          </TryThis>
          <Engineers>
            <p>
              An embedding is a lookup table E with one row per token. Looking up a token returns its row, a vector in R^d. The rows are parameters, trained by backpropagation like any other weight.
            </p>
            <Eq>{`embed(token) = E[token]        E has shape V x d
similarity(a, b) = (a . b) / (|a| |b|)   (cosine)`}</Eq>
            <p>
              This map uses Euclidean distance in 2-D. The analogy comes from word2vec (Mikolov et al., 2013). In that work the nearest vector to king - man + woman is usually reported after removing the three input words from the candidates. This demo does the same.
            </p>
            <p>
              Closeness reflects how words are used, not whether they mean the same thing. Opposites such as hot and cold appear in very similar sentences, so in learned embeddings they often sit close together. On this map, happy and sad sit close for the same reason.
            </p>
            <p>
              The network in chapter 5 learns a 12-number embedding for each character, not for each word.
            </p>
          </Engineers>
        </React.Fragment>
      }
    >
      <p>
        Computers cannot do sums with letters. They need numbers. So every word (or letter, or piece of a word) gets swapped for a short list of numbers.
      </p>
      <p>
        A list of two numbers is a point on a map. On this map, words that are used in similar ways sit close together. The animals share a corner. The food shares another.
      </p>
      <p>
        Drag any word. The blue lines always point to its three closest neighbours. When you move a word, you change what the model thinks it is similar to.
      </p>
      <p>
        Directions on the map can carry meaning too. The step from <b>man</b> to <b>woman</b> is an arrow. Start that same arrow at <b>king</b> and see where it lands.
      </p>
    </Chapter>
  );
}
