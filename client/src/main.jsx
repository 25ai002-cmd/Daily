import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import './style.css';

const API = import.meta.env.VITE_API_URL;
const inr = (p) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(p / 100);
async function api(path, method = 'GET', body) {
  const res = await fetch(`${API}/api${path}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sessionStorage.token}` }, body: body && JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: 'Server unavailable. Try again shortly.' }));
  if (res.status === 401 && sessionStorage.token) { sessionStorage.clear(); location.assign('/'); }
  if (!res.ok) throw new Error(data.error);
  return data;
}
function useData(path) {
  const [data, setData] = useState(), [error, setError] = useState('');
  const load = () => api(path).then(setData, (e) => setError(e.message));
  useEffect(() => { load(); }, [path]);
  const run = async (...args) => { try { setError(''); await api(...args); await load(); return true; } catch (e) { setError(e.message); } };
  return { data, error, run };
}
const Status = ({ data, error }) => <>{error && <p role="alert" className="text-red-700">{error}</p>}{!data && !error && <p>Loading…</p>}</>;

const hash = new URLSearchParams(location.hash.slice(1));
if (hash.get('token')) { sessionStorage.token = hash.get('token'); history.replaceState(null, '', '/'); }
const authError = hash.get('error') || '';
if (authError) history.replaceState(null, '', '/');

function Auth() {
  const [isNew, setNew] = useState(false), [error, setError] = useState(authError), [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    const f = Object.fromEntries(new FormData(e.target));
    try {
      const r = await api(`/auth/${isNew ? 'register' : 'login'}`, 'POST', { ...f, age14: f.age14 === 'on' });
      sessionStorage.token = r.token; location.assign('/');
    } catch (x) { setError(x.message); setBusy(false); }
  }
  return <form onSubmit={submit} className="panel mx-auto mt-16 max-w-sm space-y-3">
    <h1 className="text-2xl font-semibold">LifeSync</h1>
    {isNew && <input name="name" placeholder="Your name" required />}
    <input name="email" type="email" placeholder="Email" required />
    <input name="password" type="password" placeholder="Password (8+ characters)" minLength={8} required />
    {isNew && <label className="flex gap-2"><input name="age14" type="checkbox" className="!w-auto" required />I am 14 or older</label>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    <button disabled={busy}>{isNew ? 'Create account' : 'Log in'}</button>
    <a href={`${API}/api/auth/google`} className="block w-full rounded border border-slate-300 py-2 text-center text-sm font-medium text-slate-800 hover:bg-slate-50">Continue with Google</a>
    <button type="button" className="quiet" onClick={() => setNew(!isNew)}>{isNew ? 'I have an account' : 'Create an account'}</button>
  </form>;
}

function Dashboard() {
  const { data: d, error, run } = useData('/dashboard');
  if (!d) return <Status error={error} />;
  const stats = [['Spent today', inr(d.today)], ['Spent this month', inr(d.total)], ['Income this month', inr(d.income)], ['Budget left', d.budget == null ? 'Not set' : inr(d.budget - d.total)], ['Daily average', inr(d.dailyAverage)], ['Last month', inr(d.lastMonth)]];
  return <div className="space-y-4">
    <Status data={d} error={error} />
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3">{stats.map(([k, v]) => <div className="panel" key={k}><p className="text-sm text-slate-600">{k}</p><p className="text-xl font-semibold">{v}</p></div>)}</div>
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run('/budget', 'PUT', { amount: e.target.amount.value }); }}>
      <input name="amount" type="number" step="0.01" min="0.01" placeholder="This month’s budget (₹)" required /><button>Save budget</button>
    </form>
    <div className="panel"><h2 className="font-semibold">Spending by category</h2>
      {d.byCategory.length ? <ResponsiveContainer height={240}><BarChart data={d.byCategory}><XAxis dataKey="name" /><YAxis tickFormatter={(v) => v / 100} /><Tooltip formatter={(v) => inr(v)} /><Bar dataKey="amount" fill="#1e40af" /></BarChart></ResponsiveContainer> : <p>Add an expense to see your chart.</p>}
    </div>
    {d.insights.length > 0 && <ul className="panel">{d.insights.map((i) => <li key={i}>{i}</li>)}</ul>}
  </div>;
}

const money = [['amount', 'number'], ['date', 'date'], ['note', 'text']];
const pages = { expenses: [...money, ['categoryId', 'category']], incomes: money, tasks: [['title', 'text'], ['due', 'date'], ['priority', 'priority']], goals: [['title', 'text'], ['progress', 'number'], ['deadline', 'date']], habits: [['title', 'text']] };
const labels = { amount: 'Amount (₹)', date: 'Date', note: 'Note', categoryId: 'Category', title: 'Title', due: 'Due date', priority: 'Priority', progress: 'Progress %', deadline: 'Deadline' };

