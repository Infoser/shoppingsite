# Spec: BitMart — College Marketplace

## Objective

BitMart is a campus marketplace where students post items (with photos), anyone can browse the catalog, and logged-in students request items through a **structured, categorized inquiry thread**. The seller decides whom to "lock" the item with; only that buyer and the seller can then converse, and every message must belong to a fixed category so the conversation stays precise. There is **no online payment** — the deal happens offline, and the seller manually marks the item sold.

**Primary users:** Students of one college. Browsing is public and unauthenticated. Posting, requesting, and chatting require Google sign-in.

**User stories**

1. As a visitor, I can browse active listings, search, and filter by category/price, without signing in.
2. As a signed-in student, I can post an item with up to 4 photos, a title, description, category, condition, price (or "free"/"negotiable"), and a pickup area.
3. As a signed-in student, I can click **"I want this item"**, which creates an inquiry thread and notifies the owner.
4. As the owner, I can see all inquiries on my item, read each categorized thread, and **Lock** the item to one buyer (or **Close** an inquiry without deleting it).
5. As the locked buyer and the owner, we can exchange categorized messages (Pickup location / Price / Other query), each with a character cap.
6. As the owner, I can **Unlock** (buyer flaked), **Mark as sold** (deal completed offline), or **Deal didn't happen** (close thread, keep item listed).
7. As a buyer, I can report a thread that is abusive or stale.
8. As an admin, I can view reported threads and dismiss or act on them.
9. As a user, I am never asked to pay on-site and never lose a chat because the owner deleted it (threads are closed, never hard-deleted).

## Tech Stack

| Concern | Choice | Version |
|---|---|---|
| Framework | Next.js (App Router, RSC) | ^15 |
| Language | TypeScript (strict) | ^5 |
| Styling | Tailwind CSS v4 + CSS variables | ^4 |
| Components | shadcn/ui primitives (Radix + CVA) + `lucide-react` icons | latest |
| Database | Supabase Postgres + Row Level Security | hosted |
| Auth | Supabase Auth, Google OAuth, PKCE, `@supabase/ssr` cookie sessions | latest |
| Storage | Supabase Storage bucket `listing-images` (public read, owner-scoped write/delete) | hosted |
| Realtime | Supabase Realtime on `messages` table | hosted |
| Deployment | Vercel (Next.js runtime, Node 20+) | — |
| Tests | Vitest (unit), Playwright (e2e), axe-core (a11y) | latest |
| Lint/format | ESLint (next config) + Prettier | latest |

## Commands

```bash
npm run dev          # local dev server on :3000
npm run build        # production build (must pass before deploy)
npm run start        # run production build
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run test         # vitest run
npm run test:watch   # vitest watch
npm run test:e2e     # playwright test
```

## Project Structure

```
E:\BitMart\
├── docs/
│   ├── spec.md              # this file
│   └── plan.md              # implementation plan
├── tasks/todo.md            # task checklist
├── e2e/                     # Playwright specs
├── public/                  # static assets (favicon, og image)
├── src/
│   ├── app/
│   │   ├── layout.tsx       # root layout, fonts, providers
│   │   ├── page.tsx         # home / catalog
│   │   ├── globals.css      # Tailwind v4 theme tokens
│   │   ├── items/
│   │   │   ├── new/page.tsx
│   │   │   └── [id]/page.tsx        # listing detail + inquiries panel
│   │   ├── inbox/page.tsx           # my inquiries (buyer + seller views)
│   │   ├── threads/[id]/page.tsx    # structured chat thread
│   │   ├── my-items/page.tsx        # seller's listings
│   │   ├── admin/reports/page.tsx   # admin moderation
│   │   ├── login/page.tsx
│   │   └── auth/callback/route.ts
│   ├── components/
│   │   ├── ui/              # shadcn primitives
│   │   ├── listing-card.tsx
│   │   ├── item-gallery.tsx
│   │   ├── inquiry-list.tsx
│   │   ├── thread-view.tsx
│   │   ├── message-composer.tsx
│   │   └── site-header.tsx
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts    # browser client
│   │   │   ├── server.ts    # server client (cookies)
│   │   │   └── middleware.ts
│   │   ├── actions/         # server actions (listings, threads, messages, reports)
│   │   ├── validations.ts   # zod schemas + character limits
│   │   ├── constants.ts     # categories, limits, labels
│   │   └── types.ts
│   └── tests/
├── supabase/
│   ├── migrations/          # hand-authored SQL migrations
│   └── seed.sql
└── .env.example
```

## Domain Model

