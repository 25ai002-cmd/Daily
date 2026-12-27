import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { today, monthRange, streak } from './lib.js';

const { JWT_SECRET, FRONTEND_URL, PORT = 4000, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
if (!JWT_SECRET || !FRONTEND_URL) throw new Error('Set JWT_SECRET and FRONTEND_URL');
const frontendOrigin = FRONTEND_URL.replace(/\/$/, '');
const defaultCategories = ['Food', 'Travel', 'Education', 'Bills', 'Shopping', 'Health', 'Fun', 'Other'];
BigInt.prototype.toJSON = function () { return Number(this); };
const db = new PrismaClient();
const app = express();
app.set('trust proxy', 1);
app.use(helmet(), cors({ origin: frontendOrigin }), express.json({ limit: '50kb' }));
const fail = (status, message) => Object.assign(new Error(message), { status });
app.get('/api/health', async (req, res) => { await db.$queryRaw`SELECT 1`; res.json({ ok: true }); });

const limit = rateLimit({ windowMs: 15 * 60e3, limit: 20 });
const creds = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(8).max(72) });
const token = (u) => ({ token: jwt.sign({ sub: u.id }, JWT_SECRET, { expiresIn: '1d' }), name: u.name });
app.post('/api/auth/register', limit, async (req, res) => {
  const { email, password, name } = creds.extend({ name: z.string().trim().min(1).max(60), age14: z.literal(true) }).parse(req.body);
  const user = await db.user.create({ data: { email, name, passwordHash: await bcrypt.hash(password, 12), categories: { create: defaultCategories.map((name) => ({ name })) } } });
  res.status(201).json(token(user));
});
app.post('/api/auth/login', limit, async (req, res) => {
  const { email, password } = creds.parse(req.body);
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) throw fail(401, 'Wrong email or password');
  res.json(token(user));
});
const googleRedirectUri = (req) => `${req.protocol}://${req.get('host')}/api/auth/google/callback`;
app.get('/api/auth/google', (req, res) => {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) throw fail(503, 'Google sign-in is not configured');
  const state = jwt.sign({ purpose: 'google_oauth' }, JWT_SECRET, { expiresIn: '10m' });
  const params = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID,
    redirect_uri: googleRedirectUri(req),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});
app.get('/api/auth/google/callback', async (req, res) => {
  try {
    if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) throw fail(503, 'Google sign-in is not configured');
    const { code, state, error } = req.query;
    if (error || typeof code !== 'string' || typeof state !== 'string') throw fail(400, 'Google sign-in cancelled');
    const verified = jwt.verify(state, JWT_SECRET, { algorithms: ['HS256'] });
    if (verified.purpose !== 'google_oauth') throw fail(400, 'Invalid OAuth state');
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: GOOGLE_CLIENT_ID,
        client_secret: GOOGLE_CLIENT_SECRET,
        code,
        grant_type: 'authorization_code',
        redirect_uri: googleRedirectUri(req),
      }),
    });
    const tokens = await tokenRes.json();
    if (!tokenRes.ok || !tokens.access_token) throw fail(401, 'Google token exchange failed');
    const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const info = await userRes.json();
    if (!userRes.ok || !info.email || !info.email_verified) throw fail(401, 'Verified Google email required');
    const email = info.email.toLowerCase();
    let user = await db.user.findUnique({ where: { email } });
    if (!user) {
      user = await db.user.create({
        data: {
          email,
          name: (info.name || email.split('@')[0]).slice(0, 60),
          categories: { create: defaultCategories.map((name) => ({ name })) },
        },
      });
    }
    res.redirect(`${frontendOrigin}/#token=${encodeURIComponent(token(user).token)}`);
  } catch (err) {
    res.redirect(`${frontendOrigin}/#error=${encodeURIComponent(err.status ? err.message : 'Google sign-in failed')}`);
  }
});
app.use('/api', (req, res, next) => {
  try { req.userId = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET, { algorithms: ['HS256'] }).sub; }
  catch { throw fail(401, 'Please log in again'); }
  next();
});

