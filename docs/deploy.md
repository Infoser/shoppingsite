# Deploying BitMart to Vercel

This is the runbook for a **manual-secret** deploy: you paste the secrets into Vercel
yourself, and the Vercel CLI (running on this machine) does the linking and the deploy.

The secrets never touch the command line, your shell history, or the git repository.

---

## Before you start

You need three sets of values.

### A. Supabase — Project Settings → API

| Variable | Where to find it | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL | e.g. `https://abcdefghijkl.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings → API → Publishable key | the `sb_publishable_...` key |

> **Never** use the `service_role` / secret key. It bypasses all Row Level Security.
> It does not belong in Vercel, in `.env.local`, or anywhere in this repository.

### B. Google — Cloud Console → APIs & Services → Credentials

| Value | Where to find it | Where it goes |
|---|---|---|
| OAuth Client ID | Google Cloud → Credentials → your OAuth 2.0 Client ID | Supabase → Authentication → Providers → Google |
| OAuth Client secret | Same screen, "Client secret" | Supabase → Authentication → Providers → Google |

These go into **Supabase**, not Vercel. Vercel never sees them.

### C. The production URL

`NEXT_PUBLIC_SITE_URL` — the origin the browser will use. Chicken-and-egg on the first
deploy, so the sequence is:

1. Deploy once → Vercel assigns a URL such as `https://bitmart-abc123.vercel.app`
2. Set `NEXT_PUBLIC_SITE_URL` to that value
3. Redeploy

---

## Step 1 — Apply the database migrations (do this first)

The app talks to six tables, two views, and several triggers. Without them the catalog is
empty and every write fails.

**Option 1 — CLI (recommended)**

```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

**Option 2 — SQL editor**

Open Supabase → SQL Editor and paste each file, **in filename order**:

1. `supabase/migrations/20260101000000_bitmart_core_schema.sql`
2. `supabase/migrations/20260101000100_bitmart_rls_policies.sql`
3. `supabase/migrations/20260101000200_bitmart_storage_realtime.sql`

Then verify the policies by pasting `supabase/tests/rls_policies.sql` into the SQL editor
and running it. It prints `PASS:` / `FAIL:` for each of the 16 checks. Every line must
say `PASS`.

**Add your admin email** (needed for `/admin/reports`):

```sql
insert into public.admin_emails (email) values ('you@example.com');
```

---

## Step 2 — Configure Google sign-in

**In Google Cloud Console:**

OAuth consent screen → configure it, then Credentials → your OAuth 2.0 Client ID →
Authorized redirect URIs:

```
https://<your-project-ref>.supabase.co/auth/v1/callback
http://localhost:3000/auth/callback
```

**In Supabase:**

Authentication → Providers → Google → enable → paste the Client ID and Client secret.

**In Supabase → Authentication → URL Configuration:**

- **Site URL**: `https://bitmart-abc123.vercel.app` (your production origin)
- **Redirect URLs**: add `https://bitmart-abc123.vercel.app/auth/callback`

Any email address is accepted — there is no college-domain restriction.

---

## Step 3 — Create the Vercel project

Go to [vercel.com/new](https://vercel.com/new) and import the repository:

```
https://github.com/Infoser/shoppingsite
```

Vercel detects Next.js automatically — keep every default. Do **not** add the env vars
yet; we need the production URL first.

---

## Step 4 — First deploy (no secrets yet)

The Vercel CLI on this machine handles linking and the deploy. It needs to be
authenticated first — see the "Authenticating the CLI" section at the bottom.

```bash
vercel link --repo --scope <your-team-slug>
vercel deploy --prod -y --no-wait
```

Note the URL Vercel assigns.

---

## Step 5 — Add the environment variables

In the Vercel dashboard → your project → **Settings → Environment Variables**, add:

| Name | Value | Environments |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` | Production, Preview, Development |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` | Production, Preview, Development |
| `NEXT_PUBLIC_SITE_URL` | `https://bitmart-abc123.vercel.app` | Production, Preview, Development |

Mark all three as **Sensitive** so Vercel masks their values in the dashboard.

> `NEXT_PUBLIC_*` variables are compiled into the browser bundle — they are visible to
> anyone who loads the page. That is expected and safe for the Supabase URL and the
> publishable key, which are designed to be public. This is exactly why the
> `service_role` key must never be used here.

---

## Step 6 — Redeploy with the variables

Env vars are baked in at build time, so the previous deployment must be replaced:

```bash
vercel deploy --prod -y --no-wait
```

Or just push an empty commit — git integration handles the rebuild:

```bash
git commit --allow-empty -m "chore: trigger redeploy with environment variables"
git push
```

---

## Step 7 — Verify

1. Open the production URL. The catalog should list real items (or be empty if you have
   not posted any yet — but it must **not** show the demo listings).
2. Click **Sign in with Google** → the Google consent screen appears → after signing in
   you land back on the site with your name in the header.
3. Post an item with a photo. Confirm the image appears.
4. Sign in as a second account on a different browser, request the item, and check the
   seller sees the request in **My items** and **Requests**.
5. Lock the item to that buyer. Confirm the listing shows a **Reserved** badge and the
   other account can no longer request it.
6. Exchange a few categorized messages in the thread.
7. Mark it sold. Confirm the listing shows **Sold** and the thread is read-only.
8. Report the thread from a participant account, then check `/admin/reports` with your
   admin account.

---

## Authenticating the CLI

The CLI is already installed (v59.1.3), but the stored token is stale. Two ways to fix
it:

### Option 1 — interactive login (recommended)

```bash
vercel login
```

It prints a URL. Open it in your browser, approve the request, and paste the
verification code back into the terminal.

### Option 2 — access token

Create one at [vercel.com/account/tokens](https://vercel.com/account/tokens), then:

```bash
vercel login --token <your-token>
```

The token only ever lives in this machine's Vercel config directory
(`%APPDATA%\com.vercel.cli` on Windows). It is not committed to the repository.

---

## Troubleshooting

**Catalog shows the demo listings**
`NEXT_PUBLIC_SUPABASE_URL` or the publishable key is missing or wrong. The app falls
back to demo data when Supabase is not configured, which is deliberate — it means a
missing variable degrades gracefully instead of crashing.

**Catalog is empty but you have posted items**
The migrations have not been applied, or the queries are failing. Check the Vercel
function logs (Dashboard → Logs) for `[getListings] Supabase query failed`.

**"Sign in with Google" goes to an error page**
The Google client ID/secret is missing in Supabase, or the redirect URI is not in the
Google Cloud console.

**Sign-in loops or bounces back to /login**
`NEXT_PUBLIC_SITE_URL` does not match the actual origin, or the production URL is not
listed in Supabase → Authentication → URL Configuration → Redirect URLs.

**`error: PGRST123 Use of aggregate functions is not allowed`**
You are on an older deployment that used the embedded `inquiries(count)` aggregate.
Re-push `main` — the current code uses the `listings_with_counts` view instead.

**Build fails with a Node version error**
`supabase-js` requires Node 22+. `package.json` pins `"engines": { "node": ">=22" }`,
which Vercel honours automatically.
