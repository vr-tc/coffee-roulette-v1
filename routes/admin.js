'use strict';

const express = require('express');
const router  = express.Router();
const { getDb }    = require('../db/setup');
const { runPairing } = require('../lib/pairing');

// ─── Simple token auth middleware ────────────────────────────────────────────
function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (!token || token !== process.env.ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Unauthorized.' });
  }
  next();
}

// POST /api/admin/login
router.post('/login', (req, res) => {
  const { password } = req.body || {};
  if (password && password === process.env.ADMIN_PASSWORD) {
    return res.json({ ok: true, token: process.env.ADMIN_PASSWORD });
  }
  res.status(401).json({ error: 'Incorrect password.' });
});

// GET /api/admin/subscribers
router.get('/subscribers', requireAdmin, (req, res) => {
  const db = getDb();
  const users = db.prepare(`
    SELECT id, name, email, active, joined_at, updated_at
    FROM users ORDER BY joined_at DESC
  `).all();

  const stats = {
    total:    users.length,
    active:   users.filter(u => u.active).length,
    inactive: users.filter(u => !u.active).length,
    sessions: db.prepare('SELECT COUNT(*) as n FROM pairing_sessions').get().n,
  };

  res.json({ stats, users });
});

// GET /api/admin/history
router.get('/history', requireAdmin, (req, res) => {
  const db = getDb();
  const sessions = db.prepare(`
    SELECT id, ran_at, triggered_by FROM pairing_sessions ORDER BY ran_at DESC
  `).all();

  const pairs = db.prepare(`
    SELECT p.session_id,
           u1.name AS name1, u1.email AS email1,
           u2.name AS name2, u2.email AS email2
    FROM pairs p
    JOIN users u1 ON u1.id = p.user1_id
    JOIN users u2 ON u2.id = p.user2_id
  `).all();

  const pairsBySession = {};
  for (const pair of pairs) {
    if (!pairsBySession[pair.session_id]) pairsBySession[pair.session_id] = [];
    pairsBySession[pair.session_id].push(pair);
  }

  const result = sessions.map(s => ({
    ...s,
    pairs: pairsBySession[s.id] || [],
  }));

  res.json(result);
});

// POST /api/admin/pair  — manually trigger a pairing round
router.post('/pair', requireAdmin, async (req, res) => {
  try {
    const result = await runPairing('admin');
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/admin/emails
router.get('/emails', requireAdmin, (req, res) => {
  const db = getDb();
  const logs = db.prepare(`
    SELECT id, type, to_email, to_name, subject, body, status, error, sent_at
    FROM email_log ORDER BY sent_at DESC LIMIT 500
  `).all();
  res.json(logs);
});

module.exports = router;