const title = z.string().trim().min(1).max(120);
const date = z.string().date().transform((d) => new Date(d));
const amount = z.coerce.number().positive().max(1e9).transform((r) => BigInt(Math.round(r * 100))).refine((p) => p > 0n, 'Amount too small');
const note = z.string().max(200).default('');
const resources = {
  expenses: [db.expense, z.object({ amount, date, note, categoryId: z.string().uuid() }), { date: 'desc' }],
  incomes: [db.income, z.object({ amount, date, note }), { date: 'desc' }],
  tasks: [db.task, z.object({ title, due: date.nullish(), priority: z.enum(['low', 'medium', 'high']).default('medium'), done: z.boolean().default(false) }), [{ done: 'asc' }, { due: 'asc' }]],
  goals: [db.goal, z.object({ title, progress: z.coerce.number().int().min(0).max(100).default(0), deadline: date.nullish() }), { title: 'asc' }],
  habits: [db.habit, z.object({ title }), { title: 'asc' }],
};
async function checkCategory(data, userId) {
  if (data.categoryId && !(await db.category.findFirst({ where: { id: data.categoryId, userId } }))) throw fail(400, 'Unknown category');
}
for (const [name, [model, schema, orderBy]] of Object.entries(resources)) {
  app.get(`/api/${name}`, async (req, res) => {
    const page = z.coerce.number().int().min(1).default(1).parse(req.query.page);
    const include = name === 'habits' ? { logs: { orderBy: { date: 'desc' }, take: 400 } } : undefined;
    const rows = await model.findMany({ where: { userId: req.userId }, orderBy, include, take: 50, skip: (page - 1) * 50 });
    res.json(name === 'habits' ? rows.map(({ logs, ...h }) => ({ ...h, streak: streak(logs.map((l) => l.date.toISOString().slice(0, 10)), today()) })) : rows);
  });
  app.post(`/api/${name}`, async (req, res) => {
    const data = schema.parse(req.body);
    await checkCategory(data, req.userId);
    res.status(201).json(await model.create({ data: { ...data, userId: req.userId } }));
  });
  app.put(`/api/${name}/:id`, async (req, res) => {
    const data = schema.parse(req.body);
    await checkCategory(data, req.userId);
    const { count } = await model.updateMany({ where: { id: req.params.id, userId: req.userId }, data });
    if (!count) throw fail(404, 'Not found');
    res.json({ ok: true });
  });
  app.delete(`/api/${name}/:id`, async (req, res) => {
    const { count } = await model.deleteMany({ where: { id: req.params.id, userId: req.userId } });
    if (!count) throw fail(404, 'Not found');
    res.json({ ok: true });
  });
}
app.post('/api/habits/:id/log', async (req, res) => {
  if (!(await db.habit.findFirst({ where: { id: req.params.id, userId: req.userId } }))) throw fail(404, 'Not found');
  const key = { habitId: req.params.id, date: new Date(today()) };
  await db.habitLog.upsert({ where: { habitId_date: key }, create: key, update: {} });
  res.json({ ok: true });
});
app.get('/api/categories', async (req, res) => res.json(await db.category.findMany({ where: { userId: req.userId }, orderBy: { name: 'asc' } })));
app.put('/api/budget', async (req, res) => {
  const data = { userId: req.userId, month: today().slice(0, 7) };
  const value = amount.parse(req.body.amount);
  await db.budget.upsert({ where: { userId_month: data }, create: { ...data, amount: value }, update: { amount: value } });
  res.json({ ok: true });
});
app.get('/api/dashboard', async (req, res) => {
  const userId = req.userId, month = today().slice(0, 7), range = monthRange(month);
  const prevMonth = new Date(range.gte.getTime() - 1).toISOString().slice(0, 7);
  const [spent, previous, income, budget, todays, cats] = await Promise.all([
    db.expense.groupBy({ by: ['categoryId'], where: { userId, date: range }, _sum: { amount: true } }),
    db.expense.aggregate({ where: { userId, date: monthRange(prevMonth) }, _sum: { amount: true } }),
    db.income.aggregate({ where: { userId, date: range }, _sum: { amount: true } }),
    db.budget.findUnique({ where: { userId_month: { userId, month } } }),
    db.expense.aggregate({ where: { userId, date: new Date(today()) }, _sum: { amount: true } }),
    db.category.findMany({ where: { userId } }),
  ]);
  const byCategory = spent.map((s) => ({ name: cats.find((c) => c.id === s.categoryId).name, amount: Number(s._sum.amount) })).sort((a, b) => b.amount - a.amount);
  const total = byCategory.reduce((n, c) => n + c.amount, 0);
  const last = Number(previous._sum.amount ?? 0);
  const insights = [];
  if (byCategory[0]) insights.push(`${byCategory[0].name} is your biggest category this month.`);
  if (last && total > last) insights.push('You have already spent more than in all of last month.');
  if (budget && total > Number(budget.amount) * 0.8) insights.push('You have used over 80% of this month’s budget.');
  res.json({ total, today: todays._sum.amount ?? 0, income: income._sum.amount ?? 0, budget: budget?.amount ?? null, dailyAverage: total / Number(today().slice(8)), lastMonth: last, byCategory, insights });
});
app.get('/api/export', async (req, res) => {
  const { passwordHash, ...data } = await db.user.findUnique({ where: { id: req.userId }, include: { categories: true, expenses: true, incomes: true, budgets: true, tasks: true, goals: true, habits: { include: { logs: true } } } });
  res.json(data);
});
app.delete('/api/account', async (req, res) => { await db.user.delete({ where: { id: req.userId } }); res.json({ ok: true }); });
app.use((err, req, res, next) => {
  if (err instanceof z.ZodError) return res.status(400).json({ error: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ') });
  if (err.code === 'P2002') return res.status(409).json({ error: 'That already exists' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Something went wrong' });
});
app.listen(PORT);