| Entity | Meaning | Key fields |
|---|---|---|
| **Listing** | An item offered for sale by one student | `id`, `seller_id`, `title`, `description`, `category`, `condition`, `price_cents`, `price_mode` (`fixed`\|`free`\|`negotiable`), `pickup_area`, `status` (`active`\|`locked`\|`sold`\|`hidden`), `locked_to` (buyer id), `created_at`, `updated_at` |
| **ListingImage** | Up to 4 photos attached to a listing | `id`, `listing_id`, `storage_path`, `position`, `created_at` |
| **Inquiry** | One buyer's request on one listing; the unit of conversation | `id`, `listing_id`, `buyer_id`, `seller_id`, `status` (`open`\|`locked`\|`closed`), `locked_at`, `closed_reason` (`sold`\|`deal_failed`\|`declined`\|`owner_closed`), `created_at`, `updated_at` |
| **Message** | One categorized message inside an inquiry | `id`, `inquiry_id`, `author_id`, `category` (`pickup`\|`price`\|`other`), `body`, `created_at` |
| **Report** | A user flag on a thread | `id`, `inquiry_id`, `reporter_id`, `reason`, `created_at` |

### Rules

- Exactly one inquiry per (listing, buyer) pair — re-requesting reuses the existing thread.
- A listing has at most one `locked` inquiry at a time.
- `listing.locked_to` mirrors the locked inquiry so the catalog can show a "Reserved" badge without a join.
- Messages are never deleted. Threads are closed, never removed.
- Only the seller can lock, unlock, close, or mark sold.
- Only the seller and the locked buyer can post messages on a `locked` inquiry.
- The buyer can post messages on their own `open` inquiry (initial request + follow-ups before lock).

### Character limits

| Field | Limit |
|---|---|
| Listing title | 80 |
| Listing description | 1,000 |
| Pickup area | 80 |
| Message body | 300 |
| Report reason | 300 |
| Max photos per listing | 4 |

## Messaging model

- Every message is exactly one category: **Pickup location**, **Price**, **Other query**. No free-text "chat" box.
- Both buyer and owner can post categorized messages in the locked thread.
- Before lock, only the buyer can post on their inquiry.
- Composer shows a live counter; posting is blocked over the limit.
- Quick-reply chips per category reduce typing (e.g. Pickup: "Library gate, 5 PM", "Hostel gate, 6 PM", "Main canteen, 4 PM").
- Owner can **update listing price** and **pickup area** from within the thread — the update is written to the listing and also posted as a categorized system message so the thread stays self-contained.
- Realtime subscription on `messages` filtered by `inquiry_id` gives live updates.

## Deal lifecycle

```
listing:  active ──lock──> locked ──mark sold (owner)──> sold
             ^                 │
             └──unlock────────┘
listing:  active ──owner unlists/deletes──> hidden (soft delete)

inquiry:  open ──lock──> locked ──mark sold──> closed (sold)
                          │
                          ├──unlock────────> open
                          ├──deal failed───> closed (deal_failed)
                          └──owner closes──> closed (declined)
```

- Locked listings stay visible in the public catalog with a **Reserved** badge and cannot be requested again.
- Sold listings are excluded from the default catalog feed but remain viewable with a **Sold** badge.
- Owner keeps a permanent record of every inquiry (including closed ones).

## Auth & roles

- Supabase Auth, Google provider only, **any email address** accepted (no college-domain restriction).
- Sessions stored in cookies via `@supabase/ssr`; middleware refreshes the session and protects `/items/new`, `/inbox`, `/threads`, `/my-items`, `/admin`.
- `profiles` table: `id` (uuid, PK, FK → `auth.users`), `email`, `full_name`, `avatar_url`, `role` (`student`\|`admin`), `created_at`.
- Role is `admin` when the profile's email is in the `public.admin_emails` table (service-role only, writable by an operator) at signup; otherwise `student`. Users can never self-assign admin via the client (the `role` column is excluded from the UPDATE grant and the allowlist is not readable by clients).
- On first sign-in, a trigger creates the `profiles` row from `auth.users`.

## Database (Postgres)

Tables as in the domain model. Additional pieces:

- `messages` has `check (char_length(body) between 1 and 300)`.
- `listings` has `check (char_length(title) between 1 and 80)` and price `check (price_cents >= 0)`.
- `inquiries` unique index on `(listing_id, buyer_id)`.
- `inquiries` partial unique index on `listing_id` where `status = 'locked'` → enforces one lock per listing at the DB level.
- Indexes: `listings(status, created_at desc)`, `listings(category)`, `listings(seller_id)`, `inquiries(seller_id, status)`, `inquiries(buyer_id, updated_at desc)`, `messages(inquiry_id, created_at)`.
- RLS enabled on every table. All policies `TO authenticated` (or `TO anon` for public read) and include ownership predicates. `UPDATE` policies have both `USING` and `WITH CHECK`.
- `created_at`/`updated_at` maintained by trigger.
- Storage: bucket `listing-images`, public read; object path prefix is `{user_id}/{listing_id}/{uuid}.{ext}` so owner-scoped policies can enforce writes.

## Security checklist

