# Implementation Plan — BitMart

## Dependency graph

```
S1 Scaffold (Next + Tailwind v4 + shadcn + lint/test tooling)
   └─ S2 Design system tokens + base UI primitives
        └─ S3 Supabase clients (browser/server/middleware) + env plumbing
             └─ S4 Database schema + migrations + RLS + storage bucket
                  ├─ S5 Auth: Google OAuth + profile trigger + admin seeding + login page
                  ├─ S6 Domain logic: validations, limits, state-transition helpers
                  │    └─ S7 Server actions (listings, inquiries, messages, reports)
                  │         ├─ S8 Catalog pages (home, search, filter, listing card)
                  │         ├─ S9 Listing detail + gallery + request flow
                  │         └─ S10 Inquiries panel (owner: lock/close) + buyer inbox
                  │              └─ S11 Thread view: structured composer + realtime + owner actions
                  │                   └─ S12 My items (seller dashboard)
                  │                        └─ S13 Admin reports page
                  └─ S14 Image upload (storage) wiring into listing create/edit
S15 Tests: unit + integration + e2e + a11y
S16 Docs: README, env example, deployment guide
S17 Final: lint, typecheck, test, build, review
```

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| No live Supabase project available during build | All pages read through a single `data` layer that falls back to seed/mock data when `NEXT_PUBLIC_SUPABASE_URL` is absent. Real Supabase path is fully implemented and switches on automatically with env vars. |
| RLS mistakes create data leaks | Write policies with explicit ownership predicates; add a SQL test script under `supabase/tests/` verifying cross-user access is denied. |
| Vercel serverless + cookies (Supabase SSR) | Use `@supabase/ssr` with the `getAll`/`setAll` cookie API; refresh tokens in middleware only. |
| Realtime adds bundle/complexity | Keep the subscription in a single small client component; fall back to polling on error. |
| Character limits bypassed by direct API calls | Enforce limits in Postgres `CHECK` constraints **and** zod, not just the UI. |
| Photo uploads expose files | Public-read bucket with `{uid}/{listing_id}/` path prefix; write/delete policies require the prefix to match `auth.uid()`. |

## Verification checkpoints

- After S4: `supabase db lint`/advisors (when a project is linked) + SQL policy test.
- After S7: unit tests on transition helpers and validation.
- After S9: manual browser pass of browse → request.
- After S11: manual browser pass of lock → chat → mark sold.
- After S15: `npm run test`, `npm run test:e2e`, axe scan.
- After S17: `npm run build` green.

## Parallelizable work

- S5 (auth) and S6 (domain logic) can proceed in parallel after S4.
- S8 (catalog) and S9 (detail) are parallel after S7.
- S12 and S13 are parallel after S11.
