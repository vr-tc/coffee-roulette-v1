# ☕ Coffee Roulette

A production-ready monthly coffee pairing web app. Users sign up, get paired with a new colleague each month, and receive emails via **SendGrid**. Admins can view subscribers, manually trigger pairings, and review the full email log.

---

## Features

- **Sign up / unsubscribe** — with welcome & confirmation emails via SendGrid
- **Smart pairing algorithm** — avoids repeat pairs, handles odd numbers gracefully
- **Monthly cron job** — runs automatically (configurable schedule)
- **Admin panel** — password-protected; view subscribers, run pairings, browse history, inspect email log
- **SQLite database** — zero-config, file-based, with WAL mode for performance
- **Rate limiting** — protects the signup and unsubscribe endpoints
- **Dev mode** — runs fully without a real SendGrid key (emails are logged, not sent)

---

## Quick Start

### 1. Clone & install

```bash
git clone <your-repo>
cd coffee-roulette
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
```

Edit `.env` and fill in:

| Variable | Description |
|---|---|
| `RESEND_API_KEY` | Your Resend API key (starts with `re_`) |
| `FROM_EMAIL` | Verified sender email in SendGrid |
| `FROM_NAME` | Display name for emails |
| `ADMIN_PASSWORD` | Password for the admin panel |
| `APP_URL` | Public URL of your app (used in emails) |
| `PAIRING_CRON` | Cron expression for monthly pairings (default: `0 9 1 * *`) |

### 3. Start the server

```bash
# Production
npm start

# Development (auto-reload)
npm run dev
```

App is available at **http://localhost:3000**

---

## Resend Setup

1. Sign up at [resend.com](https://resend.com)
2. Create an API key at **API Keys → Create API Key**
3. Verify your domain (or use `onboarding@resend.dev` for testing)
4. Add the key and your verified from-address to `.env`

**Dev mode:** If `RESEND_API_KEY` is not set or still shows the placeholder value, the server runs in dev mode — emails are recorded in the database but not actually sent.

---

## Project Structure

```
coffee-roulette/
├── server.js           # Express app + cron scheduler
├── db/
│   └── setup.js        # SQLite schema + connection
├── lib/
│   ├── email.js        # SendGrid integration + HTML templates
│   └── pairing.js      # Pairing algorithm + session runner
├── routes/
│   ├── users.js        # POST /api/users/signup & /unsubscribe
│   └── admin.js        # Admin login, subscribers, history, email log
└── public/
    └── index.html      # Vintage slot machine frontend
```

---

## API Reference

### Public

| Method | Path | Body | Description |
|---|---|---|---|
| `POST` | `/api/users/signup` | `{ name, email }` | Subscribe |
| `POST` | `/api/users/unsubscribe` | `{ email }` | Unsubscribe |
| `GET` | `/api/health` | — | Health check |

### Admin (requires `X-Admin-Token` header)

| Method | Path | Description |
|---|---|---|
| `POST` | `/api/admin/login` | Get token |
| `GET` | `/api/admin/subscribers` | List all users + stats |
| `POST` | `/api/admin/pair` | Manually trigger a pairing round |
| `GET` | `/api/admin/history` | All past pairing sessions |
| `GET` | `/api/admin/emails` | Full email log (last 500) |

---

## Deployment

### Railway / Render / Fly.io

1. Push to GitHub
2. Create a new service pointing to the repo
3. Set environment variables in the dashboard
4. Deploy — the SQLite file persists on the attached disk

### With a persistent disk (recommended for production)

Set `DB_PATH` in your environment or update `db/setup.js` to point to a mounted volume path so the database survives redeploys.

### Docker (optional)

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

---

## Cron Schedule Reference

| Expression | Meaning |
|---|---|
| `0 9 1 * *` | 9:00 AM on the 1st of every month (default) |
| `0 9 15 * *` | 9:00 AM on the 15th of every month |
| `0 9 * * 1` | Every Monday at 9:00 AM |

All times are UTC.

---

## License

MIT
