# RosterIQ — Smart Roster Management System

RosterIQ is a deterministic workforce scheduling, multi-brand allocation, conflict-detection, and operational governance platform built for organizations managing multiple **brands**, **processes**, **employees**, and **pods**.

---

## Technology Stack

- **Framework:** Next.js 16 (App Router) with React 19 & TypeScript
- **Styling & UI:** Tailwind CSS v4 + shadcn/ui (Radix primitives & Lucide icons)
- **Database:** PostgreSQL / Supabase
- **ORM:** Prisma 7 (`prisma7.config.ts` + `@prisma/adapter-pg` + `pg`)
- **Scheduling Engine:** Custom deterministic TypeScript engine (`lib/roster-engine.ts`)
- **Exports:** RFC 4180 CSV (`lib/csv.ts`) & Multi-sheet Excel `.xlsx` via `exceljs` (`lib/excel.ts`)
- **Deployment Target:** Vercel (Next.js App Router) + Supabase (PostgreSQL)

---

## Key Capabilities

- **Organization & Workforce Management:** Full CRUD and lifecycle management for Employees, Brands, Processes, Pods (with Pod Leads), Brand–Process scopes (`DEDICATED` vs `SHARED`), and effective-dated Employee Assignments with `<= 100%` overlapping allocation enforcement.
- **Working Rules & 365-Day Calendars:** Effective-dated operating calendars per Brand–Process (**all 22/22 active scopes configured**) with weekday-specific operating flags, start/end overrides, staffing overrides, overnight shift support, IANA timezone resolution, Sunday/holiday policies, max consecutive workdays, and minimum rest hours between shifts. Explicitly distinguishes missing Working Rules (`CONFIGURATION_MISSING`, `N/A` coverage) from non-operating/closed days.
- **Availability Governance:** Fixed, alternate, and rotational Employee Weekly Off patterns; Company-wide, Brand, and Brand–Process Holidays; Leave requests (including half-day handling); and Comp-Off credit earning, approval, expiry, and usage linkage.
- **Deterministic Monthly & Organization-Wide Scheduling:** Reproducible schedule generation respecting mandatory constraints first, cross-brand/process weekly capacity and allocation percentages, overnight rest windows, and fairness balancing for total shifts and undesirable (weekend/holiday/overnight) shifts.
- **Conflict Detection & Root-Cause Grouping:** 23 conflict classifications across 6 categories (`Configuration`, `Staffing & Coverage`, `Capacity & Allocation`, `Shift Timing & Rest`, `Availability & Leave`, `Assignment & Eligibility`), automatic revalidation on every manual edit, root-cause grouping in the Conflict Center, and strict blocking of publishing when critical conflicts exist.
- **Multi-View Roster Workspace & Editing:** Organization matrix, Monthly Calendar with day-by-day navigation, By Pod, By Brand, By Process, By Employee, and Drafts & Editor (manual date/time edits, reassignment, shift addition/cancellation, and searchable before/after audit history).
- **Phase 7 Change Management:**
  - **Availability Impact Analysis:** Non-destructive before/after analysis identifying affected brands, processes, employees, broken saved shifts, and coverage gaps.
  - **Backup Employee Suggestions:** Ranked replacement candidates scored by role, capacity headroom, workload fairness, and constraint eligibility with explicit eligibility/blocking explanations.
  - **Controlled Roster Regeneration:** Preview diff (preserved vs added vs cancelled shifts, manual override protection) requiring explicit confirmation (`confirmRegeneration: true`) before applying, recording every change in `RosterChangeLog`.
  - **Review & Approval Workflow:** Draft -> Under Review -> Reviewer Approval / Return to Draft -> Published -> Archived governance with audit logging (see Known Limitations regarding RBAC authentication).
- **Reports, Charts & Exports:** Dashboard coverage/workload/conflict charts, Monthly Coverage, Employee Workload, Conflict, and Brand & Process reports with synchronized `.csv` and `.xlsx` exports.
- **What-If Simulator:** Non-destructive in-memory simulation for employee unavailability, leave spikes, assignment changes, and staffing requirement changes.

---

## Project Architecture

