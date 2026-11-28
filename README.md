# BitMart — Campus Marketplace

A college marketplace where students post items (with photos), interested students request them
through a **structured, categorized chat**, and the seller reserves the item for one buyer. The
deal happens offline — **BitMart never handles money**.

> **No online payments.** Buyers and sellers meet on campus, inspect the item, and pay directly.

---

## Features

| Area | What it does |
|---|---|
| **Catalog** | Public browse with text search, category filter, and price sort. No sign-in required. |
| **Listings** | Up to 4 photos, title, description, category, condition, price (fixed / free / negotiable), pickup area. |
| **Requests** | "I want this item" creates one thread per buyer per listing. Repeat clicks reuse it. |
| **Structured chat** | Every message is tagged **Pickup location / Price / Other query**. 300-character cap per message. Quick-reply chips keep it short. |
| **Reservation** | The seller locks the item to one buyer. The listing shows **Reserved**; other buyers can't request it. |
| **Deal lifecycle** | Seller can release the lock, mark the deal done (item becomes **Sold**), or close the thread when the deal falls through. |
| **Thread history** | Threads are closed, never deleted — the seller keeps a permanent record of every inquiry. |
| **Live updates** | Supabase Realtime pushes new messages instantly. |
| **Moderation** | Any participant can report a conversation; admins get a review queue. |
| **Accessibility** | WCAG 2.1 AA: keyboard navigation, visible focus rings, screen-reader labels, live regions, AA contrast, reduced-motion support. |

---

## Tech stack

- **Next.js 15** (App Router, React 19, Server Components) — deployed on Vercel
- **Supabase** — Postgres + Row Level Security, Google OAuth, Storage, Realtime
- **Tailwind CSS v4** + Radix/shadcn-style primitives
- **TypeScript** (strict) · **Vitest** · **Playwright** + axe-core

---

## Quick start

```bash
npm install
cp .env.example .env.local     # then fill in your Supabase keys
npm run dev                    # http://localhost:3000
```

Without Supabase keys the app runs in **demo mode** with sample listings, so you can review the
UI immediately. Mutations are disabled until the backend is connected.

### Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build (run before deploying) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Unit + component tests (Vitest) |
| `npm run test:e2e` | End-to-end + accessibility tests (Playwright) |

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Publishable/anon key — safe for the browser. **Never** put the `service_role` key here. |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public site origin, used to build the OAuth redirect URL |
| `ADMIN_EMAILS` | No | Comma-separated emails promoted to the `admin` role on first sign-in |

---

## Setup

