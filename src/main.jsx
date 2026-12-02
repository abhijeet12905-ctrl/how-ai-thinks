import { Hook } from './ch0.jsx';
import { Counting } from './ch1.jsx';
import { WordMap } from './ch2.jsx';
import { Neuron } from './ch3.jsx';
import { Descent } from './ch4.jsx';
import { Trainer } from './ch5.jsx';
import { Attention } from './ch6.jsx';
import { Scale } from './ch7.jsx';
import { useReducedMotion } from './ui.jsx';

const { useState, useEffect } = React;

// Scroll to a chapter and move keyboard focus to its heading.
function goTo(n, reduced) {
  const el = document.getElementById('ch-' + n);
  if (el) el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
  const h = document.getElementById('h-ch-' + n);
  if (h) h.focus({ preventScroll: true });
}

const TITLES = ['Start', 'Guessing the next letter', 'Turning words into numbers', 'One neuron', 'Learning from mistakes', 'Train it yourself', 'Attention', 'From toy to Claude'];

function Progress({ current, frac = 0 }) {
  const reduced = useReducedMotion();
  const go = (n) => goTo(n, reduced);
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b-[1.5px] border-ink bg-paper/95 backdrop-blur">
      <div className="mx-auto flex h-[52px] max-w-[1200px] items-center gap-3 px-4 sm:px-6 lg:px-10">
        <button type="button" onClick={() => go(0)} aria-label="How AI Thinks, go to the start" className="flex h-8 shrink-0 items-center font-display text-lg font-semibold leading-none text-ink">
          {/* Phones show the app icon so the eight chapter buttons stay big enough to tap. */}
          <svg className="h-7 w-7 sm:hidden" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="14" fill="#1B1B1F"/><rect x="27" y="8" width="29" height="29" rx="7" fill="#2F5BFF"/><rect x="17.5" y="17.5" width="29" height="29" rx="7" fill="#F7F3EA" stroke="#1B1B1F" strokeWidth="3"/><rect x="8" y="27" width="29" height="29" rx="7" fill="#FFD23F" stroke="#1B1B1F" strokeWidth="3"/></svg>
          <span className="hidden sm:inline">How AI Thinks</span>
        </button>
        <nav aria-label="Chapters" className="flex min-w-0 flex-1 items-center gap-0 sm:gap-1.5">
          {TITLES.map((t, n) => (
            <button
              key={n} type="button" onClick={() => go(n)} title={n === 0 ? 'Start' : 'Chapter ' + n + ': ' + t}
              aria-label={n === 0 ? 'Go to the start' : 'Go to chapter ' + n + ', ' + t} aria-current={n === current ? 'step' : undefined}
              className="group flex h-8 min-w-[24px] flex-1 items-center px-[2px] sm:px-0"
            >
              <span className={'seg block h-2 w-full rounded-full border-[1.5px] border-ink bg-card transition-colors group-hover:bg-hi' + (n === current && !reduced ? ' seg-cur' : '')}>
                {/* finished chapters are full; the current one fills as you scroll through it */}
                <span className="seg-fill" style={{ width: (n < current ? 100 : n === current ? Math.max(8, frac * 100) : 0).toFixed(1) + '%', backgroundColor: n < current ? 'var(--ink)' : 'var(--blue)' }} />
              </span>
            </button>
          ))}
        </nav>
        <div className="shrink-0 font-mono text-xs tabular-nums text-ink" aria-live="polite">
          <span className="hidden sm:inline">Chapter </span><span className="sm:hidden">Ch </span><span key={'n' + current} className={reduced ? '' : 'ch-swap'}>{current}</span> of 7<span key={'t' + current} className={'ch-title ml-1.5 text-muted' + (reduced ? '' : ' ch-swap')}>{'\u00b7 '}{TITLES[current]}</span>
        </div>
      </div>
    </header>
  );
}

// A sticky-note link card for the footer. Both cards share it so they always match.
function FooterCard({ href, title, sub, rel = 'noopener noreferrer' }) {
  return (
    <a href={href} target="_blank" rel={rel} className="group flex w-full flex-col items-start gap-0.5 rounded-lg border-[1.5px] border-ink bg-paper px-3.5 py-2 shadow-note transition-transform hover:-translate-y-0.5 hover:bg-hi/40 sm:w-[20rem]">
      <span className="text-sm font-semibold text-ink">{title} <span aria-hidden="true" className="inline-block transition-transform group-hover:translate-x-0.5">{'\u2192'}</span></span>
      <span className="font-mono text-xs text-muted">{sub}</span>
    </a>
  );
}