```text
├── app/
│   ├── api/                 # RESTful Route Handlers (management, governance, rosters, change-management, reports/export, simulator, dashboard)
│   └── ...                  # App Router pages (/, /employees, /brands, /processes, /pods, /assignments, /working-rules, /weekly-offs, /leaves, /rosters, /conflicts, /simulator, /reports)
├── components/              # Shared UI primitives (shadcn/ui), AppShell, feedback banners & dialogs
├── features/                # Domain-grouped client workspaces (rosters, working-rules, conflicts, simulator, reports, dashboard, etc.)
├── lib/
│   ├── roster-engine.ts     # Core deterministic scheduling, fairness, candidate evaluation, and conflict engine
│   ├── roster-analytics.ts  # Cross-scope operational snapshot & root-cause conflict grouping
│   ├── backup-suggestions.ts# Ranked backup candidate evaluation & scoring
│   ├── reports.ts           # Report builders & CSV serializers
│   ├── excel.ts             # Multi-sheet .xlsx workbook generators (exceljs)
│   ├── csv.ts               # Formula-injection-safe RFC 4180 CSV serializer
│   ├── roster-lifecycle.ts  # Draft/Review/Publish/Archive state guards
│   ├── prisma.ts            # Prisma 7 @prisma/adapter-pg singleton
│   └── validators/          # Input & domain payload validators
├── services/                # Transactional PostgreSQL orchestration & audit logging
├── prisma/
│   ├── schema.prisma        # PostgreSQL relational schema (14 models, 11 enums)
│   ├── migrations/          # Versioned SQL migrations
│   └── seed.ts              # Idempotent reference dataset seed
├── tests/                   # Isolated Node test suites (node:test via tsx)
├── prisma7.config.ts        # Prisma 7 CLI config (uses DIRECT_URL for migrations)
└── SUBMISSION.md            # Assessment technical overview, algorithms & 3–5 min demo script
```

---

## DataStraw Assessment Questions & Design Answers

### 1. System Architecture
RosterIQ separates concerns across four layers:
- **Presentation (`app/`, `features/`, `components/`):** Next.js 16 App Router pages load initial state via client/API workspaces (`AppShell`, domain workspaces for Rosters, Working Rules, Conflicts, Simulator, Reports, and Dashboard) with URL-synced views, error/loading/empty states, and confirmation dialogs.
- **API Route Handlers (`app/api/**`):** Thin REST endpoints validate payloads, invoke domain services, and return uniform HTTP status codes and `fieldErrors` via `ServiceError`.
- **Transactional Domain Services (`services/*.service.ts`):** Orchestrate PostgreSQL reads/writes inside Prisma transactions, enforce cross-entity business invariants, prevent silent mutation on GET requests, and write `RosterChangeLog` before/after audit records.
- **Pure Scheduling & Analytics Engine (`lib/roster-engine.ts`, `lib/roster-analytics.ts`, `lib/backup-suggestions.ts`, `lib/reports.ts`, `lib/excel.ts`):** Stateless TypeScript logic that computes day contexts, deterministic rosters, conflict lists, impact diffs, backup rankings, and synchronized CSV/Excel reports without side effects.

### 2. Database Relationships
Defined in `prisma/schema.prisma` (14 models, 11 enums) with `onDelete: Restrict` protecting historical audit references:
- **Organization Hierarchy:** `Pod` 1 ↔ N `Employee` (`members`), plus `lead` (`Employee` 1 ↔ N `Pod`).
- **Operational Scopes:** `Brand` 1 ↔ N `BrandProcess` and `Process` 1 ↔ N `BrandProcess` with `@@unique([brandId, processId])`, capturing `staffingMode` (`DEDICATED` vs `SHARED`), `timezone`, `minHeadcount`, and `maxHeadcount`.
- **Staffing Assignments:** `EmployeeAssignment` links `Employee` ↔ `BrandProcess` with `role` (`PRIMARY`, `SECONDARY`, `BACKUP`), `status` (`ACTIVE`, `PAUSED`, `ENDED`), `allocationPercentage` (1–100%), and `effectiveFrom`/`effectiveTo`.
- **Calendars & Governance:** `WorkingRule` belongs to `BrandProcess` and owns 7 `WorkingRuleOperatingDay` rows (`MONDAY`–`SUNDAY`). `Holiday` scopes to `COMPANY_WIDE`, `BRAND`, or `BRAND_PROCESS`. `WeeklyOffPattern` belongs to `Employee` and owns `WeeklyOffPatternDay` cycle entries. `LeaveRequest` belongs to `Employee` and optionally links 1:1 to a `CompOff` credit (`usedLeaveRequestId`).
- **Rosters & Audit:** `Roster` versions `(year, month, version)` per `scopeBrandProcessId` through `DRAFT -> UNDER_REVIEW -> PUBLISHED -> ARCHIVED`. `RosterEntry` stores scheduled shifts and markers (`WEEKLY_OFF`, `HOLIDAY`, `LEAVE`, `COMP_OFF`, `CANCELLED`) with `isOverride` and historical name snapshots. `RosterChangeLog` tracks `actorId`, `actorName`, `changeType`, `fieldChanged`, `previousValue`, `updatedValue`, `reason`, and `changedAt`.

