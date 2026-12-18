# SchoolConnect

Multi-tenant platform where schools publish daily homework / classwork and parents are notified automatically by SMS or WhatsApp.

**Stack:** Next.js 16 (App Router, TypeScript, Tailwind CSS 4) · MongoDB + Mongoose 9 · JWT (httpOnly cookie) · bcrypt · Zod · ExcelJS · local disk or Azure Blob storage.
Frontend and REST API live in one Next.js app; the backend is layered (routes → services → models) under `src/server`.

## Quick start

```bash
npm install
npm run dev            # http://localhost:3000
```

- With **no `MONGODB_URI`**, an in-memory MongoDB starts and is seeded with demo data (reset on every restart).
- With **`MONGODB_URI`** set (e.g. in `.env.local`), run `npm run seed` once to load the demo data into that database (skipped if it already has data).
- Messaging runs in **mock mode** by default — nothing is ever sent. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#7-sms--whatsapp-integration) to go live.

| Demo login | Email | Password |
|---|---|---|
| Platform super admin | superadmin@schoolconnect.test | Admin@1234 |
| School admin (ABC School) | admin@abcschool.test | School@1234 |
| Teacher (1st Class A, all subjects; 1st Class B Telugu) | lakshmi@abcschool.test | Teacher@1234 |
| Pending school (needs approval) | admin@sunrise.test | School@1234 |

Mock provider test numbers: a parent number ending in `0000` fails permanently, `9999` fails transiently (exercises retry/backoff). All others are "delivered".

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server (+ notification worker) |
| `npm run build && npm start` | Production build / server |
| `npm run seed` | Seed demo data, or create a super admin: `PLATFORM_ADMIN_EMAIL=… PLATFORM_ADMIN_PASSWORD=… npm run seed` |
| `npm run typecheck` / `npm run lint` | Static checks |
| `npm test` | Backup & Restore tests (in-memory MongoDB, no network) |

## Documentation

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — architecture, data model, roles & permissions, workflows, full API reference, SMS/WhatsApp integration requirements, security notes and production checklist.
