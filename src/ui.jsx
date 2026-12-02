import { engineFactory } from './engine.js';

const { useState, useEffect, useRef, useCallback, useLayoutEffect } = React;

// The same engine code runs on the page (for helpers and as a fallback) and
// inside a Web Worker (for training).
export const Core = engineFactory();

function workerBoot(factory) {
  var eng = factory().create(function (m) { self.postMessage(m); }, 'worker');
  self.onmessage = function (e) { eng.handle(e.data); };
}

export function createEngineClient(onMsg) {
  let worker = null, local = null, dead = false, gotReady = false, watchdog = null;
  let lastInit = null, afterInit = [];
  const deliver = (m) => {
    if (dead) return;
    if (m.type === 'ready') gotReady = true;
    onMsg(m);
  };
  function fallback() {
    if (local || dead) return;
    if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
    local = Core.create((m) => setTimeout(() => deliver(m), 0), 'main');
    if (lastInit) {
      local.handle(lastInit);
      afterInit.forEach((m) => local.handle(m));
    }
  }
  try {
    const src = '(' + workerBoot.toString() + ')(' + engineFactory.toString() + ')';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    worker = new Worker(url);
    worker.onmessage = (e) => deliver(e.data);
    worker.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); fallback(); };
  } catch (e) {
    fallback();
  }
  return {
    post(m) {
      if (dead) return;
      if (m.type === 'init') {
        lastInit = m; afterInit = []; gotReady = false;
        if (worker && !watchdog) {
          watchdog = setTimeout(() => { watchdog = null; if (!gotReady) fallback(); }, 3000);
        }
      } else if (afterInit.length < 40) {
        afterInit.push(m);
      }
      if (worker) worker.postMessage(m);
      else if (local) local.handle(m);
    },
    destroy() {
      dead = true;
      if (watchdog) clearTimeout(watchdog);
      if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } }
      if (local) local.handle({ type: 'pause' });
    }
  };
}

export function useEngine(onMessage) {
  const client = useRef(null);
  const cb = useRef(onMessage);
  cb.current = onMessage;
  useEffect(() => {
    const c = createEngineClient((m) => cb.current(m));
    client.current = c;
    return () => { c.destroy(); client.current = null; };
  }, []);
  return useCallback((m) => { if (client.current) client.current.post(m); }, []);
}

export function useReducedMotion() {
  const [r, setR] = useState(() =>
    typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)').matches : false
  );
  useEffect(() => {
    if (typeof matchMedia !== 'function') return undefined;
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const fn = () => setR(mq.matches);
    if (mq.addEventListener) mq.addEventListener('change', fn); else mq.addListener(fn);
    return () => { if (mq.removeEventListener) mq.removeEventListener('change', fn); else mq.removeListener(fn); };
  }, []);
  return r;
}

