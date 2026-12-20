# PathMapper

Plan walking, running and cycling routes by **distance**, **time** or **destination**, or draw your own, with pace and calorie estimates. Built with Next.js; an optional FastAPI service adds model-based estimates.

- **Loops that match your goal**: ask for 5 km or 30 minutes and get a real loop on streets and trails that starts and ends where you are, typically within a few percent of the target.
- **Addresses, not coordinates**: start and destination show as street addresses, and you can type an address or place name to search.
- **Works without an account**: guest data stays in your browser. Google sign-in and cloud sync are optional.
- GPS recording, saved routes, activity history, and optional water-reminder push notifications.

---

## Quick start

You need **Node.js 24** (with npm) and **Git**. On Windows, run these in PowerShell or the VS Code terminal.

```powershell
git clone <your-repo-url> PathMapper
cd PathMapper
npm ci
Copy-Item .env.example .env.local     # macOS/Linux: cp .env.example .env.local
```

Open `.env.local` and add your OpenRouteService key (see below), then start the app:

```powershell
npm run dev
```

Open **http://localhost:3000**. If you change `.env.local` later, stop the server (Ctrl+C) and run `npm run dev` again.

> Without an ORS key the app still runs, but only **Draw** mode works. Distance, Time, Destination and address search need the key.

### Get a free OpenRouteService key

1. Sign up at <https://openrouteservice.org/dev/#/signup> and open the dashboard.
2. Create a token (the free "Standard" plan is enough).
3. Paste it into `.env.local` with no quotes or spaces:

   ```
   ORS_API_KEY=your_key_here
   ```

The same key covers routing and address search.

---

## Using the planner

Go to **Plan** (or click **Start Planning** on the home page).

1. **Pick an activity**: Walk, Run or Cycle. Walking and running use footpaths; cycling uses bike-friendly roads.
2. **Pick how to plan**:

   | Mode | What you enter | What you get |
   |---|---|---|
   | **Distance** | Target km (0.5–100) | A loop from your start of about that length |
   | **Time** | Target minutes (6–330) | A loop that takes about that long at a walking (5 km/h), running (9 km/h) or cycling pace |
   | **Destination** | Start + destination | The route between the two |
   | **Draw** | Tap points on the map | Straight lines between your points (no key needed) |

3. **Set your start**:
   - type an address or place name and choose a suggestion (or press Enter for the top match), or
   - tap the map, or
   - press **Locate me** to use your device's position.

   For **Destination**, click into the field you want to change; map taps then move that point.
4. Press **Plan route**. You'll see distance, estimated time and elevation gain.
5. **Want a different loop?** Press **New route**, then **Plan route** again. Each plan with the same inputs gives a new loop.
6. **Save route** keeps it under **Saved**. **Start GPS** records an activity, and **Log a completed activity** adds one manually.

Tips:
- Very short loops (under about 1 km) are hard to generate. You'll get the closest real loop available.
- If you see "No street or path found near that start", move the start onto a road or trail.
- The map starts in Edmonton; use Locate me or search to move it.

### Your data

- **Guest mode** stores routes and history in this browser's localStorage. Clearing site data erases them, and guest data is never uploaded automatically.
- **GPS** needs `localhost` or HTTPS. Keep the page visible and the screen awake, then pause and save before leaving. Only totals are kept in history; tracks are temporary.
- **Privacy**: start and destination points, and address text you type, are sent to OpenRouteService to plan routes and look up addresses. Map tiles come from OpenStreetMap. Saved plans include precise coordinates.
- Time, elevation and calories are estimates.

---

## Configuration (`.env.local`)

Copy `.env.example` to `.env.local` and fill in only what you use. Never commit `.env.local` (it is git-ignored).

| Variable | Needed for | How to get it |
|---|---|---|
| `ORS_API_KEY` | Distance/Time/Destination routing, address search | Free at openrouteservice.org (see above) |
| `ORS_BASE_URL`, `ORS_GEOCODE_URL` | *Optional* overrides | Leave unset. Defaults are `https://api.heigit.org/openrouteservice/v2` and `https://api.heigit.org/pelias/v1` |
| `DATABASE_URL` | Accounts / cloud sync | Postgres connection string (Neon, Supabase, …) |
| `NEXTAUTH_URL`, `NEXTAUTH_SECRET` | Accounts | App origin (e.g. `http://localhost:3000`) and a random secret |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in | Google Cloud Console → OAuth client (Web) |
| `PYTHON_SERVICE_URL` | Model-based pace/calorie estimates | URL of your deployed `python-service` (leave blank for basic estimates) |
| `VAPID_PUBLIC_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_CONTACT`, `CRON_SECRET` | Water-reminder push notifications | See *Push reminders* below |

