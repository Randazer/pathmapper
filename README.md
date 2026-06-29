# PathMapper

Plan walking, running, and cycling routes by distance, time, or
destination — with pace/calorie guidance and water-reminder push
notifications.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router) + React + TypeScript + Tailwind |
| Map tiles & routing | OpenStreetMap + OpenRouteService (free, open-source) |
| Database | PostgreSQL |
| Pace/calorie logic | Python (FastAPI) — formula-based now, ML-ready later |
| Notifications | Web Push API (PWA), no separate app needed |
| Hosting | Vercel (frontend), any Python host (backend service) |

## Project layout

```
src/
  app/
    page.tsx              Landing page
    plan/page.tsx          Route planner UI
    api/
      routes/              Calls OpenRouteService
      pace/                 Proxies to the Python service
      push/subscribe/       Saves a push subscription
      push/notify/          Sends a push notification
  components/               RouteMap, RoutePlannerForm, WaterReminderToggle
  lib/                       db.ts, ors.ts, usePushSubscription.ts
  types/                     Shared TypeScript types
python-service/              FastAPI app: pace + calorie estimation
sql/schema.sql                Database tables
public/sw.js                   Service worker (handles push events)
```

## Local setup

### 1. Frontend (Next.js)

```bash
npm install
cp .env.example .env.local   # then fill in real values, see below
npm run dev
```

Visit `http://localhost:3000`.

### 2. Required services & keys

- **OpenRouteService** (routing): free key at https://openrouteservice.org/dev/#/signup
  → put it in `ORS_API_KEY`
- **PostgreSQL**: any provider works (Vercel Postgres, Supabase, Neon all
  have free tiers). Run `sql/schema.sql` against it once, then put the
  connection string in `DATABASE_URL`.
- **VAPID keys** (for push notifications):
  ```bash
  npx web-push generate-vapid-keys
  ```
  Put the public key in both `VAPID_PUBLIC_KEY` and
  `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (it needs to be readable by the browser),
  and the private key in `VAPID_PRIVATE_KEY` only.

### 3. Python pace service

```bash
cd python-service
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

Set `PYTHON_SERVICE_URL=http://localhost:8000` in `.env.local` while
developing locally.

## Deploying

1. **Push this folder to a GitHub repo** (delete `node_modules` first if
   it's still present — npm will regenerate it).
2. **Frontend → Vercel**: import the repo at vercel.com/new. Add all the
   env vars from `.env.example` in the Vercel project settings (use your
   real values, not the placeholders). Vercel auto-detects Next.js — no
   extra config needed.
3. **Python service → Railway, Render, or Fly.io** (Vercel's standard
   hosting doesn't run long-lived Python servers the way FastAPI expects).
   All three have a free/cheap tier and deploy directly from the same
   GitHub repo's `python-service/` folder. Once deployed, update
   `PYTHON_SERVICE_URL` in Vercel's env vars to point at it.
4. **Database**: if you used Vercel Postgres/Supabase/Neon, it's already
   live — just make sure `DATABASE_URL` in Vercel's env vars matches.

## How the pieces fit together

- A user fills out the form on `/plan` → hits `/api/routes` → which calls
  OpenRouteService and returns a route → drawn on the Leaflet map.
- `/api/pace` proxies to the Python service, which estimates pace and
  calories three ways, in priority order: a model trained on your own
  pedometer history (walking only, when step data is supplied), a
  general trained XGBoost model (when heart rate + biometrics are
  supplied), and a MET-table formula (always available, the default).
  See `python-service/ml/README.md` for how each model was trained and
  how to retrain them on new data.
- Clicking "Enable water reminders" registers a service worker and asks
  the browser for notification permission — once granted, the backend can
  push a reminder to that device via `/api/push/notify` (wire this up to a
  scheduled job, e.g. Vercel Cron, to fire automatically during an active
  walk/run/ride).

## What's next (ideas to add later)

- **Auth** (NextAuth.js or Clerk) so routes/activities are saved per user
  instead of anonymously.
- **Activity logging UI**: a "start activity" screen that tracks live
  GPS, then saves to the `activities` table on completion.
- **Personalized pace ML** — done as a baseline, two ways: a general
  model trained on the public Kaggle "Calories Burnt Prediction"
  dataset, and a walking-specific model trained on personal pedometer
  history. See `python-service/ml/`. The natural next step is
  retraining/fine-tuning on each user's own logged activity history
  (across all activity types, not just walking) once they have enough
  of it.
- **Scheduled water reminders**: a Vercel Cron job that calls
  `/api/push/notify` every N minutes while an activity is marked "active."
- **Elevation-aware route preferences**: let users ask for "flattest route"
  vs "most scenic" — OpenRouteService supports avoiding steep grades.
- **True SMS reminders** via Twilio, if push notifications turn out to be
  too unreliable on a particular user's phone (costs money per message).
