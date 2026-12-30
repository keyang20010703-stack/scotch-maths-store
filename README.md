# Lyu's Rewards Store

**Live Site**: https://scotch-maths-store.loud-eals-v48.workers.dev

A lightweight classroom rewards store built for Scotch College mathematics classes. Teachers award **Points (`pts`)** by class or individual student; students enter their **Class Code** to access only their own class roster and redeem non-food rewards; teachers approve orders, mark deliveries, edit quick awards & store rewards, and manage classes.

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Vite, Lucide icons (`src/`)
- **Backend**: Cloudflare Workers + Hono (`worker/`)
- **Database**: Cloudflare D1 (SQLite) (`migrations/0001_init.sql`)
- **Hosting**: Cloudflare Workers Static Assets + D1 (single deployable unit)

## Features

- **Student Portal** (`Student Sign In` via Class/Name or Student Code + 4-digit PIN)
  - Live coin balance, total earned, and active order count
  - Reward shop with category filters, "Affordable" filter, search, and redemption modal
  - Order status tracking (`Placed → Approved → Delivered`), teacher pickup notes, and pending order cancellation (auto-refund)
  - Full transaction history (`Coin History`)
- **Teacher Dashboard** (`Teacher Portal` via teacher passcode)
  - **Orders**: Filter by `Pending` / `To Deliver` / `Delivered` / `Closed`, approve, mark delivered, batch deliver, or decline & auto-refund
  - **Award**: Multi-student / full-class coin awards, customizable one-click presets, deductions, and 1-click undo
  - **Items**: Inline price & stock editing, add/edit/hide/delete rewards, upload item photos or pick icon artwork
  - **Students**: Multi-class management, add/edit students, bulk roster import (auto-generates student codes + 4-digit PINs with CSV export), PIN reset, individual history viewer
  - **Settings**: Customize store name, currency name/symbol, presets, teacher passcode, toggle demo links, and export JSON backup

## Local Development

```bash
npm install
npm run db:migrate:local
npm run dev
```

- Frontend dev server: `http://localhost:5173`
- Worker API dev server: `http://127.0.0.1:3456`

## Deployment (Cloudflare Workers + D1)

```bash
npm run db:migrate:remote
npm run deploy
```

> **Before real classroom use**: Sign in to the Teacher Dashboard → **Settings** to change the default teacher passcode (`scotch2026`) and uncheck *"Show demo quick-login links on sign-in page"*.
