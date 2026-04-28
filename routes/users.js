'use strict';

const express = require('express');
const router  = express.Router();
const { getDb }        = require('../db/setup');
const { sendWelcome, sendUnsubscribe } = require('../lib/email');

// POST /api/users/signup
router.post('/signup', async (req, res) => {
  const { name, email } = req.body || {};

  if (!name || !email)
    return res.status(400).json({ error: 'Name and email are required.' });

  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRe.test(email))
    return res.status(400).json({ error: 'Invalid email address.' });

  const db = getDb();
  const clean = email.trim().toLowerCase();
  const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(clean);

  if (existing) {
    if (existing.active)
      return res.status(409).json({ error: 'This email is already subscribed.' });

    // Re-subscribe
    db.prepare(`
      UPDATE users SET active = 1, name = ?, updated_at = datetime('now') WHERE email = ?
    `).run(name.trim(), clean);

    try { await sendWelcome(clean, name.trim()); } catch (_) {}
    return res.json({ message: `Welcome back, ${name.trim()}! You've been re-subscribed.`, resubscribed: true });
  }

  db.prepare(`
    INSERT INTO users (name, email) VALUES (?, ?)
  `).run(name.trim(), clean);

  try { await sendWelcome(clean, name.trim()); } catch (_) {}

  res.status(201).json({ message: `Welcome, ${name.trim()}! Check your inbox for a welcome email.` });
});

// POST /api/users/unsubscribe
router.post('/unsubscribe', async (req, res) => {
  const { email } = req.body || {};
  if (!email) return res.status(400).json({ error: 'Email is required.' });

  const db = getDb();
  const clean = email.trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(clean);

  if (!user || !user.active)
    return res.status(404).json({ error: 'No active subscription found for this email.' });

  db.prepare(`
    UPDATE users SET active = 0, updated_at = datetime('now') WHERE email = ?
  `).run(clean);

  try { await sendUnsubscribe(clean, user.name); } catch (_) {}

  res.json({ message: `You've been unsubscribed, ${user.name}. We'll miss you!` });
});

module.exports = router;