### 3. Scheduling Algorithm
`generateMonthlyRoster` and `generateOrganizationMonthlyRoster` (`lib/roster-engine.ts`) run deterministically:
1. **Calendar & Window Resolution (`buildDayContexts`):** For every day of the requested month, validates IANA timezone and active scope flags, selects the unique active `WorkingRule`, resolves `Holiday` precedence and Sunday/holiday toggles, applies weekday-specific overrides, and converts local windows (including overnight shifts) to UTC.
2. **Hard Constraint Filtering (`candidateFailure`):** Filters assigned candidates by active status, employment dates, active assignment dates, approved leaves/comp-offs (validating linked `USED` comp-off credits), fixed/alternate/rotational weekly offs, cross-scope overlapping shifts (`intervalsOverlap`), `minRestHoursBetweenShift`, per-scope weekly allocation cap (`weeklyCapacityHours * allocationPercentage / 100`), total weekly capacity across all brands/processes, and `maxConsecutiveWorkDays`.
3. **Fairness & Deterministic Tie-Breaking:** Sorts eligible candidates by prior undesirable-shift load (weekends/holidays/overnight) normalized by effective capacity, overall monthly utilization ratio, total scheduled days, assignment role (`PRIMARY < SECONDARY < BACKUP`), and `employee.id`.
4. **Cross-Scope Daily Coordination:** `generateOrganizationMonthlyRoster` iterates day 1..N while rotating scope priority daily so shared employees are balanced across scopes rather than consumed exclusively by alphabetically earlier brands.

### 4. Mandatory Constraints vs. Preferences
- **Mandatory Constraints (Hard Rules — never bypassed automatically, block `PUBLISHED` transition if violated in `analyzeRosterEntries`):** Active employee & active scope/rule, valid assignment & allocation limit (`<= 100%` overlap and weekly allocated hours), total weekly capacity hours, no overlapping shifts across all active/published rosters, `minRestHoursBetweenShift`, `maxConsecutiveWorkDays`, approved `LEAVE` / valid `COMP_OFF`, `WEEKLY_OFF`, closed `HOLIDAY` / non-operating day, shift timing within rule window & minimum `dailyWorkingHours`, and required `minStaffing` / `maxStaffing`.
- **Preferences / Soft Ranking Criteria (Applied only among constraint-eligible candidates):** Fair rotation of undesirable shifts (weekends/holidays/overnight), balanced monthly utilization ratio against effective capacity, `PRIMARY -> SECONDARY -> BACKUP` role priority, backup candidate cross-process familiarity, and deterministic ID tie-breaking.

### 5. Dedicated vs. Shared Brand Handling
- **`DEDICATED` Scopes (8 brands, 16 scopes):** Designed for dedicated specialist ownership per process (`maxHeadcount=1` on Cobalt, Drift, Ember, Fjord, Helios, Kestrel, Lumen; `maxHeadcount=2` on Aether Retail to allow primary + secondary coverage without reducing staffing requirements). Schedules within the same dedicated brand are staggered across non-overlapping days/processes so an employee split 50%/50% or 60%/40% fulfills both processes without same-day overlaps or rest violations.
- **`SHARED` Scopes (2 brands — Meridian Banking and Vertex Commerce — 6 scopes):** Cross-trained employees (`EMP-013` Claire Dubois, `EMP-014` Rohan Kulkarni, `EMP-015` Maya Chen, `EMP-016` Victor Santos, `EMP-017` Ananya Verma) hold split percentages totaling up to 100% across brands/processes. Both the single-scope loader (`isExternalRosterEntry`) and organization coordinator (`generateOrganizationMonthlyRoster`) evaluate external scheduled shifts across all non-archived rosters so shared specialists never double-book or exceed total weekly capacity.

