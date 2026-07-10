# RestaurantOS

## Vision
**RestaurantOS is the Operating System for Modern Restaurants.**

A single, intelligent platform that helps restaurant owners run inventory, branches, staff,
operations and business intelligence from one place — designed to expand into a full suite
(POS, Suppliers, POs, Expenses, Payroll, Kitchen Display, QR Menu, Loyalty, Online Ordering,
Delivery, AI Demand Forecasting, Recipe Costing, Financial Analytics) without re-architecting.

## Brand
- Name: **RestaurantOS**
- Mark: **RO** monogram with an emerald accent dot
- Tagline: *The Operating System for Modern Restaurants.*
- Palette: Deep Navy `#0F172A` (primary) · Emerald `#10B981` (accent) · Slate `#F8FAFC` (background)
- Voice: confident, calm, professional — the "Stripe of restaurants".

## Current release: v1.0 Enterprise (Inventory Foundation)

### Delivered modules
1. **Auth & Multi-tenancy** — JWT email/password, bcrypt, owner/manager/staff RBAC, restaurant-scoped data isolation.
2. **Executive Dashboard** — total inventory value hero, live pulse indicator, quick actions, RestaurantOS AI insights card, 7-day inventory trends chart, low-stock alerts, fast/slow moving cards, wastage summary (with cost of waste), branch performance ranking, branch overview, live audit stream.
3. **Inventory** — items, 9 units, cost/selling price, margin, supplier, reorder level, opening stock, archive; auto-computed current stock from movements.
4. **Stock movements** — received / used / damaged / wasted / transferred in/out (cross-branch mirror) / adjustment / closing count.
5. **Branches** — multi-branch with unique BR-XXXXXX codes, cover imagery, per-branch stats.
6. **Team management** — invite managers/staff, branch assignment, owner-only removal.
7. **Categories** — free-form organisation of inventory.
8. **Reports** — 7/30/90-day windows, in/out trend, fastest movers, days-until-stockout, branch comparison (owner-only).
9. **RestaurantOS AI** — Claude Sonnet 4.6 (via emergentintegrations + EMERGENT_LLM_KEY) generates natural-language operations insights on demand.
10. **Notifications** — in-app low-stock alerts, dashboard badge, dedicated screen.
11. **Audit log** — every create/update/delete/movement is recorded (user, branch, meta, timestamp).

### Architecture
- **Backend:** FastAPI + Motor (Mongo). Single-file service today; ready to modularize into
  `auth`, `inventory`, `branches`, `reports`, `ai`. Every route is `/api/*`.
- **Frontend:** Expo Router (file-based). Premium SaaS design system (`src/theme.ts`,
  `src/components/ui.tsx`, `src/components/logo.tsx`).
- **Data model** intentionally future-proofed — items already reference `branch_id` and `restaurant_id`,
  movements are the source of truth for stock, and audit logs give a foundation for compliance.

## Roadmap (future modules)
Each will be a new module bolted onto the same shell (tab or drawer entry) with its own MongoDB
collections and API routers. No changes required to the auth / RBAC / multi-tenant foundation.

- **Point of Sale (POS)** — orders, tickets, payments (Stripe/paystack).
- **Supplier management** — supplier CRUD, contact, lead-time, preferred vendor.
- **Purchase orders** — one-tap reorder from low-stock alerts using days-until-stockout forecast.
- **Expense tracking** — categorised operating expenses per branch.
- **Payroll** — staff schedules and pay periods.
- **Kitchen Display System** — real-time ticket view for the pass.
- **QR Menu & online ordering** — public menu, order intake.
- **Delivery tracking** — courier assignment and status.
- **Customer loyalty** — points, tiers, campaigns.
- **AI demand forecasting** — predictive reorder quantities.
- **Recipe & ingredient costing** — plate cost from linked inventory items.
- **Financial analytics** — P&L, cost-of-goods, gross margin.

## Test credentials
See `/app/memory/test_credentials.md`.