export function useSize() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    setW(Math.round(el.getBoundingClientRect().width));
    if (typeof ResizeObserver !== 'function') return undefined;
    const ro = new ResizeObserver((es) => setW(Math.round(es[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export const fmtInt = (n) => (isFinite(n) ? Math.round(n).toLocaleString('en-US') : '...');
export const fmtLoss = (n) => (isFinite(n) ? n.toFixed(3) : '...');
export function fmtBig(n) {
  if (!isFinite(n)) return '...';
  if (n >= 1e12) return (n / 1e12).toFixed(n >= 1e13 ? 0 : 1).replace(/\.0$/, '') + ' trillion';
  if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + ' billion';
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + ' million';
  return fmtInt(n);
}

// ---------- building blocks ----------

export function Btn({ variant = 'ghost', className = '', children, ...rest }) {
  const base =
    'inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold leading-none ' +
    'transition-colors disabled:opacity-40 disabled:cursor-not-allowed select-none min-h-[38px] ';
  const kinds = {
    primary: 'bg-blue text-white border-[1.5px] border-blue hover:bg-[#1f47e6]',
    ghost: 'bg-card text-ink border-[1.5px] border-ink hover:bg-hi/40',
    quiet: 'bg-transparent text-muted border-[1.5px] border-line hover:text-ink hover:border-ink'
  };
  return (
    <button type="button" className={base + kinds[variant] + ' ' + className} {...rest}>
      {children}
    </button>
  );
}

export function Panel({ fig, title, onReset, children, resetLabel = 'Reset', action, bodyClass = '' }) {
  return (
    <div className="rounded-2xl border-[1.5px] border-ink bg-card shadow-note">
      <div className="flex items-center justify-between gap-3 border-b-[1.5px] border-ink px-4 py-2.5">
        <div className="min-w-0 font-mono text-[11px] uppercase tracking-[0.14em] text-muted">
          <span className="text-ink">Fig. {fig}</span>
          <span className="mx-2 text-line">|</span>
          <span>{title}</span>
        </div>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className="shrink-0 rounded-md border-[1.5px] border-line px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-muted hover:border-ink hover:text-ink"
          >
            {resetLabel}
          </button>
        )}
        {action}
      </div>
      <div className={'p-4 sm:p-5 ' + bodyClass}>{children}</div>
    </div>
  );
}

export function Slider({ id, label, min, max, step, value, onChange, display, hint, disabled }) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-ink">{label}</label>
        <span className="font-mono text-sm tabular-nums text-blue">{display}</span>
      </div>
      <input
        id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full"
      />
      {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
    </div>
  );
}

export function Segmented({ label, options, value, onChange, idBase }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-xl border-[1.5px] border-line bg-paper p-1">
      {options.map((o) => (
        <button
          key={o.value} type="button" id={idBase + '-' + o.value}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={
            'rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ' +
            (value === o.value ? 'bg-ink text-paper' : 'text-muted hover:text-ink')
          }
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Takeaway({ children }) {
  return (
    <p className="font-display text-[1.55rem] leading-snug text-ink sm:text-[1.75rem]">
      <span className="marker">{children}</span>
    </p>
  );
}

export function TryThis({ children }) {
  return (
    <div className="rounded-xl border-[1.5px] border-dashed border-blue bg-blue/[0.05] px-4 py-3">
      <div className="mb-1 font-mono text-[11px] uppercase tracking-[0.14em] text-blue">Try this</div>
      <div className="text-[0.98rem] leading-relaxed text-ink">{children}</div>
    </div>
  );
}

export function Engineers({ children }) {
  return (
    <details className="group rounded-xl border-[1.5px] border-line bg-card">
      <summary className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3 text-sm font-semibold text-ink">
        <span>For engineers</span>
        <span className="font-mono text-xs text-muted group-open:hidden">show the maths</span>
        <span className="hidden font-mono text-xs text-muted group-open:inline">hide</span>
      </summary>
      <div className="eng space-y-3 border-t-[1.5px] border-line px-4 py-4 text-[0.92rem] leading-relaxed text-ink">
        {children}
      </div>
    </details>
  );
}

export function Eq({ children }) {
  return (
    <pre className="overflow-x-auto rounded-lg bg-paper px-3 py-2 font-mono text-[0.8rem] leading-relaxed text-ink">
      {children}
    </pre>
  );
}

export function Simplified({ label = 'Simplified', children }) {
  return (
    <p className="flex items-start gap-2 text-[0.82rem] leading-snug text-muted">
      <span className="mt-[1px] shrink-0 rounded border border-muted px-1.5 py-[1px] font-mono text-[10px] uppercase tracking-wider text-muted">
        {label}
      </span>
      <span>{children}</span>
    </p>
  );
}

// Layout: text (A), interactive (B), wrap-up (C).
// Phone: A, B, C stacked. Desktop: A and C scroll on the left, B stays put on the right.
export function Chapter({ n, kicker, title, lead, children, panel, wrap, pinned = true }) {
  return (
    <section id={'ch-' + n} data-ch={n} className="chapter border-t-[1.5px] border-line first:border-t-0">
      <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-x-12 gap-y-8 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-10 lg:py-24">
        <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1">
          <div className="rv-k mb-3 flex items-baseline gap-3 font-mono text-xs uppercase tracking-[0.16em] text-muted">
            <span className="rounded bg-ink px-1.5 py-0.5 text-paper">{n === 0 ? 'Start' : 'Chapter ' + n}</span>
            <span>{kicker}</span>
          </div>
          {/* The start chapter's title is the page's one H1; the other chapters are H2s. */}
          {React.createElement(n === 0 ? 'h1' : 'h2', { id: 'h-ch-' + n, tabIndex: -1, className: 'scroll-mt-[64px] font-display text-[2.3rem] font-semibold leading-[1.05] tracking-tight text-ink sm:text-5xl' }, title)}
          {lead && <p className="mt-4 text-xl leading-relaxed text-ink">{lead}</p>}
          <div className="prose-steps mt-6 space-y-5 text-[1.08rem] leading-[1.7] text-ink lg:space-y-[16vh]">{children}</div>
        </div>
        <div className="lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1">
          <div className={pinned ? 'lg:sticky lg:top-[62px] lg:max-h-[calc(100vh-68px)] lg:overflow-y-auto lg:pb-2 lg:pr-2' : 'lg:pr-2'}>
            {panel}
          </div>
        </div>
        <div className="space-y-5 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:pt-[8vh]">{wrap}</div>
      </div>
    </section>
  );
}

// Top-5 next-letter guesses plus "all others", so the bars always add up to 100%.
export function GuessBars({ guesses, label, compact }) {
  const show = (c) => (c === ' ' ? '_' : c === '\n' ? 'new line' : c);
  const pct = (p) => (p >= 0.995 ? '100%' : p < 0.005 ? '<1%' : Math.round(p * 100) + '%');
  const hasTruth = guesses.truth !== undefined;
  const rows = guesses.top.map((t) => ({ key: 'c' + t.ch, lab: show(t.ch), p: t.p, truth: hasTruth && t.ch === guesses.truth }));
  const truthInTop = rows.some((r) => r.truth);
  rows.push({ key: 'rest', lab: 'all others', p: guesses.rest, rest: true });
  const total = rows.reduce((a, r) => a + r.p, 0);
  const foot = hasTruth && !truthInTop ? 'right letter "' + show(guesses.truth) + '" not in its top 5 (' + pct(guesses.pTruth) + ')' : '"_" is a space';
  if (compact) {
    // the same six numbers as columns, to save height
    return (
      <div role="group" aria-label={label}>
        <ul className="flex items-end gap-1.5">
          {rows.map((r) => (
            <li key={r.key} className="flex min-w-0 flex-1 flex-col items-center font-mono tabular-nums" aria-label={(r.rest ? 'all others' : r.lab) + (r.truth ? ' (right answer)' : '') + ': ' + pct(r.p)}>
              <span className="text-[10px] text-muted">{pct(r.p)}</span>
              <span className="relative mt-0.5 h-10 w-full overflow-hidden rounded-sm bg-paper">
                <span className={'absolute inset-x-0 bottom-0 ' + (r.truth ? 'bg-good' : r.rest ? 'bg-muted/40' : 'bg-blue')} style={{ height: Math.max(0, Math.min(100, r.p * 100)).toFixed(1) + '%' }} />
              </span>
              <span className={'mt-0.5 max-w-full truncate ' + (r.rest ? 'text-[10px] text-muted' : 'text-sm ' + (r.truth ? 'font-bold text-good' : 'text-ink'))}>{r.rest ? 'others' : r.lab}</span>
            </li>
          ))}
        </ul>
        <div className="mt-0.5 flex justify-between gap-2 font-mono text-[10px] text-muted">
          <span>{foot}{truthInTop ? '; green = right answer' : ''}</span>
          <span>total {Math.round(total * 100)}%</span>
        </div>
      </div>
    );
  }
  return (
    <div role="group" aria-label={label}>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[5.4rem_minmax(0,1fr)_2.6rem] items-center gap-2 font-mono text-xs tabular-nums">
            <span className={'truncate ' + (r.rest ? 'text-muted' : 'text-sm text-ink')}>
              {r.lab}
              {r.truth && <span className="ml-1.5 rounded bg-good px-1 py-[1px] align-middle text-[10px] font-semibold text-white">right</span>}
            </span>
            <span className="h-3 overflow-hidden rounded-sm bg-paper">
              <span className={'block h-full ' + (r.truth ? 'bg-good' : r.rest ? 'bg-muted/40' : 'bg-blue')} style={{ width: Math.max(0, Math.min(100, r.p * 100)).toFixed(1) + '%' }} />
            </span>
            <span className="text-right text-muted">{pct(r.p)}</span>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex justify-between gap-2 font-mono text-[10px] text-muted">
        <span>{foot}</span>
        <span>total {Math.round(total * 100)}%</span>
      </div>
    </div>
  );
}