### 6. Employee Unavailability Handling
- **Weekly Offs:** Supports `FIXED`, `ALTERNATE`, and `ROTATIONAL` multi-week cycle patterns (`cycleWeeks` + `weekNumberInCycle` + `dayOfWeek`).
- **Holidays:** `COMPANY_WIDE`, `BRAND`, and `BRAND_PROCESS` holidays; respected when `isMandatoryOff` is true or `WorkingRule.operatesOnPublicHolidays` is false.
- **Leave & Comp-Off:** Approved `LeaveRequest` entries block conflicting shifts (half-day requests conservatively withhold the full shift with an explanatory marker note because sub-shift AM/PM leave times are not modeled); `COMP_OFF` requests must link to an eligible/approved/used `CompOff` credit within validity.
- **Proactive Impact & Replacement:** `/simulator` (**Availability Impact Analysis & Backups**) calls `POST /api/change-management/impact` to preview affected brands, processes, broken saved shifts, before/after coverage, and ranked backups before committing a change.

### 7. Conflict Resolution
- **Detection & Classification:** `analyzeRosterEntries` flags 23 conflict types across 6 categories split into `CRITICAL` (blocks publishing), `WARNING`, and `INFO`.
- **Root-Cause Grouping:** `groupOperationalConflicts` (`lib/roster-analytics.ts`) collapses repeated daily occurrences (such as multi-day shortages or missing-rule ranges) into actionable root-cause groups in `/conflicts`.
- **Resolution Workflow:** Conflicts are resolved legitimately through (a) configuring valid Working Rules and assignments (as done for Aether Retail with `EMP-031` and `EMP-024`), (b) **Suggest Backup** (`/api/rosters/[id]/backup-suggestions`) ranking eligible replacements with capacity headroom, (c) manual shift edits/reassignment/addition/cancellation in **Drafts & Editor** (each auto-revalidating in-transaction), or (d) previewed **Controlled Regeneration** (`confirmRegeneration: true`). Never reduces `minStaffing` artificially.

