import { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { gsap, Magnetic, Preloader, prefersReducedMotion, useGsapScope, useLenisSmoothScroll } from './motion.jsx';
import './style.css';

const API = import.meta.env.VITE_API_URL;
const inr = (p) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100);

function AnimatedCurrency({ value }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (prefersReducedMotion()) {
      setDisplay(value);
      return;
    }
    const obj = { v: 0 };
    const tween = gsap.to(obj, {
      v: value,
      duration: 0.65,
      ease: 'power3.out',
      onUpdate: () => setDisplay(Math.round(obj.v)),
    });
    return () => tween.kill();
  }, [value]);
  return <>{inr(display)}</>;
}

async function api(path, method = 'GET', body) {
  const res = await fetch(`${API}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.token}` },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({ error: 'Server unavailable. Try again shortly.' }));
  if (res.status === 401 && sessionStorage.token) {
    sessionStorage.clear();
    location.assign('/');
  }
  if (!res.ok) throw new Error(data.error);
  return data;
}

function useData(path) {
  const [data, setData] = useState();
  const [error, setError] = useState('');
  const load = () => api(path).then(setData, (e) => setError(e.message));
  useEffect(() => { load(); }, [path]);
  const run = async (...args) => {
    try {
      setError('');
      await api(...args);
      await load();
      return true;
    } catch (e) {
      setError(e.message);
    }
  };
  return { data, error, run };
}

const Status = ({ data, error }) => (
  <>
    {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>}
    {!data && !error && (
      <div className="panel flex items-center gap-3 text-sm text-zinc-400">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/15 border-t-white" />
        Loading workspace…
      </div>
    )}
  </>
);

const BrandMark = () => (
  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-[#F4F4F0]">
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 17l5-5 4 4 7-9" />
      <path d="M16 7h4v4" />
    </svg>
  </span>
);

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.11A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.55.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.11z" />
    <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77z" />
  </svg>
);

function ProgressRing({ value }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, value)) / 100) * c;
  return (
    <svg viewBox="0 0 40 40" className="h-10 w-10 -rotate-90 shrink-0">
      <circle cx="20" cy="20" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
      <circle
        cx="20"
        cy="20"
        r={r}
        fill="none"
        stroke={value >= 100 ? '#10B981' : '#F4F4F0'}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        className="transition-all duration-700 ease-out"
      />
    </svg>
  );
}

const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('token')) {
  sessionStorage.token = hash.get('token');
  history.replaceState(null, '', '/');
}
const authError = hash.get('error') || '';
if (authError) history.replaceState(null, '', '/');