### 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. Copy the **Project URL** and **Publishable key** from *Project Settings → API* into `.env.local`.
3. Apply the migrations. With the [Supabase CLI](https://supabase.com/docs/guides/cli):

   ```bash
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

   Or paste the files in `supabase/migrations/` into the SQL editor, in filename order:
   - `20260101000000_bitmart_core_schema.sql` — tables, enums, constraints, indexes, triggers
   - `20260101000100_bitmart_rls_policies.sql` — Row Level Security + grants
   - `20260101000200_bitmart_storage_realtime.sql` — photo bucket + Realtime publication

   > The migrations explicitly `GRANT` table access because new Supabase tables are not exposed to
   > the Data API by default.

### 2. Google authentication

1. In the [Google Cloud Console](https://console.cloud.google.com/), create a project and enable
   the **Google People API** / configure the OAuth consent screen.
2. Create an **OAuth 2.0 Client ID** (type: *Web application*).
3. Add these **Authorized redirect URIs**:
   - `https://<project-ref>.supabase.co/auth/v1/callback`
   - `http://localhost:3000/auth/callback` (local development)
4. In Supabase → *Authentication → Providers → Google*, paste the client ID and client secret and
   enable the provider.

   Any email address is accepted — no college-domain restriction.

### 3. Storage

The `listing-images` bucket is created by the third migration with a 5 MB size limit and
JPEG/PNG/WebP/AVIF MIME types. Object paths are prefixed with the uploader's uid
(`{user_id}/{listing_id}/{uuid}.{ext}`) so write/delete policies can be scoped to the owner.

### 4. Admin role

Set `ADMIN_EMAILS` to your email (comma-separated for several). On first sign-in the server
promotes that profile to `admin`. Admins get a moderation queue at `/admin/reports`. Clients can
never set their own role — the RLS policy pins `role` to its existing value on update.

---

## Deploying to Vercel

### Via the Vercel dashboard (recommended)

1. Push the code to GitHub (this repo).
2. In Vercel, **Add New → Project** and import the repository.
3. Vercel auto-detects Next.js. Keep the defaults.
4. Add the environment variables under **Settings → Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_SITE_URL` (your production domain, e.g. `https://bitmart.vercel.app`)
   - `ADMIN_EMAILS`
5. Deploy.

### Via the Vercel CLI

```bash
npm i -g vercel
vercel                # preview deployment
vercel --prod         # production deployment
```

### Node runtime

`supabase-js` requires **Node 22 or newer**. Vercel's default Node version is fine, but if you
pin it, use 22+:

```jsonc
// package.json
{ "engines": { "node": ">=22" } }
```

### After deploying

Add your production URL to Supabase → *Authentication → URL Configuration*:
- **Site URL**: `https://your-domain.com`
- **Redirect URLs**: add `https://your-domain.com/auth/callback`

Then redeploy so the middleware picks up the new environment variables.

---

## Architecture

```
src/
├── app/
│   ├── page.tsx                 # Catalog (public)
│   ├── items/[id]/page.tsx      # Listing detail + owner inquiry panel
│   ├── items/new/page.tsx       # Post an item
│   ├── threads/[id]/page.tsx    # Structured chat
│   ├── inbox/page.tsx           # Buyer requests + seller requests
│   ├── my-items/page.tsx        # Seller dashboard
│   ├── admin/reports/page.tsx   # Moderation queue
│   ├── login/page.tsx           # Google sign-in
│   └── auth/callback/route.ts   # OAuth code exchange
├── components/
│   ├── ui/                      # Base primitives
│   ├── listing-card.tsx
│   ├── item-gallery.tsx
│   ├── inquiry-list.tsx
│   ├── thread-view.tsx
│   ├── message-composer.tsx
│   └── listing-form.tsx
├── lib/
│   ├── domain.ts                # Pure state-transition rules
│   ├── validations.ts           # Zod schemas + character limits
│   ├── constants.ts             # Limits, categories, labels
│   ├── actions/                 # Server actions
│   ├── data/                    # Read layer (Supabase + demo fallback)
│   └── supabase/                # Browser / server / auth clients
└── middleware.ts                # Session refresh + route protection
supabase/
├── migrations/                  # Schema, RLS, storage, realtime
└── tests/                       # RLS policy verification
```

### Data model

```
listings ──┬── listing_images (≤4)
           └── inquiries ──── messages (categorized, ≤300 chars)
                    └──────── reports
```

The one-locking rule is enforced at the **database** level by a partial unique index:

```sql
create unique index inquiries_one_locked_per_listing_idx
  on public.inquiries (listing_id)
  where status = 'locked';
```

### Lifecycle

```
listing:  active ──lock──> locked ──mark sold (owner)──> sold
             ^                 │
             └──unlock────────┘
listing:  active ──owner removes──> hidden (soft delete)

inquiry:  open ──lock──> locked ──mark sold──> closed (sold)
                          │
                          ├──unlock────────> open
                          ├──deal failed───> closed (deal_failed)
                          └──owner closes──> closed (declined)
```

Rules:
- Only the **seller** can lock, unlock, close, or mark sold.
- Before a lock, only the **buyer** can post; after a lock, both can.
- Threads and messages are never hard-deleted.
- Character limits are enforced in the UI, in Zod, **and** by Postgres `CHECK` constraints.

---

## Security

- Row Level Security enabled on every table; every policy names its target role and includes an
  ownership predicate.
- Authorization uses `getClaims()` (JWT signature verification), never `getSession()`.
- The `service_role` key is never used in client code.
- Admin role is server-owned and seeded from `ADMIN_EMAILS`; the client cannot self-assign it.
- Storage write/delete policies require the path prefix to match `auth.uid()`.
- All server actions re-check authentication, ownership, and state on every mutation.
- No payment data is collected, stored, or processed.

---

## Testing

```bash
npm run test        # 55 unit + component tests
npm run test:e2e    # Playwright + axe-core accessibility scan
```

Coverage focuses on the parts where bugs hurt most: the state-transition rules, character
limits, message permissions, and the catalog/auth redirects.

---

## Out of scope

Online payments, escrow, ratings/reviews, shipping logistics, seller verification badges, native
mobile apps, push notifications, and direct messaging outside a listing thread.