Generate a random secret (for `NEXTAUTH_SECRET` or `CRON_SECRET`):

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
```

### Accounts (optional)

1. Run `sql/schema.sql` in your Postgres SQL editor, including the final migration if you already have tables. For a hosted database, use a pooled `DATABASE_URL` with `sslmode=verify-full`.
2. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_SECRET` and `NEXTAUTH_URL` (the exact app origin).
3. In Google OAuth, add `<your origin>/api/auth/callback/google` as an authorized redirect URI (locally: `http://localhost:3000/api/auth/callback/google`).
4. Sign in from **Profile**.

Each Google account has one journal document (limits: 100 routes, 1,000 logs, 3 MB). If you edit from two places at once, the app asks you to reload on a conflict. Test with two separate accounts before rollout.

### Model-based estimates (optional)

Leave `PYTHON_SERVICE_URL` blank for formula-based estimates. To use the included models, deploy `python-service/` separately, for example on Render:

- Python version: see `python-service/.python-version`
- Build: `pip install -r requirements.txt`
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`

Check `/health`, then set `PYTHON_SERVICE_URL` to its HTTPS origin with no trailing slash. Only the Next.js server calls this service; optional biometric inputs are forwarded to it. The walking model was trained on one person's data, so treat its output as experimental.

### Push reminders (optional)

1. Apply the schema (see Accounts).
2. Run `npx web-push generate-vapid-keys`. Put the public key in both `VAPID_PUBLIC_KEY` and `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, and the private key in `VAPID_PRIVATE_KEY`.
3. Set `VAPID_CONTACT` to `mailto:` plus your email, and set `CRON_SECRET`.
4. Have a scheduler call `GET /api/push/notify` every five minutes with the header `Authorization: Bearer <CRON_SECRET>`. On Vercel plans that support this frequency, rename `vercel.cron.example.json` to `vercel.json`.
5. Enable reminders from **Profile**.

Reminders are per device and independent of sign-in and GPS; turn them off before leaving a shared device. Each run handles up to 100 due subscriptions, and delayed runs skip missed intervals.

---

## How routing works

- Routes come from **OpenRouteService** at `api.heigit.org`. The old `api.openrouteservice.org` address was retired on 2026-11-24, and existing keys work on the new host.
- On their own, ORS loops are approximate: asking for 2 km can return anywhere from about 1.9 to 4.6 km. PathMapper therefore asks for several candidate loops, adjusts the requested length based on what comes back, and keeps the one closest to your target distance or time. This takes up to 7 ORS requests per plan, and usually less than a second.
- Address lookups run through the app's own `/api/geocode` endpoint, so your ORS key never reaches the browser. Results are cached on the server.
- To protect your free ORS quota (about 40 route requests a minute), each visitor is limited to 10 plans and 60 address lookups per minute. The limiter is in-memory per server instance, so on serverless hosts also enable your platform's rate limiting for public API routes.

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Automatic routing needs ORS_API_KEY" | Add `ORS_API_KEY` to `.env.local` and restart `npm run dev`. |
| "The routing service rejected your ORS_API_KEY" | Check the key for typos, quotes or spaces, then restart. |
| "Routing limit reached" / "You're planning very quickly" | Wait a minute; the free ORS tier limits requests per minute. |
| "No street or path found near that start" | Move the start (or destination) onto a road or trail. |
| Hydration warning mentioning `data-gr-ext-installed` | Caused by the Grammarly extension; it's suppressed on `<body>` and harmless. |
| `npm install-scripts approve <pkg>` fails in PowerShell | `<pkg>` is a placeholder: use `npm install-scripts approve sharp unrs-resolver`. |
| Map is blank | Map tiles need internet access. |

---

## Development

```powershell
npm run dev        # dev server on http://localhost:3000
npm run lint       # ESLint
npm run build      # production build
npx playwright install chromium
npm test           # Playwright tests (starts a production server on 127.0.0.1:3211)
```

Run the tests with optional integrations unset; the suite blocks map tile downloads. Check live maps, ORS routing, OAuth, database persistence, push delivery, GPS accuracy and the model service separately with real credentials.

Project layout:

```
src/app/page.tsx            Landing page (hero with animated route)
src/app/plan/page.tsx       Planner UI
src/app/api/routes          Route planning (ORS, loop calibration)
src/app/api/geocode         Address lookup and search (server-side proxy)
src/app/api/pace            Pace and calorie estimates
src/lib/ors.ts              OpenRouteService client
src/lib/rate-limit.ts       Per-client request limiter
src/components/PlaceField   Address field with suggestions
python-service/             Optional FastAPI estimator + trained models
sql/schema.sql              Postgres schema for accounts and push
```

### Deploying to Vercel

Use the directory containing `package.json` as the project root, set the same environment variables as in `.env.local`, and try a preview deployment first. Keep Python virtual environments out of Git (`python-service/venv/` is ignored). Before opening public registration, add hosting rate limits to public API routes and restrict access to the model service. No credentials or deployed infrastructure are included.