function Auth({ ready }) {
  const previewRef = useRef(null);
  const scopeRef = useGsapScope(() => {
    if (!ready) return;
    gsap.from('.hero-line', {
      yPercent: 110,
      opacity: 0,
      duration: 0.75,
      stagger: 0.09,
      ease: 'power4.out',
    });
    gsap.from('.hero-fade', {
      y: 18,
      opacity: 0,
      duration: 0.65,
      stagger: 0.08,
      delay: 0.2,
      ease: 'power3.out',
    });
    gsap.utils.toArray('.scroll-card').forEach((el) => {
      gsap.from(el, {
        y: 28,
        opacity: 0,
        duration: 0.7,
        ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 86%', once: true },
      });
    });
  }, [ready]);

  useEffect(() => {
    const card = previewRef.current;
    if (!card || prefersReducedMotion() || window.matchMedia('(pointer: coarse)').matches) return;
    const xTo = gsap.quickTo(card, 'x', { duration: 0.5, ease: 'power3.out' });
    const yTo = gsap.quickTo(card, 'y', { duration: 0.5, ease: 'power3.out' });
    const onMove = (e) => {
      const nx = (e.clientX / window.innerWidth - 0.5) * 18;
      const ny = (e.clientY / window.innerHeight - 0.5) * 14;
      xTo(nx);
      yTo(ny);
    };
    window.addEventListener('mousemove', onMove);
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  return (
    <div ref={scopeRef} className="ambient-grid min-h-screen bg-[#0B0D11] text-[#F4F4F0]">
      <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0D11]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-display text-base font-semibold tracking-tight">LifeSync</span>
          </div>
          <Magnetic>
            <a href={`${API}/api/auth/google`} className="btn-secondary gap-2 text-xs">
              <GoogleIcon />
              Sign in
            </a>
          </Magnetic>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-5 pt-16 pb-20 sm:px-8 lg:grid-cols-12 lg:pt-24 lg:pb-28">
        <div className="space-y-7 lg:col-span-7">
          <p className="hero-fade inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-medium uppercase tracking-widest text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Personal Capital &amp; Execution
          </p>

          <h1 className="font-display text-4xl font-semibold leading-[1.06] tracking-tight text-[#F4F4F0] sm:text-5xl lg:text-6xl">
            <span className="line-mask"><span className="hero-line block">Quiet clarity for</span></span>
            <span className="line-mask"><span className="hero-line block text-zinc-400">your capital and</span></span>
            <span className="line-mask"><span className="hero-line block">daily execution.</span></span>
          </h1>

          <p className="hero-fade max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            Track expenses, monthly budgets, tasks, goals, and habits in a calm, distraction-free workspace built for deliberate decision making.
          </p>

          {authError && (
            <p role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm text-rose-300">
              {authError}
            </p>
          )}

          <div className="hero-fade flex flex-wrap items-center gap-4 pt-1">
            <Magnetic>
              <a
                href={`${API}/api/auth/google`}
                className="inline-flex items-center justify-center gap-3 rounded-lg bg-[#F4F4F0] px-6 py-3 text-sm font-semibold text-[#0B0D11] shadow-[0_16px_40px_-12px_rgba(244,244,240,0.3)] transition-all duration-200 hover:bg-white active:scale-[0.97]"
              >
                <GoogleIcon />
                Continue with Google
              </a>
            </Magnetic>
            <span className="text-xs text-zinc-500">Secured with Google OAuth · INR · Asia/Kolkata</span>
          </div>
        </div>

        <div className="hero-fade lg:col-span-5">
          <div ref={previewRef} className="panel relative overflow-hidden border-white/15 bg-[#12151C]/90 p-6">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">Workspace Preview</p>
                <p className="font-display mt-0.5 text-sm font-medium text-zinc-200">Monthly Capital Flow</p>
              </div>
              <span className="rounded-md border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400">Live Sync</span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Cash Flow</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-emerald-400">INR · Real-time</p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">Cadence</p>
                <p className="mt-1 text-lg font-semibold tabular-nums text-zinc-100">Week · Month · Year</p>
              </div>
            </div>
            <div className="mt-5 flex h-24 items-end gap-2">
              {[38, 62, 48, 80, 56, 92, 68, 84].map((h, i) => (
                <div key={i} className="flex-1 rounded-t bg-white/[0.12] transition-colors hover:bg-white/30" style={{ height: `${h}%` }} />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl border-t border-white/[0.06] px-5 py-20 sm:px-8">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ['01 / Capital', 'Expenses, Incomes & Budgets', 'Log transactions in rupees, monitor category concentration, and get early budget threshold signals.'],
            ['02 / Cadence', 'Weekly, Monthly & Yearly Calendar', 'Switch smoothly across week, month, and year horizons with interactive spending and habit heatmaps.'],
            ['03 / Execution', 'Tasks, Goals & Habit Streaks', 'Pair financial discipline with priority tasks, progress rings, and daily habit streaks in one ledger.'],
          ].map(([num, title, desc]) => (
            <div key={num} className="scroll-card panel space-y-3">
              <p className="text-xs font-medium tracking-widest text-zinc-500">{num}</p>
              <h2 className="font-display text-lg font-semibold text-[#F4F4F0]">{title}</h2>
              <p className="text-sm leading-relaxed text-zinc-400">{desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function shiftDate(dateStr, period, dir) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (period === 'week') d.setUTCDate(d.getUTCDate() + dir * 7);
  else if (period === 'month') d.setUTCMonth(d.getUTCMonth() + dir, 1);
  else d.setUTCFullYear(d.getUTCFullYear() + dir, 0, 1);
  return d.toISOString().slice(0, 10);
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PERIODS = [
  ['week', 'Weekly'],
  ['month', 'Monthly'],
  ['year', 'Yearly'],
];

function CalendarSection() {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [period, setPeriod] = useState('month');
  const [anchor, setAnchor] = useState(todayStr);
  const [selected, setSelected] = useState(null);
  const { data: cal, error } = useData(`/calendar?period=${period}&date=${anchor}`);

  const maxSpent = cal ? Math.max(...cal.series.map((s) => s.spent), 1) : 1;
  const activeIdx = PERIODS.findIndex(([p]) => p === period);

  return (
    <div className="panel space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-[#F4F4F0]">Activity &amp; Cash Flow Calendar</h2>
          <p className="text-xs text-zinc-400">{cal?.label ?? 'Loading period…'}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative grid grid-cols-3 rounded-lg border border-white/10 bg-[#0B0D11] p-0.5">
            <span
              className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-white/12 transition-transform duration-200 ease-out"
              style={{ transform: `translateX(${activeIdx * 100}%)` }}
            />
            {PERIODS.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => { setPeriod(id); setSelected(null); }}
                className={`relative z-10 rounded-md px-3 py-1 text-xs font-medium transition-colors duration-150 ${
                  period === id ? 'text-white' : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { setAnchor(shiftDate(anchor, period, -1)); setSelected(null); }} aria-label="Previous period">‹</button>
            <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { setAnchor(todayStr); setSelected(null); }}>Today</button>
            <button type="button" className="btn-secondary !px-2.5 !py-1 text-xs" onClick={() => { setAnchor(shiftDate(anchor, period, 1)); setSelected(null); }} aria-label="Next period">›</button>
          </div>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}

      {cal && (
        <div key={`${period}-${cal.start}`} className="animate-view space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Period Income</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-emerald-400">{inr(cal.totals.income)}</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Period Spent</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-[#F4F4F0]">{inr(cal.totals.spent)}</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Net Savings</p>
              <p className={`mt-1 text-base font-semibold tabular-nums ${cal.totals.net >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>{inr(cal.totals.net)}</p>
            </div>
            <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Habits &amp; Tasks</p>
              <p className="mt-1 text-base font-semibold tabular-nums text-[#F4F4F0]">{cal.totals.habits} · {cal.totals.tasks}</p>
            </div>
          </div>

          <ResponsiveContainer height={220}>
            <AreaChart data={cal.series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="spentGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#F4F4F0" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#F4F4F0" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `₹${Math.round(v / 100)}`} tick={{ fill: '#71717A', fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
              <Tooltip
                formatter={(v, name) => [inr(v), name === 'income' ? 'Income' : 'Spent']}
                contentStyle={{ backgroundColor: '#12151C', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', color: '#F4F4F0', fontSize: '12px' }}
              />
              <Area type="monotone" dataKey="income" stroke="#10B981" strokeWidth={2} fill="url(#incomeGrad)" />
              <Area type="monotone" dataKey="spent" stroke="#F4F4F0" strokeWidth={2} fill="url(#spentGrad)" />
            </AreaChart>
          </ResponsiveContainer>

          {period === 'month' && (
            <div className="space-y-2">
              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {WEEKDAYS.map((w) => <div key={w}>{w}</div>)}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: cal.firstWeekday }).map((_, i) => <div key={`pad-${i}`} className="h-16 rounded-lg bg-white/[0.01]" />)}
                {cal.series.map((d) => {
                  const ratio = d.spent / maxSpent;
                  const isToday = d.key === todayStr;
                  const isSel = selected?.key === d.key;
                  const bg = d.spent === 0 ? 'bg-white/[0.02]' : ratio > 0.65 ? 'bg-white/15' : ratio > 0.25 ? 'bg-white/[0.08]' : 'bg-white/[0.04]';
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => setSelected(d)}
                      className={`flex h-16 flex-col justify-between rounded-lg border p-1.5 text-left transition-all duration-150 hover:border-white/25 ${bg} ${
                        isSel ? 'border-white ring-1 ring-white/40' : isToday ? 'border-emerald-400/70' : 'border-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-medium text-zinc-200">
                        <span className="tabular-nums">{d.day}</span>
                        <span className="flex gap-0.5">
                          {d.habits > 0 && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />}
                          {d.tasks > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                        </span>
                      </div>
                      {d.spent > 0 && <span className="truncate text-[10px] font-medium tabular-nums text-zinc-300">{inr(d.spent)}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {period === 'week' && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
              {cal.series.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => setSelected(d)}
                  className={`flex flex-col justify-between rounded-lg border p-3 text-left transition-all duration-150 hover:border-white/25 ${
                    selected?.key === d.key ? 'border-white bg-white/[0.08]' : 'border-white/[0.06] bg-white/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-100">{d.label}</span>
                    <span className="text-[11px] tabular-nums text-zinc-500">{d.key.slice(8)}</span>
                  </div>
                  <div className="mt-3 space-y-0.5 text-[11px] tabular-nums">
                    <p className="font-medium text-zinc-200">-{inr(d.spent)}</p>
                    {d.income > 0 && <p className="text-emerald-400">+{inr(d.income)}</p>}
                    <p className="text-zinc-500">{d.habits}h · {d.tasks}t</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {period === 'year' && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {cal.series.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => { setAnchor(`${m.key}-01`); setPeriod('month'); setSelected(null); }}
                  className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3 text-left transition-all duration-150 hover:-translate-y-0.5 hover:border-white/20 hover:bg-white/[0.05]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-zinc-100">{m.label}</span>
                    <span className="text-[11px] text-zinc-500">Open ›</span>
                  </div>
                  <div className="mt-2 space-y-0.5 text-xs tabular-nums">
                    <p className="text-emerald-400">In: {inr(m.income)}</p>
                    <p className="text-zinc-300">Out: {inr(m.spent)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}

          {selected && (
            <div className="animate-view flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-2.5 text-xs">
              <span className="font-semibold text-white tabular-nums">{selected.key}</span>
              <span className="text-zinc-400 tabular-nums">
                Spent: <strong className="text-white">{inr(selected.spent)}</strong> · Income: <strong className="text-emerald-400">{inr(selected.income)}</strong> · Habits: <strong className="text-zinc-200">{selected.habits}</strong> · Tasks due: <strong className="text-zinc-200">{selected.tasks}</strong>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function Dashboard() {
  const { data: d, error, run } = useData('/dashboard');
  const scopeRef = useGsapScope(() => {
    if (!d) return;
    gsap.from('.kpi-card', {
      y: 16,
      opacity: 0,
      duration: 0.45,
      stagger: 0.05,
      ease: 'power3.out',
    });
  }, [Boolean(d)]);

  if (!d) return <Status error={error} />;

  const budgetLeft = d.budget == null ? null : d.budget - d.total;
  const stats = [
    ['Spent today', Number(d.today), 'text-[#F4F4F0]'],
    ['Spent this month', Number(d.total), 'text-[#F4F4F0]'],
    ['Income this month', Number(d.income), 'text-emerald-400'],
    ['Budget remaining', budgetLeft == null ? 'Not set' : Number(budgetLeft), budgetLeft == null ? 'text-zinc-500' : budgetLeft < 0 ? 'text-rose-400' : 'text-emerald-400'],
    ['Daily average', Number(d.dailyAverage), 'text-[#F4F4F0]'],
    ['Last month', Number(d.lastMonth), 'text-zinc-400'],
  ];

  return (
    <div ref={scopeRef} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F4F0]">Overview</h1>
          <p className="mt-1 text-sm text-zinc-400">Monthly cash flow, spending breakdown, and budget status.</p>
        </div>
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run('/budget', 'PUT', { amount: e.target.amount.value });
          }}
        >
          <input name="amount" type="number" step="0.01" min="0.01" placeholder="Monthly budget (₹)" className="w-44" required />
          <Magnetic><button className="btn-primary whitespace-nowrap">Save budget</button></Magnetic>
        </form>
      </div>

      <Status data={d} error={error} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map(([label, val, tone]) => (
          <div className="kpi-card panel" key={label}>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">{label}</p>
            <p className={`mt-2 text-2xl font-semibold tabular-nums tracking-tight ${tone}`}>
              {typeof val === 'number' ? <AnimatedCurrency value={val} /> : val}
            </p>
          </div>
        ))}
      </div>

      <CalendarSection />

      <div className="panel">
        <div className="mb-4">
          <h2 className="font-display text-base font-semibold text-[#F4F4F0]">Spending by category</h2>
          <p className="text-xs text-zinc-400">Current month distribution</p>
        </div>
        {d.byCategory.length ? (
          <ResponsiveContainer height={260}>
            <BarChart data={d.byCategory} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="name" tick={{ fill: '#71717A', fontSize: 12 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => `₹${v / 100}`} tick={{ fill: '#71717A', fontSize: 12 }} axisLine={false} tickLine={false} width={64} />
              <Tooltip
                formatter={(v) => [inr(v), 'Spent']}
                contentStyle={{ backgroundColor: '#12151C', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.12)', color: '#F4F4F0', fontSize: '13px' }}
              />
              <Bar dataKey="amount" fill="#F4F4F0" radius={[6, 6, 0, 0]} maxBarSize={44} />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">No expenses logged this month yet.</p>
        )}
      </div>

      {d.insights.length > 0 && (
        <div className="panel space-y-2">
          <h2 className="font-display text-sm font-semibold text-[#F4F4F0]">Insights</h2>
          <ul className="space-y-1.5 text-sm text-zinc-400">
            {d.insights.map((i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                <span>{i}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const money = [['amount', 'number'], ['date', 'date'], ['note', 'text']];
const pages = {
  expenses: [...money, ['categoryId', 'category']],
  incomes: money,
  tasks: [['title', 'text'], ['due', 'date'], ['priority', 'priority']],
  goals: [['title', 'text'], ['progress', 'number'], ['deadline', 'date']],
  habits: [['title', 'text']],
};
const labels = {
  amount: 'Amount (₹)',
  date: 'Date',
  note: 'Note',
  categoryId: 'Category',
  title: 'Title',
  due: 'Due date',
  priority: 'Priority',
  progress: 'Progress (%)',
  deadline: 'Deadline',
};
const priorityStyles = {
  high: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  medium: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  low: 'border-white/10 bg-white/[0.04] text-zinc-400',
};

function List({ name }) {
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const { data, error, run } = useData(`/${name}?page=${page}`);
  const cats = useData('/categories').data ?? [];
  const value = (r, k) => (k === 'amount' ? r[k] / 100 : ['date', 'due', 'deadline'].includes(k) ? r[k]?.slice(0, 10) ?? '' : r[k]);

  const listRef = useGsapScope(() => {
    if (!data?.length) return;
    gsap.from('.list-row', {
      y: 12,
      opacity: 0,
      duration: 0.35,
      stagger: 0.03,
      ease: 'power2.out',
    });
  }, [name, page, data?.length]);

  async function save(e) {
    e.preventDefault();
    const form = e.target;
    const body = Object.fromEntries(new FormData(form));
    for (const k of ['due', 'deadline']) if (body[k] === '') body[k] = null;
    if (name === 'tasks') body.done = edit?.done ?? false;
    if (await run(edit ? `/${name}/${edit.id}` : `/${name}`, edit ? 'PUT' : 'POST', body)) {
      setEdit(null);
      form.reset();
    }
  }

  const options = (type) => (type === 'category' ? cats.map((c) => [c.id, c.name]) : ['medium', 'high', 'low'].map((p) => [p, p]));

  return (
    <div ref={listRef} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold capitalize tracking-tight text-[#F4F4F0]">{name}</h1>
          <p className="mt-1 text-sm text-zinc-400">Manage and review your {name}.</p>
        </div>
        {data && <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-300">{data.length} shown</span>}
      </div>

      <form key={(edit?.id ?? 'new') + cats.length} onSubmit={save} className="panel space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pages[name].map(([k, type]) => (
            <label key={k} className="block space-y-1.5 text-xs font-medium text-zinc-400">
              <span>{labels[k]}</span>
              {['category', 'priority'].includes(type) ? (
                <select name={k} defaultValue={edit?.[k]}>
                  {options(type).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              ) : (
                <input
                  name={k}
                  type={type}
                  step="0.01"
                  defaultValue={edit ? value(edit, k) : ''}
                  required={['amount', 'date', 'title'].includes(k)}
                />
              )}
            </label>
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <Magnetic><button className="btn-primary">{edit ? 'Save changes' : `Add ${name.slice(0, -1)}`}</button></Magnetic>
          {edit && <button type="button" className="btn-secondary" onClick={() => setEdit(null)}>Cancel</button>}
        </div>
      </form>

      <Status data={data} error={error} />

      {data && (
        <div className="panel overflow-hidden p-0">
          {data.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500">No {name} recorded yet.</p>
          ) : (
            <ul className="divide-y divide-white/[0.06]">
              {data.map((r) => {
                const dateStr = value(r, 'date') || value(r, 'due') || value(r, 'deadline');
                const catName = cats.find((c) => c.id === r.categoryId)?.name;
                return (
                  <li key={r.id} className="list-row flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-white/[0.03]">
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      {name === 'goals' && <ProgressRing value={r.progress} />}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`text-sm font-medium tabular-nums ${r.done ? 'line-through text-zinc-500' : 'text-[#F4F4F0]'}`}>
                            {r.title ?? inr(r.amount)}
                          </span>
                          {catName && <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-xs font-medium text-zinc-300">{catName}</span>}
                          {name === 'tasks' && (
                            <span className={`rounded-md border px-2 py-0.5 text-xs font-medium capitalize ${priorityStyles[r.priority] ?? priorityStyles.medium}`}>
                              {r.priority}
                            </span>
                          )}
                          {name === 'goals' && r.progress >= 100 && (
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-300">
                              Completed
                            </span>
                          )}
                          {name === 'habits' && (
                            <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium tabular-nums text-emerald-300">
                              {r.streak}-day streak
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                          {r.note && <span className="text-zinc-400">{r.note}</span>}
                          {dateStr && <span className="tabular-nums">{dateStr}</span>}
                          {name === 'goals' && (
                            <div className="flex items-center gap-2">
                              <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                                <div className="h-full rounded-full bg-[#F4F4F0] transition-all duration-700 ease-out" style={{ width: `${r.progress}%` }} />
                              </div>
                              <span className="tabular-nums font-medium text-zinc-300">{r.progress}%</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {name === 'habits' && (
                        <button className="btn-secondary !py-1.5 text-xs" onClick={() => run(`/habits/${r.id}/log`, 'POST')}>
                          Done today
                        </button>
                      )}
                      {name === 'tasks' && (
                        <button
                          className="btn-secondary !py-1.5 text-xs"
                          onClick={() => run(`/tasks/${r.id}`, 'PUT', { title: r.title, priority: r.priority, due: value(r, 'due') || null, done: !r.done })}
                        >
                          {r.done ? 'Reopen' : 'Complete'}
                        </button>
                      )}
                      <button className="btn-ghost text-xs" onClick={() => setEdit(r)}>Edit</button>
                      <button className="btn-ghost text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300" onClick={() => confirm('Delete this item?') && run(`/${name}/${r.id}`, 'DELETE')}>
                        Delete
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      <div className="flex items-center justify-between">
        <button className="btn-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span className="text-xs font-medium text-zinc-500">Page {page}</span>
        <button className="btn-secondary" disabled={!data || data.length < 50} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </div>
  );
}

function Settings() {
  const [error, setError] = useState('');
  async function download() {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(await api('/export'), null, 2)]));
      a.download = 'lifesync.json';
      a.click();
    } catch (e) {
      setError(e.message);
    }
  }
  const remove = () =>
    confirm('Permanently delete your account and all data?') &&
    api('/account', 'DELETE').then(() => {
      sessionStorage.clear();
      localStorage.clear();
      location.assign('/');
    }, (e) => setError(e.message));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F4F4F0]">Settings</h1>
        <p className="mt-1 text-sm text-zinc-400">Workspace defaults, data portability, and account management.</p>
      </div>
      {error && <div role="alert" className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">{error}</div>}
      <div className="panel flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#F4F4F0]">Export data</h2>
          <p className="text-xs text-zinc-400">Currency: INR · Timezone: Asia/Kolkata</p>
        </div>
        <button className="btn-secondary" onClick={download}>Download JSON</button>
      </div>
      <div className="panel flex flex-wrap items-center justify-between gap-4 border-rose-500/20">
        <div>
          <h2 className="text-sm font-semibold text-rose-400">Delete account</h2>
          <p className="text-xs text-zinc-400">Permanently remove your profile and all financial and task records.</p>
        </div>
        <button className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-sm font-medium text-rose-300 transition-colors hover:bg-rose-500/20" onClick={remove}>
          Delete account
        </button>
      </div>
    </div>
  );
}

function AnimatedRoutes() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="animate-view">
      <Routes>
        <Route path="/" element={<Dashboard />} />
        {Object.keys(pages).map((n) => <Route key={n} path={`/${n}`} element={<List key={n} name={n} />} />)}
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </div>
  );
}

function App() {
  useLenisSmoothScroll();
  const [loaded, setLoaded] = useState(() => sessionStorage.getItem('ls_preloaded') === '1');
  const finishPreload = useCallback(() => {
    sessionStorage.setItem('ls_preloaded', '1');
    setLoaded(true);
  }, []);

  return (
    <>
      {!loaded && <Preloader onDone={finishPreload} />}
      {!sessionStorage.token ? (
        <Auth ready={loaded} />
      ) : (
        <BrowserRouter>
          <header className="sticky top-0 z-20 border-b border-white/[0.08] bg-[#0B0D11]/85 backdrop-blur-md">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 py-3 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2.5 pr-2">
                <BrandMark />
                <span className="font-display text-base font-semibold tracking-tight text-[#F4F4F0]">LifeSync</span>
              </div>
              <nav className="flex flex-wrap items-center gap-1">
                {['', ...Object.keys(pages), 'settings'].map((p) => (
                  <NavLink
                    key={p}
                    to={`/${p}`}
                    end
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-1.5 text-sm font-medium capitalize transition-colors ${
                        isActive ? 'bg-[#F4F4F0] text-[#0B0D11]' : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
                      }`
                    }
                  >
                    {p || 'dashboard'}
                  </NavLink>
                ))}
              </nav>
              <button
                className="btn-ghost ml-auto text-xs"
                onClick={() => {
                  if (!confirm('Log out of LifeSync?')) return;
                  sessionStorage.clear();
                  localStorage.clear();
                  location.assign('/');
                }}
              >
                Log out
              </button>
            </div>
          </header>
          <main className="mx-auto max-w-5xl px-4 py-6 sm:px-6 lg:px-8">
            <AnimatedRoutes />
          </main>
        </BrowserRouter>
      )}
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