- Publishable Supabase key only in the browser; no `service_role` key in client code.
- Never trust `user_metadata` for authorization; role lives in `profiles` (server-owned) and admin seeding happens server-side only.
- RLS on all exposed tables; `anon` can only `select` public active listings and their images.
- Auth required for all writes (post listing, request item, send message, lock, mark sold, report).
- Server Actions re-validate ownership and state on every mutation — client-supplied ids alone are never trusted.
- Storage policies enforce both "authenticated" and "path prefix = own uid".
- No payment data is collected, stored, or processed anywhere.

## Visual direction

**Playful and colorful student-app feel** — energetic, friendly, youthful, but accessible (WCAG 2.1 AA) and not childish.

- Palette: warm off-white canvas, near-black ink, primary **electric indigo** `#4F46E5`-family, accent **tangerine** `#F97316`-family, success mint, plus a soft lilac tint for surfaces. Dark-mode not required.
- Typography: display face **Bricolage Grotesque** (expressive, slightly quirky) for headings; body/UI **Plus Jakarta Sans**. Both via `next/font/google` with fallbacks.
- Shape language: generous radii on cards (16–20px), pill buttons, 2px borders in ink at low opacity, soft offset shadows instead of layered blur.
- Motion: short, purposeful transitions (120–200ms), `prefers-reduced-motion` respected.
- Density: content-first; no oversized hero padding, no stock 3-up card grid at every breakpoint.

## Accessibility

- All interactive elements are real `<button>`/`<a>`/`<input>`; visible focus ring (2px indigo + 2px offset).
- Every form input has a `<label>`; errors are text next to the field, wired with `aria-describedby` and `aria-invalid`.
- Color never the sole state indicator — badges pair color with text and/or an icon.
- Live regions announce new chat messages (`aria-live="polite"`).
- Image gallery: buttons with `aria-label`, thumbnails as a labelled group.
- Keyboard: composer works with Enter to send, Shift+Enter for newline (single-line input, so Enter sends).
- Contrast: body text ≥ 4.5:1, large text and UI borders ≥ 3:1.
- Responsive at 320 / 768 / 1024 / 1440.

## Testing Strategy

- **Unit (Vitest):** validation schemas and character limits; state-transition helpers; category/limit constants.
- **Integration:** server actions tested against a mocked Supabase client for the lock/unlock/sold transitions and authorization guards.
- **E2E (Playwright):** browse catalog unauthenticated → redirected to login when requesting; post-listing form validation; request-item flow; structured composer enforces category + limit; keyboard navigation of the composer.
- **A11y:** axe-core scan on home, listing detail, and thread pages (zero critical violations).
- Coverage target: 80% lines on `src/lib` logic.

## Boundaries

- **Always:** run `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` before declaring done; keep RLS on; validate all input with zod; keep commits atomic.
- **Ask first:** changing the database schema after the first migration is applied to a live project; adding new dependencies; adding features beyond this spec; changing character limits.
- **Never:** commit secrets or `.env*` (except `.env.example`); use `service_role` in client code; disable RLS; hard-delete threads or messages; implement any online payment.

## Success Criteria

1. `npm run build` succeeds with zero type errors.
2. An unauthenticated visitor can browse, search, and filter listings without errors.
3. A signed-in user can post a listing with up to 4 photos, and the photos appear on the card and detail page.
4. Clicking "I want this item" on an active listing creates exactly one inquiry (repeat clicks reuse the thread).
5. The owner sees all inquiries, can Lock one, and the listing immediately shows "Reserved" for everyone else.
6. After locking, only the seller and the locked buyer can send messages; other buyers see the thread as unavailable.
7. Every message requires a category; bodies over 300 characters cannot be sent.
8. Owner can Mark as sold → listing shows "Sold" and drops out of the default feed; owner can Unlock → listing returns to active.
9. Owner can Close an inquiry without deleting it; the buyer sees "no longer available" and the record persists.
10. Any authenticated user can report a thread; admin sees reports and can dismiss them.
11. Sign out → protected routes redirect to login. Sign in → redirected back to the intended page.
12. Keyboard-only navigation reaches every interactive element; axe-core reports zero critical violations on the main pages.
13. Lighthouse-style basics: no client-side data fetching waterfall on the catalog page; listing images served from Supabase Storage with explicit dimensions.

## Out of Scope

Online payments, escrow, ratings/reviews, shipping logistics, seller verification badges, native mobile app, push notifications, i18n, full-text search engine (uses Postgres `ilike`/`tsvector` basics), an admin analytics dashboard, user-to-user direct messaging outside a listing thread.

## Open Questions

- Supabase project URL/anon key and Google OAuth client credentials are needed to run against a live backend. The app must be buildable and runnable in "demo mode" (mocked data) without them so the UI can be reviewed and deployed later.
- The exact college name/branding text is not fixed; use "BitMart" and a generic "your campus" phrase.
