'use strict';

require('dotenv').config();
const { Resend } = require('resend');
const { getDb } = require('../db/setup');

const resend = new Resend(process.env.RESEND_API_KEY || '');

const FROM = {
  email: process.env.FROM_EMAIL || 'coffee-roulette@example.com',
  name:  process.env.FROM_NAME  || 'Coffee Roulette',
};
const APP_NAME = process.env.APP_NAME || 'Coffee Roulette';
const APP_URL  = process.env.APP_URL  || 'http://localhost:3000';

// ─── HTML email base layout ──────────────────────────────────────────────────
function layout(title, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${title}</title>
<style>
  body{margin:0;padding:0;background:#081405;font-family:Georgia,serif}
  .wrap{max-width:560px;margin:32px auto;background:#283C4D;border-radius:12px;
        border:3px solid #FFCB5F;overflow:hidden}
  .head{background:#081405;padding:28px 32px;text-align:center;
        border-bottom:3px solid #FFCB5F}
  .head-deco{color:#FFCB5F;font-family:monospace;font-size:13px;letter-spacing:5px}
  .head-title{color:#FFCB5F;font-size:26px;font-weight:900;letter-spacing:5px;
              text-transform:uppercase;margin:8px 0 4px}
  .head-sub{color:#3EA527;font-family:monospace;font-size:11px;letter-spacing:3px;
            text-transform:uppercase}
  .body{padding:30px 32px}
  .body p{color:rgba(255,255,255,0.8);font-size:15px;line-height:1.75;margin:0 0 16px}
  .body strong{color:#FFCB5F}
  .card{background:#081405;border-radius:8px;border:2px solid #046235;
        padding:18px 20px;margin:20px 0;text-align:center}
  .card-vs{color:#FFCB5F;font-size:22px;font-family:monospace;font-weight:900;
           letter-spacing:4px;margin:10px 0}
  .person-name{color:#fff;font-size:17px;font-weight:700}
  .person-email{color:rgba(255,255,255,0.4);font-size:12px;font-family:monospace;margin-top:3px}
  .btn{display:inline-block;background:#3EA527;color:#081405;text-decoration:none;
       padding:12px 28px;border-radius:6px;font-family:monospace;font-size:13px;
       letter-spacing:2px;text-transform:uppercase;font-weight:700;margin-top:8px}
  .foot{background:#0a1f0a;border-top:2px solid #046235;padding:16px 32px;
        text-align:center;font-family:monospace;font-size:10px;
        color:rgba(255,203,95,0.35);letter-spacing:2px;text-transform:uppercase}
  .foot a{color:rgba(255,203,95,0.5);text-decoration:none}
</style>
</head>
<body>
<div class="wrap">
  <div class="head">
    <div class="head-deco">+ - + - + - + - +</div>
    <div class="head-title">${APP_NAME}</div>
    <div class="head-sub">Monthly Coffee Pairings</div>
    <div class="head-deco" style="margin-top:8px">* * * * * * * * *</div>
  </div>
  <div class="body">${bodyHtml}</div>
  <div class="foot">
    &copy; ${new Date().getFullYear()} ${APP_NAME} &middot;
    <a href="${APP_URL}?unsub=1">Unsubscribe</a>
  </div>
</div>
</body>
</html>`;
}

// ─── Templates ──────────────────────────────────────────────────────────────
function welcomeTemplate(name) {
  const subject = `Welcome to ${APP_NAME}! ☕`;
  const html = layout(subject, `
    <p>Hi <strong>${name}</strong>,</p>
    <p>You're in! Welcome to <strong>${APP_NAME}</strong> — each month you'll be paired with a new colleague for a 30-minute coffee chat.</p>
    <p>When your pairing email arrives, simply reach out to your match and schedule a time that works for you both. It's that easy.</p>
    <p>Look forward to your first match soon. Until then — happy caffeinating! ☕</p>
    <a class="btn" href="${APP_URL}">Visit the App</a>
  `);
  const text = `Hi ${name},\n\nWelcome to ${APP_NAME}! Each month you'll be paired with a new coffee partner.\n\nVisit us at ${APP_URL}\n\nTo unsubscribe: ${APP_URL}?unsub=1`;
  return { subject, html, text };
}

function pairingTemplate(name, partnerName, partnerEmail) {
  const subject = `Your Coffee Match This Month! ☕`;
  const html = layout(subject, `
    <p>Hi <strong>${name}</strong>,</p>
    <p>The wheel has been spun — here's your coffee match for this month:</p>
    <div class="card">
      <div class="person-name">${name}</div>
      <div class="card-vs">× × ×</div>
      <div class="person-name">${partnerName}</div>
      <div class="person-email">${partnerEmail}</div>
    </div>
    <p>Reach out to <strong>${partnerName}</strong> and schedule a 30-minute coffee chat. It can be in person, a video call — whatever works for you both.</p>
    <p>Happy caffeinating! ☕</p>
  `);
  const text = `Hi ${name},\n\nYour coffee match this month is ${partnerName} (${partnerEmail}).\n\nReach out and schedule a 30-minute chat!\n\nTo unsubscribe: ${APP_URL}?unsub=1`;
  return { subject, html, text };
}

function unsubscribeTemplate(name) {
  const subject = `You've been unsubscribed from ${APP_NAME}`;
  const html = layout(subject, `
    <p>Hi <strong>${name}</strong>,</p>
    <p>You've been successfully removed from <strong>${APP_NAME}</strong>. You won't receive any more pairing emails.</p>
    <p>We hope to see you back one day! You can re-subscribe anytime by visiting the app.</p>
    <a class="btn" href="${APP_URL}">Re-subscribe</a>
  `);
  const text = `Hi ${name},\n\nYou've been unsubscribed from ${APP_NAME}.\n\nRe-subscribe any time at ${APP_URL}`;
  return { subject, html, text };
}

// ─── Send helper ────────────────────────────────────────────────────────────
async function sendEmail(to, toName, type, template) {
  const db = getDb();
  const logStmt = db.prepare(`
    INSERT INTO email_log (type, to_email, to_name, subject, body, status, error)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  if (!process.env.RESEND_API_KEY || process.env.RESEND_API_KEY === 're_placeholder') {
    // Dev mode — log only, don't actually send
    console.log(`[DEV] Email skipped (no real API key): ${type} → ${to}`);
    logStmt.run(type, to, toName, template.subject, template.text, 'dev-skipped', null);
    return { skipped: true };
  }

  try {
    const { error } = await resend.emails.send({
      from: `${FROM.name} <${FROM.email}>`,
      to:   [`${toName} <${to}>`],
      subject: template.subject,
      text:    template.text,
      html:    template.html,
    });

    if (error) throw new Error(JSON.stringify(error));

    logStmt.run(type, to, toName, template.subject, template.text, 'sent', null);
    console.log(`✉️  ${type} → ${to}`);
    return { ok: true };
  } catch (err) {
    const errMsg = err.message || String(err);
    logStmt.run(type, to, toName, template.subject, template.text, 'failed', errMsg);
    console.error(`❌ Email failed (${type} → ${to}):`, errMsg);
    throw err;
  }
}

// ─── Public API ─────────────────────────────────────────────────────────────
async function sendWelcome(email, name) {
  return sendEmail(email, name, 'welcome', welcomeTemplate(name));
}

async function sendPairing(email, name, partnerName, partnerEmail) {
  return sendEmail(email, name, 'pairing', pairingTemplate(name, partnerName, partnerEmail));
}

async function sendUnsubscribe(email, name) {
  return sendEmail(email, name, 'unsubscribe', unsubscribeTemplate(name));
}

module.exports = { sendWelcome, sendPairing, sendUnsubscribe };
