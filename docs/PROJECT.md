# Blacksmith Store Management System — Project Overview

> Internal management tool for the Blacksmith RedM store. Tracks inventory, calculates orders, manages staff, and generates period-accurate order sheets.

---

## 1. Purpose

A lightweight, self-hosted web application that gives Blacksmith store staff and managers a single place to:

- Calculate customer orders with automatic discount application
- Track stock/inventory in real time
- Export styled order sheets for handing to buyers
- Manage products, prices, and users without touching the codebase

---

## 2. Hosting & Infrastructure

| Concern         | Decision                                      |
| --------------- | --------------------------------------------- |
| Server          | Ubuntu VPS — Hostinger                        |
| Deployment      | Docker Compose (all services containerized)   |
| Reverse Proxy   | Nginx (inside Docker, handles HTTPS)          |
| Database        | PostgreSQL (containerized)                    |
| Persistence     | Docker named volumes for DB and uploaded data |

The entire stack runs with a single `docker compose up -d` after initial configuration.

---

## 3. Authentication & Roles

Authentication is a first-class concern because employees need access in addition to managers and admins.

### 3.1 Login Methods
- **Google OAuth 2.0** — primary login method; users sign in with their Google account
- **Email + Password** — fallback for accounts without Google (managed by an admin)

### 3.2 Roles

| Role      | Description                                                            |
| --------- | ---------------------------------------------------------------------- |
| `admin`   | Full system access. Manages products, prices, users, and roles.        |
| `manager` | Can approve discounts above 15%, manage orders, set prices for unlisted items. |
| `employee` | Can create order calculations, update inventory, export order sheets. |

Role assignment is done through the Admin Panel. A newly registered user has no role until an admin grants one.

---

## 4. Feature Modules

### 4.1 Order Calculator
The core daily-use feature. Employees build an order by selecting items and quantities; the system calculates totals automatically.

**Outputs per order:**
- Subtotal (no discounts)
- Applicable discount type and percentage
- Final total after discount

**Discount logic applied (from Business Rules):**

| Discount Type    | Rule                                                                 |
| ---------------- | -------------------------------------------------------------------- |
| Bulk             | $50–$99 → 5% / $100–$199 → 10% / $200+ → 15%                       |
| Loyalty          | Up to 10% at employee discretion                                     |
| BYOM             | Deduct material value; charge $1.00/item labor minimum               |
| Bulk vs Loyalty  | Apply whichever is higher — do not stack                             |
| Above 15%        | Requires manager role to approve                                     |
| Kit Bundle       | 10% off vs buying parts separately (pre-applied in product catalog)  |

**Repair orders:**
- Labor fee by category + materials at Our Price
- Discounts apply only to the materials portion (not labor)
- BYOM: labor only

**Deposit alert:**
- Orders over $50 automatically display a "50% deposit required" notice

### 4.2 Inventory System
Tracks quantities for all products in the catalog.

- Initial stock for all items: **0**
- Employees can add stock (restock) from the inventory page
- Inventory is decremented when an order is marked as fulfilled
- Low-stock visual indicator (configurable threshold per product)
- Managers can manually adjust quantities with a reason note

### 4.3 Admin Panel
Everything that would otherwise require a code change lives here.

**Product Management:**
- Add / edit / archive products
- Set category (General, Tools, Hardware, Gunsmith, Kits, Metal Bars)
- Set Our Price and Default Price
- Mark items as kit bundles (kit discount applied automatically)
- Enable/disable items from appearing in the order calculator

**User Management:**
- View all registered users
- Assign or revoke roles (`employee`, `manager`, `admin`)
- Disable accounts

**Discount & Rule Settings:**
- Adjust bulk discount thresholds and percentages
- Toggle which discount types are available
- Set deposit threshold (default $50)

### 4.4 Order Sheet Export
Generates a styled document for handing to the buyer.

- **Formats:** PDF and PNG
- **Style:** 1904-era aesthetic implemented in code — aged parchment background, western serif/handwritten typography, stamped/ink visual effects
- **Font:** Western period-appropriate typeface applied via CSS (e.g. Rye, Special Elite, or similar Google Fonts)
- **Contents:** Store name, date, itemized list, subtotals, discount applied, final total, deposit amount (if applicable)

### 4.5 Order History
Log of past orders with status tracking.

- Statuses: `pending`, `in_progress`, `completed`, `cancelled`
- Link orders to the customer name (free-text field, not a user account)
- Orders over $50 show deposit status (`paid` / `unpaid`)
- Managers can create or close business/standing orders

---

## 5. UI / Visual Design

The interface must feel like it belongs in the world of Red Dead Redemption.

| Element        | Direction                                                              |
| -------------- | ---------------------------------------------------------------------- |
| Color palette  | Aged wood browns, parchment off-whites, dark leather, rust accents     |
| Typography     | Western handwritten / typewriter font for headings and order sheets    |
| UI chrome      | Worn textures, weathered borders, aged paper backgrounds               |
| Buttons        | Stamped or embossed look, leather-like                                 |
| Icons          | Period-appropriate glyphs (anvils, horseshoes, stamps, etc.)           |

All functional UI (forms, tables, dashboards) maintains the theme while staying readable and practical for daily use.

---

## 6. Non-Functional Requirements

- **Simple & modular** — features are independent; disabling one does not break others
- **Mobile-accessible** — usable from a phone during a shift (responsive layout)
- **No external dependencies at runtime** — fully self-contained in Docker; no SaaS required beyond Google OAuth
- **Audit trail** — price changes and role changes are logged with timestamp and actor

---

## 7. Reference Documents

| Document                        | Purpose                                          |
| ------------------------------- | ------------------------------------------------ |
| [BS - Rules.md](BS%20-%20Rules.md) | Business rules, discount logic, conduct policy |
| [BS - Prices.md](BS%20-%20Prices.md) | Full product price list (Our Price / Default) |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Tech stack, service layout, data models       |
