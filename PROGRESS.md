# Bootstrap Progress

## Status: IN PROGRESS — paused for token budget

---

## What Has Been Done

### Step 1 — Next.js 14 Project Init
- Created via `create-next-app@14` in temp dir and copied to store-management
- Installed all dependencies: prisma@5, @prisma/client@5, next-auth@beta, @auth/prisma-adapter, bcryptjs, decimal.js, zod, puppeteer, ts-node, @types/bcryptjs

### Step 2 — Prisma Schema
- File: `prisma/schema.prisma` — complete with all models (User, Account, Session, VerificationToken, Product, Inventory, Order, OrderItem, AuditLog) and enums (Role, Category, OrderStatus)
- Pinned to Prisma 5.x (downgraded from auto-installed 7.x) — schema validates clean
- Removed `prisma.config.ts` left by Prisma 7 init

### Step 3 — Prisma Seed
- File: `prisma/seed.ts` — seeds all 46 products from docs/BS - Prices.md
- All categories covered: GENERAL, TOOLS, HARDWARE, GUNSMITH, KITS (with isKit=true), METAL_BARS
- Each product creates a corresponding Inventory record with quantity=0, lowStock=5
- Uses findFirst + create (idempotent — skips existing)
- `package.json` updated with `prisma.seed` config using ts-node CommonJS

### Step 4 — NextAuth.js v5
- File: `src/lib/auth.ts` — Google OAuth + Credentials providers
- Session JWT includes userId, email, role (refreshed from DB on every request)
- Disabled users blocked at signIn callback
- First Google sign-in: creates User with role=NONE
- TypeScript module augmentation for Session type
- File: `src/app/api/auth/[...nextauth]/route.ts` — exports GET and POST handlers

### Step 5 — Supporting Libraries
- File: `src/lib/db.ts` — Prisma client singleton (globalThis pattern for dev)
- File: `src/lib/audit.ts` — createAuditLog() helper

### Step 6 — Discount Engine
- File: `src/lib/discount.ts` — pure function, no side effects, no DB calls
- Uses decimal.js for ALL arithmetic
- Implements: bulk brackets (50/100/200), loyalty vs bulk (take higher), BYOM, repair orders
- Loyalty cap: EMPLOYEE max 10%
- Discount > 15% with EMPLOYEE: sets requiresManagerApproval=true, caps at 15%
- Deposit rule: strict > $50 (not >=)
- Kit discount: NOT re-applied (ourPrice is already post-discount)
- BYOM: skips bulk/loyalty entirely, deducts material value, applies $1/item labor floor

### Step 7 — Export Pipeline
- File: `src/lib/export.ts` — generateOrderExport(orderId, format)
- Uses PUPPETEER_EXECUTABLE_PATH env var
- Navigates to http://localhost:3000/export/order/[id], waits networkidle0
- PDF: A4, printBackground=true. PNG: fullPage=true
- Browser closed after every request

### Step 8 — Middleware
- File: `src/middleware.ts` — wraps NextAuth auth()
- API routes: returns 401/403 JSON
- Page routes: redirects to /login or /awaiting-access

### Step 9 — API Routes (ALL COMPLETE)
- `src/app/api/orders/route.ts` — GET (list with pagination/filter), POST (create with discount engine)
- `src/app/api/orders/[id]/route.ts` — GET, PATCH (status transitions), DELETE (cancel)
- `src/app/api/orders/[id]/export/route.ts` — POST (Puppeteer trigger)
- `src/app/api/inventory/route.ts` — GET (all inventory with isLowStock computed)
- `src/app/api/inventory/[productId]/route.ts` — PATCH (adjust quantity)
- `src/app/api/products/route.ts` — GET (catalog with filters), POST (create — MANAGER+)
- `src/app/api/products/[id]/route.ts` — GET, PATCH (ADMIN only), DELETE/archive (ADMIN only)
- `src/app/api/users/route.ts` — GET (list, ADMIN only, no passwordHash)
- `src/app/api/users/[id]/route.ts` — GET, PATCH (role/disable), DELETE (soft-disable), ADMIN only

### Step 10 — Docker Configuration
- `Dockerfile` — node:20-alpine + chromium install, PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
- `docker-compose.yml` — app + db (postgres:16-alpine) + nginx services on internal network
- `nginx/default.conf` — SSL proxy to app:3000, HTTP redirect to HTTPS
- `.env.example` — all required env vars documented

### Step 11 — TypeScript Configuration
- `tsconfig.json` updated with `ts-node.compilerOptions.module = "CommonJS"` for seed

### Step 12 — Final Checks (INCOMPLETE — paused here)
- `npx prisma validate` — PASSED
- `npx prisma generate` — PASSED
- `npx tsc --noEmit` — LAST RUN had 2 errors, both were fixed:
  1. Buffer type in export route.ts — fixed with `as unknown as BodyInit`
  2. Session user assignment in auth.ts — fixed with type cast
- **STATUS: Need to re-run `npx tsc --noEmit` to confirm zero errors**

---

## What Is Left To Do

1. **Re-run `npx tsc --noEmit`** — verify it passes clean after the two fixes above
2. **Fix any remaining TypeScript errors** found in that run
3. **Git commit** — commit all files per CLAUDE.md workflow
4. **Git push** — push to remote

---

## Key Files Created

```
prisma/schema.prisma
prisma/seed.ts
src/lib/db.ts
src/lib/auth.ts
src/lib/audit.ts
src/lib/discount.ts
src/lib/export.ts
src/middleware.ts
src/app/api/auth/[...nextauth]/route.ts
src/app/api/orders/route.ts
src/app/api/orders/[id]/route.ts
src/app/api/orders/[id]/export/route.ts
src/app/api/inventory/route.ts
src/app/api/inventory/[productId]/route.ts
src/app/api/products/route.ts
src/app/api/products/[id]/route.ts
src/app/api/users/route.ts
src/app/api/users/[id]/route.ts
Dockerfile
docker-compose.yml
nginx/default.conf
.env.example
.env (placeholder values only — gitignored)
```

---

## Notes for Next Session

- The session assignment in `src/lib/auth.ts` uses a `(session.user as unknown as {...}) = {...}` cast. If this causes issues, an alternative is to use Object.assign or declare a separate extended session type.
- The `require("decimal.js")` inside the POST /api/orders handler is a dynamic require inside a transaction lambda — this should be converted to a top-level import (it's a CommonJS workaround that leaked in). Fix by adding `import Decimal from "decimal.js"` at the top of `src/app/api/orders/route.ts`.
- The middleware uses `req.auth` which is the NextAuth v5 pattern — verify this is compatible with the installed `next-auth@beta` version if issues arise.