function List({ name }) {
  const [page, setPage] = useState(1), [edit, setEdit] = useState(null);
  const { data, error, run } = useData(`/${name}?page=${page}`);
  const cats = useData('/categories').data ?? [];
  const value = (r, k) => (k === 'amount' ? r[k] / 100 : ['date', 'due', 'deadline'].includes(k) ? r[k]?.slice(0, 10) ?? '' : r[k]);
  async function save(e) {
    e.preventDefault();
    const form = e.target, body = Object.fromEntries(new FormData(form));
    for (const k of ['due', 'deadline']) if (body[k] === '') body[k] = null;
    if (name === 'tasks') body.done = edit?.done ?? false;
    if (await run(edit ? `/${name}/${edit.id}` : `/${name}`, edit ? 'PUT' : 'POST', body)) { setEdit(null); form.reset(); }
  }
  const options = (type) => (type === 'category' ? cats.map((c) => [c.id, c.name]) : ['medium', 'high', 'low'].map((p) => [p, p]));
  return <div className="space-y-4">
    <h1 className="text-2xl font-semibold capitalize">{name}</h1>
    <form key={(edit?.id ?? 'new') + cats.length} onSubmit={save} className="panel grid gap-2 md:grid-cols-2">
      {pages[name].map(([k, type]) => <label key={k} className="text-sm">{labels[k]}
        {['category', 'priority'].includes(type) ? <select name={k} defaultValue={edit?.[k]}>{options(type).map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
          : <input name={k} type={type} step="0.01" defaultValue={edit ? value(edit, k) : ''} required={['amount', 'date', 'title'].includes(k)} />}
      </label>)}
      <button>{edit ? 'Save changes' : 'Add'}</button>
      {edit && <button type="button" className="quiet" onClick={() => setEdit(null)}>Cancel</button>}
    </form>
    <Status data={data} error={error} />
    {data?.length === 0 && <p>Nothing here yet.</p>}
    {data?.map((r) => <div key={r.id} className="panel flex flex-wrap items-center gap-2">
      <span className={`mr-auto ${r.done ? 'line-through' : ''}`}>{r.title ?? `${inr(r.amount)} ${cats.find((c) => c.id === r.categoryId)?.name ?? ''} ${r.note}`} <small>{value(r, 'date') || value(r, 'due') || value(r, 'deadline')}{name === 'goals' && ` ${r.progress}%`}{name === 'habits' && `${r.streak}-day streak`}</small></span>
      {name === 'habits' && <button onClick={() => run(`/habits/${r.id}/log`, 'POST')}>Done today</button>}
      {name === 'tasks' && <button className="quiet" onClick={() => run(`/tasks/${r.id}`, 'PUT', { title: r.title, priority: r.priority, due: value(r, 'due') || null, done: !r.done })}>{r.done ? 'Reopen' : 'Complete'}</button>}
      <button className="quiet" onClick={() => setEdit(r)}>Edit</button>
      <button className="quiet" onClick={() => confirm('Delete this item?') && run(`/${name}/${r.id}`, 'DELETE')}>Delete</button>
    </div>)}
    <div><button className="quiet" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button className="quiet" disabled={!data || data.length < 50} onClick={() => setPage(page + 1)}>Next</button></div>
  </div>;
}

function Settings() {
  const [error, setError] = useState('');
  async function download() {
    try {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(await api('/export'), null, 2)]));
      a.download = 'lifesync.json'; a.click();
    } catch (e) { setError(e.message); }
  }
  const remove = () => confirm('Permanently delete your account and all data?') && api('/account', 'DELETE').then(() => { sessionStorage.clear(); location.assign('/'); }, (e) => setError(e.message));
  return <div className="panel space-y-3"><p>Currency: INR. Timezone: Asia/Kolkata.</p>{error && <p role="alert" className="text-red-700">{error}</p>}
    <button onClick={download}>Export my data</button> <button className="quiet" onClick={remove}>Delete account</button></div>;
}

function App() {
  if (!sessionStorage.token) return <Auth />;
  return <BrowserRouter>
    <nav className="flex flex-wrap gap-4 bg-slate-900 p-4 text-white">
      {['', ...Object.keys(pages), 'settings'].map((p) => <NavLink key={p} to={`/${p}`} end className={({ isActive }) => `capitalize ${isActive ? 'underline' : ''}`}>{p || 'dashboard'}</NavLink>)}
      <button className="quiet !text-white ml-auto !py-0" onClick={() => { sessionStorage.clear(); location.assign('/'); }}>Log out</button>
    </nav>
    <main className="mx-auto max-w-4xl p-4"><Routes>
      <Route path="/" element={<Dashboard />} />
      {Object.keys(pages).map((n) => <Route key={n} path={`/${n}`} element={<List key={n} name={n} />} />)}
      <Route path="/settings" element={<Settings />} />
    </Routes></main>
  </BrowserRouter>;
}
createRoot(document.getElementById('root')).render(<App />);