### 8. Sample Business Assumptions (All 22 Scopes & Aether Retail)
- **Working Rules (22 / 22 Configured):**
  - *Aether Retail (America/New_York):* Customer Support & Quality Assurance retain their existing Mon–Fri rules (`09:00–17:00`, Tue `09:00–15:00`, Sundays & public holidays off, `minStaffing=1`, `dailyWorkingHours=8h`/`6h` = `38h/wk` each).
  - *Aether Retail Shortage Resolution:* Previously only `EMP-005 Priya Nair` (50% CS + 50% QA = `20h/wk` per scope) covered `38h/wk` demand per scope under `maxHeadcount=1`, capping coverage at 40% (`8/20` days). Resolved without relaxing `minStaffing=1` by raising `BrandProcess.maxHeadcount` to `2` on both Aether scopes and assigning existing reserve specialists `EMP-031 Ishita Chatterjee` (Customer Care Associate, 75% `SECONDARY` -> CS) and `EMP-024 Nikhil Joshi` (Quality Assurance Analyst, 75% `SECONDARY` -> QA), providing `50h/wk` combined capacity per process.
  - *Remaining Dedicated Brands (14 scopes across Cobalt, Drift, Ember, Fjord, Helios, Kestrel, Lumen):* Process pairs within each brand operate staggered non-overlapping weekday schedules matched to their specialist's `50%/50%` or `60%/40%` weekly hours, preventing `minRestHoursBetweenShift=11` violations while demonstrating **Sundays + Public Holidays Off** (e.g., Cobalt, Fjord, Helios Compliance), **Sundays Off / Public Holidays Open** (e.g., Drift Data Entry, Ember CS, Helios Data Entry, Lumen CS), and **Public Holidays Off / Sundays Open** (Kestrel Data Entry).
  - *Shared Brands (6 scopes across Meridian Banking and Vertex Commerce):* Include **365-Day Operations** (`operatesOnSundays=true`, `operatesOnPublicHolidays=true`, Mon–Sun `09:00–15:00` 6h/day) on `Meridian Banking — Customer Support` and `Vertex Commerce — Customer Support`, alongside distinct weekday cadence rules for Claims, Compliance, Reporting (Wed 6h matching `EMP-015 Maya Chen`'s 25% of 24h capacity), and Sales Operations (Mon/Tue/Thu covered by `EMP-017 Ananya Verma`, `EMP-016 Victor Santos`, and reserve `EMP-021 Tessa Van Berg`). Single-day shared contention gaps on `Meridian Banking — Compliance` (`2027-01-28`), `Meridian Banking — Customer Support` (`2027-01-26`), and `Vertex Commerce — Sales Operations` (`2027-01-05`) were resolved legitimately using existing Pod reserves (`EMP-018 David Kowalski` 25% `BACKUP` with `maxHeadcount=3`, `EMP-033 Fatima Zahra` 100% of 20h `BACKUP`, and `EMP-021 Tessa Van Berg` 25% `BACKUP`), bringing organization-wide Jan 2027 simulated coverage to **314/314 (100%, 0 critical conflicts)**.

### Known Limitations
1. **No Role-Based Authentication (RBAC):** User login, sessions, and RBAC are intentionally outside the current assessment scope. Approval/return/publish/leave actions accept an explicit active employee selector (`actorId` / `reviewedById`) written to `RosterChangeLog`; this does **not** enforce authenticated authorization and requires NextAuth/Supabase Auth + RBAC middleware before production deployment.
2. **Half-Day Leaves / Weekly Offs:** Conservatively withhold the full shift with an explanatory note because sub-day shift split windows are not modeled.
3. **Single-Organization Tenancy:** Assumes one operational organization per database instance.

---

## Local Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

`postinstall` automatically runs `prisma generate` to emit the typed client into `generated/prisma/`.

### 2. Configure Environment Variables

Copy `.env.example` to `.env` and set your PostgreSQL / Supabase credentials (never commit `.env`):

```bash
cp .env.example .env
```

- `DATABASE_URL`: Pooled runtime connection string (Supabase Transaction Pooler, port `6543`, `?pgbouncer=true`).
- `DIRECT_URL`: Direct PostgreSQL connection string (port `5432`) used by Prisma 7 CLI migrations in `prisma7.config.ts`.

### 3. Database Migration & Sample Seed

For a fresh database:

```bash
npx prisma validate --config=prisma7.config.ts
npx prisma migrate deploy --config=prisma7.config.ts
npm run db:seed
```

> **Note:** Do **not** run `db:seed` or destructive resets against a database with live operational drafts.

### 4. Run Locally

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

---

## Verification & Testing

All automated tests run against isolated in-memory/synthetic fixtures and never write to live database drafts:

```bash
npx prisma validate --config=prisma7.config.ts
npm run typecheck
npm run lint
npm test
npm run build
```

Individual test suites:
- `npm run test:governance` — Date, leave, weekly-off, holiday, and Comp-Off validators
- `npm run test:governance-api` — Governance API route validation checks
- `npm run test:roster` — Deterministic engine, overnight timezone shifts, cross-process capacity, lifecycle guards
- `npm run test:phase6` — Multi-view aggregation, root-cause grouping, N/A coverage, CSV reports, What-If simulator
- `npm run test:phase7-10` — Employee/assignment/working-rule validators, fairness, backup ranking, impact analysis, controlled regeneration diffing, audit serialization, and `.xlsx` workbook verification

---

## Deployment (Vercel + Supabase)

1. Provision a **Supabase PostgreSQL** project and obtain both the **Transaction Pooler** (`DATABASE_URL`, port `6543`) and **Direct Connection** (`DIRECT_URL`, port `5432`) strings.
2. Apply migrations to Supabase from your CI or local terminal:
   ```bash
   npx prisma migrate deploy --config=prisma7.config.ts
   ```
3. Configure `DATABASE_URL` and `DIRECT_URL` in Vercel Project Environment Variables (Production & Preview).
4. Vercel runs `npm install` (triggering `postinstall` -> `prisma generate`) and `npm run build` (`prisma generate && next build --webpack`).
5. Ensure `.env` is excluded via `.gitignore` before pushing to GitHub.
