'use strict';

require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const path       = require('path');
const rateLimit  = require('express-rate-limit');
const cron       = require('node-cron');

const { setup }      = require('./db/setup');
const { runPairing } = require('./lib/pairing');
const usersRouter    = require('./routes/users');
const adminRouter    = require('./routes/admin');

// ─── Bootstrap DB ────────────────────────────────────────────────────────────
setup();

// ─── App ─────────────────────────────────────────────────────────────────────
const app = express();

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Rate limiting ───────────────────────────────────────────────────────────
const publicLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests — please try again later.' },
});

const adminLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/users', publicLimiter, usersRouter);
app.use('/api/admin', adminLimiter, adminRouter);

// Health check
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// Catch-all → SPA
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ─── Error handler ───────────────────────────────────────────────────────────
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error.' });
});

// ─── Cron — monthly pairing ──────────────────────────────────────────────────
const cronExp = process.env.PAIRING_CRON || '0 9 1 * *';

if (cron.validate(cronExp)) {
  cron.schedule(cronExp, async () => {
    console.log(`⏰ Cron triggered pairing at ${new Date().toISOString()}`);
    try {
      const result = await runPairing('cron');
      console.log(`✅ Pairing complete: ${result.pairs.length} pairs made`);
    } catch (err) {
      console.error('❌ Cron pairing failed:', err.message);
    }
  }, { timezone: 'UTC' });

  console.log(`📅 Monthly pairing cron scheduled: "${cronExp}" (UTC)`);
} else {
  console.warn('⚠️  Invalid PAIRING_CRON expression — cron not started.');
}

// ─── Start ───────────────────────────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3000', 10);
app.listen(PORT, () => {
  console.log(`\n☕ Coffee Roulette running on http://localhost:${PORT}`);
  console.log(`   NODE_ENV  : ${process.env.NODE_ENV || 'development'}`);
  console.log(`   From email: ${process.env.FROM_EMAIL || '(not set)'}`);
  console.log(`   Resend    : ${process.env.RESEND_API_KEY === 're_placeholder' || !process.env.RESEND_API_KEY ? 'DEV MODE (emails logged only)' : 'configured'}\n`);
});