function Footer() {
  return (
    <footer className="border-t-[1.5px] border-ink bg-card">
      <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:px-10">
        <h2 className="font-display text-3xl font-semibold text-ink">What this page left out</h2>
        <ul className="mt-5 grid gap-x-10 gap-y-3 text-[0.98rem] leading-relaxed text-ink md:grid-cols-2">
          <li><b>Letters, not tokens.</b> The toy predicts single lowercase characters. Real models predict sub-word pieces and keep capitals, digits and every script.</li>
          <li><b>No attention in the toy.</b> The network you trained is one hidden layer. Real models stack many Transformer layers.</li>
          <li><b>Memorising.</b> With about 12,000 dials and a few thousand letters, the toy mostly memorises its text. In chapter 5 you can watch it happen: the blue line keeps falling while the dashed line stops. Large models see far more text than they can store word for word.</li>
          <li><b>The word map is hand-placed.</b> Real embeddings are learned and have hundreds or thousands of dimensions.</li>
          <li><b>The attention picture is hand-built.</b> Real attention patterns are messier and spread across many heads and layers.</li>
          <li><b>One smooth valley.</b> Real loss landscapes have a huge number of dimensions and are not bowl-shaped.</li>
          <li><b>Training is only step one.</b> Assistants like Claude also go through fine-tuning and safety work after the next-word training shown here.</li>
          <li><b>Size is not everything.</b> The slider tracks dial count because it is easy to compare, not because it is the only thing that matters.</li>
        </ul>
        <p className="mt-8 max-w-[65ch] text-sm leading-relaxed text-muted">
          Everything on this page runs in your browser. The neural network, its backpropagation and its optimiser are written by hand in plain JavaScript with no machine-learning library. The three training texts were written for this page.
        </p>
        <div style={{ marginTop: '2.5rem', paddingTop: '1.5rem', borderTop: '1.5px solid var(--ink)' }}>
          <div className="font-display text-xl font-semibold text-ink">How AI Thinks</div>
          {/* Two matching cards: the person (GitHub profile) and the project (its code). */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:justify-between">
            <FooterCard href="https://github.com/abhijeet12905-ctrl" rel="noopener noreferrer author" title="Abhijeet Prasad" sub={'the brain behind the brain \u00b7 github'} />
            <FooterCard href="https://github.com/abhijeet12905-ctrl/how-ai-thinks" title="Peek inside its brain" sub={'github \u00b7 how-ai-thinks'} />
          </div>
          <p className="mt-4 text-sm text-ink">Designed &amp; directed by <b>Abhijeet Prasad</b> · 2026</p>
        </div>
      </div>
    </footer>
  );
}

function App() {
  const [current, setCurrent] = useState(0);
  const [frac, setFrac] = useState(0); // how far through the current chapter, 0 to 1
  const [toy, setToy] = useState(null);

  // The current chapter is the one whose section covers a line 40% down the
  // screen. (An IntersectionObserver with rootMargin is not used: browsers
  // ignore rootMargin inside a cross-origin iframe, which is how this page is shown.)
  useEffect(() => {
    let raf = 0;
    const check = () => {
      raf = 0;
      const line = window.innerHeight * 0.4;
      let cur = 0, f = 0;
      document.querySelectorAll('section[data-ch]').forEach((s) => {
        const r = s.getBoundingClientRect();
        if (r.top <= line) {
          cur = parseInt(s.getAttribute('data-ch'), 10);
          f = Math.min(1, Math.max(0, (line - r.top) / Math.max(1, r.height)));
        }
      });
      const doc = document.documentElement;
      if (cur === 7 && doc.scrollHeight - window.innerHeight - window.scrollY < 4) f = 1;
      setCurrent(cur);
      setFrac(f);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(check); };
    check();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  const reduced = useReducedMotion();

  // Each chapter's tag, heading and lead line slide in the first time it scrolls into view.
  // Off for reduced motion, and the content stays visible if this never runs.
  useEffect(() => {
    const root = document.documentElement;
    const secs = document.querySelectorAll('section[data-ch]');
    if (reduced || !('IntersectionObserver' in window)) { root.classList.remove('rv'); return; }
    root.classList.add('rv');
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('seen'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -15% 0px' });
    secs.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [reduced]);

  return (
    <React.Fragment>
      <a href="#ch-0" onClick={(e) => { e.preventDefault(); goTo(0, reduced); }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:border-[1.5px] focus:border-ink focus:bg-hi focus:px-3 focus:py-2 focus:font-semibold focus:text-ink">
        Skip to content
      </a>
      <Progress current={current} frac={frac} />
      <main className="pt-[52px]">
        <Hook onInfo={setToy} />
        <Counting />
        <WordMap />
        <Neuron />
        <Descent />
        <Trainer />
        <Attention />
        <Scale toy={toy} />
      </main>
      <Footer />
    </React.Fragment>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
