# Tasks

- [x] **T1 — Scaffold project**
  - Acceptance: Next.js 15 + TS strict + Tailwind v4 + shadcn/ui + Vitest + Playwright + ESLint/Prettier configured; `npm run dev`, `build`, `lint`, `typecheck`, `test` all run.
  - Verify: `npm run build && npm run lint && npm run test`
  - Files: `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `vitest.config.ts`, `playwright.config.ts`, `src/app/*`

- [x] **T2 — Design tokens + base UI**
  - Acceptance: CSS variables for palette/typography/radii/shadows; `Button`, `Input`, `Textarea`, `Badge`, `Card`, `Dialog`, `Select`, `Tabs`, `Avatar`, `Skeleton`, `Alert` primitives exist and follow the playful-but-accessible direction.
  - Verify: storybook-free render check in `/` plus axe scan.
  - Files: `src/app/globals.css`, `src/components/ui/*`, `src/lib/utils.ts`

- [x] **T3 — Supabase client layer + env**
  - Acceptance: browser client, server client (cookies), middleware session refresh; `src/lib/supabase/config.ts` exposes `isSupabaseConfigured`; `.env.example` documents every variable.
  - Verify: `npm run typecheck`; middleware runs without env (no crash).
  - Files: `src/lib/supabase/*`, `src/middleware.ts`, `.env.example`

- [x] **T4 — Database schema + RLS + storage**
  - Acceptance: migrations create `profiles`, `listings`, `listing_images`, `inquiries`, `messages`, `reports`, enums, triggers, indexes, RLS policies, one-lock-per-listing partial unique index, char-length CHECKs; storage bucket + policies.
  - Verify: SQL policy test script + advisors (when linked).
  - Files: `supabase/migrations/*.sql`, `supabase/tests/*.sql`, `supabase/seed.sql`

- [x] **T5 — Auth (Google OAuth) + profiles + admin**
  - Acceptance: login page with Google button, `/auth/callback` exchanges code, middleware protects routes, profile auto-created on first login with role seeded from the `admin_emails` table.
  - Verify: browser pass — sign in/out redirects work (with a linked project).
  - Files: `src/app/login/page.tsx`, `src/app/auth/callback/route.ts`, `src/lib/actions/auth.ts`, `src/middleware.ts`

- [x] **T6 — Domain logic (limits + transitions)**
  - Acceptance: zod schemas for listing/message/report with exact char limits; pure transition helpers for listing/inquiry status changes; constants for categories and limits.
  - Verify: unit tests for every boundary (300 chars ok, 301 rejected; etc.).
  - Files: `src/lib/validations.ts`, `src/lib/constants.ts`, `src/lib/domain.ts`, `src/lib/__tests__/*`

- [x] **T7 — Server actions**
  - Acceptance: `createListing`, `updateListing`, `deleteListing`, `requestItem`, `sendMessage`, `lockInquiry`, `unlockInquiry`, `closeInquiry`, `markSold`, `reportThread`, `dismissReport`; every mutation re-checks auth + ownership + state; returns typed `ActionResult`.
  - Verify: integration tests with mocked Supabase asserting cross-user denial.
  - Files: `src/lib/actions/*.ts`

- [x] **T8 — Catalog (home)**
  - Acceptance: grid of listing cards, category filter, price sort, text search, empty state, loading skeletons; public access without auth.
  - Verify: browser pass at 320/768/1024/1440 + axe scan.
  - Files: `src/app/page.tsx`, `src/components/listing-card.tsx`, `src/components/catalog-controls.tsx`, `src/lib/data/listings.ts`

- [x] **T9 — Listing detail + gallery + request**
  - Acceptance: photo gallery (up to 4), all details, "I want this item" button; logged-out → login redirect with `next` param; locked/sold states with badges; no request button on own listing.
  - Verify: browser pass; request creates one inquiry, repeat click reuses it.
  - Files: `src/app/items/[id]/page.tsx`, `src/components/item-gallery.tsx`, `src/components/request-item-button.tsx`

- [x] **T10 — Inquiries (owner panel + buyer inbox)**
  - Acceptance: owner sees all inquiries on the item with lock/close actions; buyer sees "my requests" with status; closed threads read-only and labelled.
  - Verify: browser pass for both roles.
  - Files: `src/app/items/[id]/page.tsx` (panel), `src/app/inbox/page.tsx`, `src/components/inquiry-list.tsx`

- [x] **T11 — Thread view (structured chat)**
  - Acceptance: categorized composer with quick replies + live counter, Enter to send, no-send over limit, realtime updates, owner can update price/pickup from thread, lock/unlock/mark-sold/deal-failed actions, report button.
  - Verify: browser pass — lock then exchange messages then mark sold.
  - Files: `src/app/threads/[id]/page.tsx`, `src/components/thread-view.tsx`, `src/components/message-composer.tsx`

- [x] **T12 — My items (seller dashboard)**
  - Acceptance: list of own listings with status, inquiry counts, mark sold/unlist/edit entry points.
  - Verify: browser pass.
  - Files: `src/app/my-items/page.tsx`, `src/components/my-item-row.tsx`

- [x] **T13 — Admin reports**
  - Acceptance: admin-only page listing reports with thread preview, dismiss action; non-admins redirected.
  - Verify: browser pass as admin + as student.
  - Files: `src/app/admin/reports/page.tsx`, `src/components/report-row.tsx`

- [x] **T14 — Photo upload**
  - Acceptance: create/edit listing form uploads up to 4 images to Supabase Storage under `{uid}/{listing_id}/`, shows previews, removes a selected image, validates type/size.
  - Verify: browser pass; storage policies deny another user's path.
  - Files: `src/app/items/new/page.tsx`, `src/components/listing-form.tsx`, `src/lib/actions/images.ts`

- [x] **T15 — Tests**
  - Acceptance: unit + integration + e2e specs pass; axe zero critical violations on home/detail/thread.
  - Verify: `npm run test && npm run test:e2e`
  - Files: `src/**/__tests__/*`, `e2e/*`

- [x] **T16 — Docs**
  - Acceptance: `README.md` with setup, Supabase/Google OAuth/Vercel instructions, env table, deployment steps, project structure.
  - Verify: follow the README from a clean clone on another machine (manual).
  - Files: `README.md`, `.env.example`

- [x] **T17 — Final verification**
  - Acceptance: `lint`, `typecheck`, `test`, `build` all green; no console errors in browser; accessibility and responsive checks pass.
  - Verify: run all four commands + browser pass.
  - Files: —

- [ ] **T18 — Apply migrations to a live Supabase project**
  - Acceptance: `supabase db push` applies all three migrations cleanly; `supabase/tests/rls_policies.sql` reports PASS for every check.
  - Verify: link a project, push, then run the policy script in the SQL editor.
  - Files: `supabase/migrations/*.sql`, `supabase/tests/rls_policies.sql`
  - Note: the SQL could not be executed locally (no Docker/Postgres), so this task
    is the first point at which the RLS behaviour is proven against a real database.
