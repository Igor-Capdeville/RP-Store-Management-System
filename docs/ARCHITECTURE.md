# Blacksmith Store Management — Architecture & Tech Stack

---

## 1. Stack Overview

| Layer          | Technology                  | Reason                                                       |
| -------------- | --------------------------- | ------------------------------------------------------------ |
| Framework      | Next.js 14 (TypeScript)     | Unified frontend + API routes; minimal infra overhead        |
| Database       | PostgreSQL 16               | Reliable, relational, excellent Docker support               |
| ORM            | Prisma                      | Type-safe schema, migrations, easy seeding                   |
| Auth           | NextAuth.js v5              | Google OAuth built-in; session management; role extension    |
| Styling        | Tailwind CSS + custom theme | Fast utility styling with full control over RDR visual theme |
| PDF/PNG Export | Puppeteer (headless Chrome) | Renders the styled order sheet exactly as it appears in-app  |
| Reverse Proxy  | Nginx (Docker)              | HTTPS termination, static asset caching                      |
| Containerization | Docker Compose            | Single-command deployment on the VPS                         |

---

## 2. Service Architecture

```
┌─────────────────────────────────────────────────────┐
│                   Docker Compose                    │
│                                                     │
│  ┌──────────┐    ┌──────────────┐    ┌───────────┐  │
│  │  Nginx   │───▶│  Next.js App │───▶│ PostgreSQL│  │
│  │  :443    │    │  :3000       │    │  :5432    │  │
│  └──────────┘    └──────────────┘    └───────────┘  │
│       │                                             │
│  (SSL termination,                                  │
│   proxy to app)                                     │
└─────────────────────────────────────────────────────┘
```

All services are on an internal Docker network. Only Nginx is exposed to the internet (ports 80/443).

---

## 3. Docker Compose Services

### `app` — Next.js Application
- Built from the project `Dockerfile`
- Env vars injected via `.env` (not committed to repo)
- Connects to `db` service via internal Docker DNS

### `db` — PostgreSQL 16
- Data persisted in a named Docker volume (`pgdata`)
- Not exposed outside Docker network

