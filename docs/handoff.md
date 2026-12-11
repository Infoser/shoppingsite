# Handoff — BitMart

Everything a new session (or a new contributor) needs to continue this project without
the original conversation.

**Read in this order:** this file → `docs/spec.md` (what the product is) → `docs/deploy.md`
(how to ship it) → `tasks/todo.md` (what's left).

The code is complete and pushed. What remains is deployment, and one verification step
that has not happened yet.

---

## 1. What BitMart is

A college marketplace. Students post items with photos, interested students request them
through a **structured, categorized chat**, and the seller reserves the item for one buyer.

- **No online payments.** The deal happens offline; the owner manually marks the item sold.
- **Public browse**, sign-in required to post, request, or chat.
- **Google OAuth, any email address** — there is no college-domain restriction.
- **Structured chat only.** Every message is tagged *Pickup location / Price / Other query*.
  There is no free-text chat box. Both parties may post once the item is reserved.
- **The seller locks the item to one buyer.** The listing stays visible with a *Reserved*
  badge; other threads show "no longer available" but are never deleted.
- **No hard deletes anywhere.** Listings soft-delete to `hidden`; threads close.
- **Character limits** on every user-facing field, enforced in the UI, in Zod, *and* by
  Postgres `CHECK` constraints.

The full confirmed spec is in `docs/spec.md`. It was explicitly restated and approved by
the user before implementation — treat it as the contract, not a draft.

---

## 2. Current state

| | |
|---|---|
| Repo | `https://github.com/Infoser/shoppingsite.git` |
| Branch | `main` |
| Commits | 12, all pushed, working tree clean |
| Tests | 81 unit (Vitest) + 9 e2e/a11y (Playwright + axe-core), all passing |
| Checks | `lint`, `typecheck`, `build` all green; browser pass with zero console errors |
| Deployed | **Not yet** |

### What's built

Catalog (search / category / price sort) · listing detail with gallery · request flow ·
structured chat with Realtime and live character counter · buyer/seller inbox · seller
dashboard · admin moderation queue · Google sign-in and OAuth callback · photo upload.

### What is NOT done

1. **The migrations have never been executed.** See §4 — this is the single biggest risk.
2. **Nothing is deployed.** See `docs/deploy.md`.
3. **Google OAuth credentials don't exist yet.**
4. **No admin email is registered**, so `/admin/reports` is unreachable.

---

## 3. Architecture decisions worth knowing

These are the decisions that a future session could plausibly "clean up" and break.

### The database owns the rules, not the app

The listing/inquiry state machine is enforced by **triggers**, not just by server
actions. The app checks state before acting so it can give a good error message, but the
app is not the thing standing between a client and an illegal state. A crafted request to
PostgREST hits the same triggers.

`src/lib/domain.ts` holds the pure transition helpers. `supabase/migrations/20260101000100_bitmart_rls_policies.sql`
holds the SQL mirror of the same rules. **If you change one, change the other.** The
`canCompleteSale()` helper was added precisely because the two drifted once.

### UPDATE grants are column-scoped

A table-level `GRANT UPDATE` would let a client rewrite any column, including
`listings.status` — which would bypass the state machine entirely. So:

- `profiles` → only `full_name`, `avatar_url` are writable. **`role` and `email` are not
  writable at all.**
- `listings` → the content columns plus `status`/`locked_to` (the triggers validate those).
- `inquiries` → only `status`, `locked_at`, `closed_reason`.

Migration 2 re-asserts these because a table-level `grant update` there would silently
widen migration 1's column grants back to everything.

### The admin allowlist is a table, not an environment variable

`ADMIN_EMAILS` was removed. The list lives in `public.admin_emails`, which only the
service role can read or write. A client cannot read it, and cannot change its own role.

The role is written **only** by `set_admin_role(uuid)`, a `SECURITY DEFINER` function that
sets the role to exactly what the allowlist dictates. A user may only sync **their own**
role — the caller must be the target, or an admin, or the service role. (An earlier
version accepted any target id and could be used as an oracle to discover who is an
admin.)

`handle_new_user()` assigns the role at signup, so it is correct before the user's first
request. `sync_profile_email()` re-evaluates it when the address changes.

### Listings cannot be hard-deleted

`DELETE` is revoked on `listings`. `inquiries.listing_id` cascades from it and
`messages.inquiry_id` cascades from *that* — so one hard delete would wipe the seller's
permanent record of every request and message. Removing an item means `status = 'hidden'`.

### `close_inquiry()` is an RPC, not two writes

Closing a thread touches two rows: the inquiry and (when reserved) the listing. As two
separate statements there is a window where one succeeds and the other fails — and the
compensating rollback was *not itself a legal transition*, so the trigger rejected it and
the rollback was dead code. The RPC does both writes in one transaction.

An item may only be sold through the thread that holds the reservation
(`locked_to = buyer_id` **and** `inquiry.status = 'locked'`). Otherwise a seller could
close one buyer's open request as "sold" and sell an item reserved for somebody else.

### `getViewer()` is deliberately NOT a server action

`src/lib/actions/viewer.ts` has no `"use server"` directive. In a file marked
`"use server"`, **every export becomes a remotely callable HTTP endpoint** — and
`getViewer` returns a live Supabase client, which cannot be serialised. Keep the
directive off that file.

The same reasoning applies to `syncAdminRole()`: it takes **no argument** and derives the
user id from the session, because a server action's arguments are attacker-controlled.

### The catalog reads two views

- `listings_with_counts` — adds `inquiry_count` to listings.
- `public_profiles` — exposes only `id`, `full_name`, `avatar_url`, `created_at`.

Both are `security_definer`. That is a deliberate, narrow choice, not laziness — see §5.

---

## 4. The one thing that has not been verified

> **The three migrations have never been executed against a real Postgres.**

No Docker or local Postgres was available, and the user asked not to use Docker. So the
entire schema, RLS layer, triggers and functions were derived from PostgreSQL semantics
and reviewed adversarially **by reading**, not by running.

Two adversarial review rounds found and fixed real bugs this way:

- `inquiries(count)` embedded aggregate — needs `db-aggregates-enabled`, which defaults
  to **off** on Supabase. Every catalog query would have failed with `PGRST123`.
- `security_invoker` views — require the caller to hold SELECT on every base table, so
  the public catalog would have rendered empty for logged-out visitors.
- `array_length('{}', 1)` returns **NULL**, not 0 — so the storage path check was
  silently passing malformed paths.
- `set_admin_role` accepting any target id — an admin-discovery oracle.
- `close_inquiry` not checking `locked_to` — sold an item reserved for another buyer.
- The `enforce_listing_transition` trigger permitted `sold → hidden`, contradicting
  `nextStatusAfterHide()`.
- `request.jwt.claims` vs `request.jwt.claim.sub` — `auth.uid()` reads the *individual*
  setting, so the RLS test harness would have false-negatived on every check.

### What to do first

```bash
npx supabase login
npx supabase link --project-ref <your-ref>
npx supabase db push
```

Then run `supabase/tests/rls_policies.sql` in the SQL editor. It has 16 checks and prints
`PASS:` / `FAIL:` for each. **Every line must say PASS.** If any check fails, that is a
real RLS bug — fix the migration, don't adjust the test to match the behaviour.

Register an admin:

```sql
insert into public.admin_emails (email) values ('you@example.com');
```

---

## 5. Approaches that were tried and rejected

Do not re-litigate these without new information.

| Approach | Why it was rejected |
|---|---|
| Embedded PostgREST aggregate `inquiries(count)` | Needs `db-aggregates-enabled`, off by default on Supabase. Every catalog query would 400 with `PGRST123`. Replaced by the `listings_with_counts` view. |
| `security_invoker = true` on the views | Requires the caller to hold SELECT on every base table. For `listings_with_counts` that would mean granting `anon` SELECT on `inquiries` — exposing private threads. For `public_profiles` it would mean granting `anon` SELECT on `profiles` — exposing every email and admin status. `security_definer` + a narrow column list is the safe option; the views expose only a count and four non-sensitive fields. |
| `ADMIN_EMAILS` environment variable | Readable from the server but the allowlist was also reachable via the role-sync function, making it an oracle. Moved to a service-role-only table. |
| Two separate writes to close a thread | Non-atomic, and the compensating rollback was rejected by the state-machine trigger. Replaced by the `close_inquiry()` RPC. |
| Content-sniffing MIME validation in a storage trigger | `storage.objects.metadata` only ever carries the **client-declared** MIME type — re-reading it adds zero protection. The trigger now enforces the object **path shape**, which is the part that can actually be checked. Real image decoding belongs in an Edge Function. |
| `Date.now()` in module scope for demo data | Different value on server vs browser → hydration mismatch. Demo timestamps use a fixed `DEMO_REFERENCE` constant. `src/lib/format.ts` provides deterministic UTC date formatting for the same reason. |
| `toLocaleDateString()` in client components | Locale and timezone differ between server and browser → hydration mismatch. Use `formatDate` / `formatShortDate` / `formatTime` from `src/lib/format.ts`. |
| `listingImageUrl` in a `server-only` module | It is used by client components. It lives in `src/lib/storage-url.ts`, which is importable from both sides. |

---

## 6. Conventions

- **Server actions live in `src/lib/actions/`.** Every one starts with `getViewer()`,
  re-checks ownership, re-checks state, and returns a typed `ActionResult`.
- **Reads live in `src/lib/data/`.** Every read path checks `isSupabaseConfigured` and
  falls back to demo data. A missing env var degrades to demo mode rather than crashing —
  this is intentional, but it also means a misconfigured production deploy shows demo
  listings instead of failing loudly. Check the env vars if the catalog looks wrong.
- **`src/lib/domain.ts` is pure.** No I/O. This is what makes the rules unit-testable.
- **Limits live in `src/lib/constants.ts`** and are mirrored in Postgres `CHECK`
  constraints. Changing one means changing the other.
- **`src/lib/validations.ts` holds the Zod schemas.** The UI, the server actions and the
  DB all enforce the same limits.
- **Never `dangerouslySetInnerHTML`.** No raw SQL string concatenation.

---

## 7. Gotchas for a new session

- **`next.config.ts` sets a CSP with `script-src 'unsafe-inline'`.** Next.js injects
  inline bootstrap scripts, so `'unsafe-inline'` is required. `'unsafe-eval'` is included
  **only in development** (React Refresh) and is absent in production.
- **The Vercel CLI on the original machine had a stale token.** `vercel login` is needed
  before `vercel link` / `vercel deploy` will work.
- **Env vars are baked in at build time on Vercel.** Adding one requires a redeploy, not
  just a restart.
- **`NEXT_PUBLIC_*` variables are compiled into the browser bundle.** The Supabase URL
  and publishable key are designed to be public. The `service_role` key must never be
  used as a `NEXT_PUBLIC_*` variable, and must never go into Vercel at all.
- **`npm install` is needed in a fresh checkout** — `node_modules` is gitignored.
- **Node 22+** is required by `supabase-js`. `package.json` pins `"engines": { "node": ">=22" }`.

---

## 8. Open decisions

These are the user's calls, not mine:

1. **Deploy target** — the repo is `Infoser/shoppingsite`, suggesting a Vercel project of
   the same name. Confirm the team and project slug.
2. **Custom domain** — none configured yet. The site currently runs on a
   `*.vercel.app` URL.
3. **The admin allowlist** — needs the user's real email before `/admin/reports` works.
4. **Seed content** — the app has no seed file. A live project starts with an empty
   catalog, which looks broken even when it is working. Consider adding
   `supabase/seed.sql`.
5. **Item categories** — the current seven are `Books & Stationery`, `Electronics`,
   `Furniture`, `Cycles & Sports`, `Clothing`, `Hostel & Kitchen`, `Others`. These were
   picked without a stated requirement; the user may want them changed.
6. **Whether to add ratings or user verification** — explicitly out of scope in the spec.
   Do not add them unprompted.

---

## 9. Quick reference

```bash
npm install
npm run dev          # http://localhost:3000
npm run lint
npm run typecheck
npm run test         # 81 unit tests
npm run test:e2e     # 9 e2e + accessibility tests
npm run build

npx supabase link --project-ref <ref>
npx supabase db push

vercel link --repo --scope <team>
vercel deploy --prod -y --no-wait
```

### File map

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
│   ├── format.ts                # Deterministic date formatting
│   ├── search.ts                # PostgREST filter sanitisation
│   ├── storage-url.ts           # Shared (server + client) URL helper
│   ├── actions/                 # Server actions
│   ├── data/                    # Read layer (Supabase + demo fallback)
│   └── supabase/                # Browser / server / auth clients
└── middleware.ts                # Session refresh + route protection

supabase/
├── migrations/
│   ├── 20260101000000_bitmart_core_schema.sql      # Tables, enums, triggers
│   ├── 20260101000100_bitmart_rls_policies.sql      # RLS, grants, views, RPCs
│   └── 20260101000200_bitmart_storage_realtime.sql  # Bucket + realtime
└── tests/rls_policies.sql       # 16 RLS checks (run against a live project)
```

---

## 10. Provenance

Built with Claude Code / OpenCode over roughly one working session. Twelve commits, each
atomic and each explaining the *why* in the message body — read `git log` for the full
reasoning behind individual changes.

Two independent adversarial reviews were run against the code. Their findings are all
fixed; the ones that shaped the final design are written up in §4 and §5 so they are not
rediscovered the hard way.
