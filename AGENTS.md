# AGENTS.md — AI Collaboration Guide

This repository uses a **single unified full-stack codebase** designed so any AI coding agent can make clean, verifiable changes without backend drift.

## Project Map

- `src/` — React 19 + TypeScript + Tailwind CSS v4 SPA
  - `src/App.tsx` — Session bootstrap and role router (`LoginPage` / `StudentPortal` / `TeacherDashboard`)
  - `src/api.ts` — Typed fetch client for all `/api/*` endpoints
  - `src/types.ts` — Shared API response & domain TypeScript interfaces
  - `src/pages/LoginPage.tsx` — Minimalist Student (Name/Code + 4-digit PIN) & Teacher sign-in
  - `src/pages/StudentPortal.tsx` — Shop, Orders, and Coin History views
  - `src/pages/TeacherDashboard.tsx` — Unified header + metrics bar + tab switcher
  - `src/components/teacher/` — `OrdersTab.tsx`, `AwardTab.tsx`, `InventoryTab.tsx`, `StudentsTab.tsx`, `SettingsTab.tsx`
  - `src/components/` — `ItemArtwork.tsx`, `CoinBadge.tsx`, `StatusBadge.tsx`, `Modal.tsx`, `Toast.tsx`
- `worker/` — Cloudflare Workers API (Hono)
  - `worker/index.ts` — All `/api/*` endpoints and `/uploads/:id` media serving
  - `worker/auth.ts` — Web Crypto PBKDF2 secret hashing (`pbkdf2:salt:hash`) + `HttpOnly` cookie sessions in D1
  - `worker/seed.ts` — Idempotent initial seed data (`ensureSeeded`) and `settings` table helpers
  - `worker/types.ts` — Worker `Env` (`DB: D1Database`, `ASSETS: Fetcher`) and shared server types
- `migrations/` — Ordered Cloudflare D1 SQL migrations (`0001_init.sql`, etc.)
- `wrangler.jsonc` — Cloudflare Workers, Static Assets, and D1 database config

## Rules & Conventions

1. **Keep the UI clean and concise**: Avoid verbose marketing paragraphs, extra card subtitles, or cluttered badges. Preserve the minimalist neutral canvas (`#F6F7F9`), pure white cards (`ring-1 ring-slate-900/[0.06]`), and Scotch Cardinal (`#9B1C2E`) accent palette.
2. **Never break financial atomicity**:
   - Order placement must deduct student balance with `WHERE id = ? AND balance >= ?` and check `meta.changes === 1`.
   - Order cancellation / rejection must guard status transitions (`WHERE id = ? AND status = ...`) before refunding coins or stock to prevent double-refunds.
3. **Database schema changes**: Always add a new numbered file in `migrations/` (e.g. `migrations/0002_...sql`) instead of editing `0001_init.sql` in place, then run `npm run db:migrate:local` and `npm run db:migrate:remote`.
4. **No secrets in git**: Never commit API tokens, `.dev.vars`, or `.env` files.
5. **Verification before pushing**:
   ```bash
   npm run typecheck
   npm run build
   ```
   When deploying to production: `npm run deploy`.
