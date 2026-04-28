'use strict';

const { getDb } = require('../db/setup');
const { sendPairing } = require('./email');

/**
 * Shuffles an array in-place (Fisher–Yates).
 */
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Build a set of past pair keys for quick lookup.
 * Key format: "min_id:max_id"
 */
function buildPastPairs() {
  const db = getDb();
  const rows = db.prepare('SELECT user1_id, user2_id FROM pairs').all();
  const seen = new Set();
  for (const { user1_id, user2_id } of rows) {
    const key = `${Math.min(user1_id, user2_id)}:${Math.max(user1_id, user2_id)}`;
    seen.add(key);
  }
  return seen;
}

function pairKey(a, b) {
  return `${Math.min(a, b)}:${Math.max(a, b)}`;
}

/**
 * Greedy pairing — tries to avoid past pairs, falls back to any available
 * partner if no fresh match is possible.
 *
 * Returns: { pairs: [{u1, u2}], leftover: user|null }
 */
function computePairs(users) {
  const past = buildPastPairs();
  const pool = shuffle([...users]);
  const used = new Set();
  const pairs = [];

  for (let i = 0; i < pool.length; i++) {
    if (used.has(pool[i].id)) continue;

    // Try to find an un-seen partner first
    let matched = false;
    for (let j = i + 1; j < pool.length; j++) {
      if (used.has(pool[j].id)) continue;
      if (!past.has(pairKey(pool[i].id, pool[j].id))) {
        pairs.push({ u1: pool[i], u2: pool[j] });
        used.add(pool[i].id);
        used.add(pool[j].id);
        matched = true;
        break;
      }
    }

    // Fall back to any remaining partner (all have been seen before)
    if (!matched) {
      for (let j = i + 1; j < pool.length; j++) {
        if (used.has(pool[j].id)) continue;
        pairs.push({ u1: pool[i], u2: pool[j] });
        used.add(pool[i].id);
        used.add(pool[j].id);
        matched = true;
        break;
      }
    }
  }

  const leftover = pool.find(u => !used.has(u.id)) || null;
  return { pairs, leftover };
}

/**
 * Run a full pairing session:
 *   1. Compute pairs
 *   2. Persist to DB inside a transaction
 *   3. Send emails
 *
 * @param {string} triggeredBy - 'cron' | 'admin'
 * @returns session summary object
 */
async function runPairing(triggeredBy = 'admin') {
  const db = getDb();

  // Fetch active users
  const users = db.prepare('SELECT id, name, email FROM users WHERE active = 1').all();

  if (users.length < 2) {
    throw new Error('Need at least 2 active subscribers to run a pairing.');
  }

  const { pairs, leftover } = computePairs(users);

  // Persist in a transaction
  const insertSession = db.prepare(
    'INSERT INTO pairing_sessions (triggered_by) VALUES (?)'
  );
  const insertPair = db.prepare(
    'INSERT INTO pairs (session_id, user1_id, user2_id) VALUES (?, ?, ?)'
  );

  const sessionId = db.transaction(() => {
    const { lastInsertRowid } = insertSession.run(triggeredBy);
    for (const { u1, u2 } of pairs) {
      insertPair.run(lastInsertRowid, u1.id, u2.id);
    }
    return lastInsertRowid;
  })();

  // Send emails (best effort — don't roll back DB on email failure)
  const emailResults = [];
  for (const { u1, u2 } of pairs) {
    try {
      await sendPairing(u1.email, u1.name, u2.name, u2.email);
      await sendPairing(u2.email, u2.name, u1.name, u1.email);
      emailResults.push({ u1: u1.email, u2: u2.email, ok: true });
    } catch (err) {
      emailResults.push({ u1: u1.email, u2: u2.email, ok: false, error: err.message });
    }
  }

  const session = db.prepare(`
    SELECT id, ran_at, triggered_by FROM pairing_sessions WHERE id = ?
  `).get(sessionId);

  return {
    session,
    pairs: pairs.map(({ u1, u2 }) => ({ u1, u2 })),
    leftover,
    emailResults,
  };
}

module.exports = { runPairing };