### `nginx` — Reverse Proxy
- Terminates SSL (Let's Encrypt / Certbot, managed on the host or via a companion container)
- Proxies all traffic to `app:3000`
- Serves uploaded static assets if needed

---

## 4. Application Structure

```
store-management/
├── src/
│   ├── app/                  # Next.js App Router
│   │   ├── (auth)/           # Login, OAuth callback pages
│   │   ├── (dashboard)/      # Protected app pages
│   │   │   ├── orders/       # Order calculator + history
│   │   │   ├── inventory/    # Stock management
│   │   │   └── admin/        # Admin panel (products, users, settings)
│   │   └── api/              # API routes
│   │       ├── auth/         # NextAuth handlers
│   │       ├── orders/       # Order CRUD
│   │       ├── inventory/    # Stock adjustments
│   │       ├── products/     # Product catalog CRUD
│   │       └── users/        # User & role management
│   ├── components/           # Shared UI components
│   │   ├── ui/               # Base elements (buttons, inputs, modals)
│   │   ├── order/            # Order calculator components
│   │   ├── inventory/        # Inventory table components
│   │   └── admin/            # Admin panel components
│   ├── lib/
│   │   ├── auth.ts           # NextAuth config (Google + credentials)
│   │   ├── db.ts             # Prisma client singleton
│   │   ├── discount.ts       # Discount calculation engine
│   │   └── export.ts         # PDF/PNG generation (Puppeteer)
│   └── styles/
│       ├── globals.css       # Tailwind base + RDR theme tokens
│       └── fonts.css         # Western font imports
├── prisma/
│   ├── schema.prisma         # Database schema
│   └── seed.ts               # Initial product catalog seed
├── public/
│   └── textures/             # Wood grain, parchment bg images
├── docker-compose.yml
├── Dockerfile
├── nginx/
│   └── default.conf
└── docs/
```

---

## 5. Data Models (Prisma Schema — abbreviated)

### User
```prisma
model User {
  id        String   @id @default(cuid())
  name      String?
  email     String   @unique
  image     String?
  role      Role     @default(NONE)
  createdAt DateTime @default(now())
  accounts  Account[]
  sessions  Session[]
  orders    Order[]
}

enum Role {
  NONE
  EMPLOYEE
  MANAGER
  ADMIN
}
```

### Product
```prisma
model Product {
  id           String   @id @default(cuid())
  name         String
  category     Category
  ourPrice     Decimal
  defaultPrice Decimal
  isKit        Boolean  @default(false)
  kitDiscount  Decimal  @default(0.10)
  isActive     Boolean  @default(true)
  inventory    Inventory?
  orderItems   OrderItem[]
}

enum Category {
  GENERAL
  TOOLS
  HARDWARE
  GUNSMITH
  KITS
  METAL_BARS
}
```

### Order
```prisma
model Order {
  id              String      @id @default(cuid())
  customerName    String
  status          OrderStatus @default(PENDING)
  subtotal        Decimal
  discountType    String?
  discountPercent Decimal?
  total           Decimal
  depositRequired Boolean     @default(false)
  depositPaid     Boolean     @default(false)
  isByom          Boolean     @default(false)
  notes           String?
  createdBy       User        @relation(fields: [userId], references: [id])
  userId          String
  createdAt       DateTime    @default(now())
  items           OrderItem[]
}

enum OrderStatus {
  PENDING
  IN_PROGRESS
  COMPLETED
  CANCELLED
}
```

### Inventory
```prisma
model Inventory {
  id        String   @id @default(cuid())
  product   Product  @relation(fields: [productId], references: [id])
  productId String   @unique
  quantity  Int      @default(0)
  lowStock  Int      @default(5)
  updatedAt DateTime @updatedAt
}
```

### AuditLog
```prisma
model AuditLog {
  id        String   @id @default(cuid())
  actor     String   // user email
  action    String   // "PRICE_CHANGED", "ROLE_GRANTED", etc.
  target    String   // entity id or name
  before    String?  // JSON snapshot
  after     String?  // JSON snapshot
  createdAt DateTime @default(now())
}
```

---

## 6. Discount Engine (`lib/discount.ts`)

The discount module is isolated and pure — it takes an order and returns applied discounts. Rules:

1. Calculate subtotal from line items.
2. If BYOM: deduct material values, apply $1/item labor floor.
3. Determine bulk discount bracket from subtotal.
4. Compare bulk vs loyalty (if loyalty requested): take the higher.
5. Total discount may not exceed 15% without `MANAGER` or `ADMIN` role.
6. Repair orders: discounts apply to materials portion only, not labor.

---

## 7. Export Pipeline (`lib/export.ts`)

1. Order data is passed to a dedicated `/export/order/[id]` Next.js page styled with 1904-era CSS.
2. Puppeteer (running in the Docker container) opens that page headlessly.
3. For PDF: `page.pdf({ format: 'A4', printBackground: true })`
4. For PNG: `page.screenshot({ fullPage: true })`
5. File is streamed back to the client as a download.

---

## 8. Auth Flow

```
User visits /login
  │
  ├── Google OAuth → NextAuth callback → upsert User record → set session
  │
  └── Email/Password → Credentials provider → bcrypt verify → set session

Session contains: userId, email, role
All API routes and page middleware check role before proceeding
NONE role → redirected to "awaiting access" screen
```

---

## 9. Deployment Checklist (VPS)

1. Install Docker + Docker Compose on the Ubuntu VPS
2. Clone repo, copy `.env.example` → `.env`, fill in:
   - `DATABASE_URL`
   - `NEXTAUTH_SECRET`
   - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`
3. Point domain DNS to VPS IP
4. Configure SSL (Certbot on host or nginx-proxy-companion in Docker)
5. `docker compose up -d --build`
6. `docker compose exec app npx prisma migrate deploy`
7. `docker compose exec app npx prisma db seed` (loads product catalog)
8. First admin: manually set `role = ADMIN` in the DB for the owner's account

---

## 10. Environment Variables

| Variable                 | Description                              |
| ------------------------ | ---------------------------------------- |
| `DATABASE_URL`           | PostgreSQL connection string             |
| `NEXTAUTH_URL`           | Public URL of the app (https://...)      |
| `NEXTAUTH_SECRET`        | Random secret for session signing        |
| `GOOGLE_CLIENT_ID`       | From Google Cloud Console                |
| `GOOGLE_CLIENT_SECRET`   | From Google Cloud Console                |
| `PUPPETEER_EXECUTABLE_PATH` | Path to Chrome in the Docker image    |
