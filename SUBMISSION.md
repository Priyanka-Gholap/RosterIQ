# RosterIQ — DataStraw Internship Assessment Submission Guide

## 1. Project Overview

**RosterIQ** is a full-stack Smart Roster Management System designed for multi-brand operations teams. An organization operates across **Brands** (clients/accounts) and **Processes** (functional workflows such as Customer Support, Claims Processing, Quality Assurance, Sales Operations, Data Entry, Compliance, and Reporting), organized operationally into **Pods** and staffed by **Employees** under explicit effective-dated **Assignments**.

RosterIQ enforces deterministic scheduling rules, prevents cross-brand over-allocation and overlapping shifts, detects and groups operational conflicts, supports impact analysis and backup recommendations when availability changes, and maintains a complete before/after audit trail from draft generation to publication.

---

## 2. Technical Architecture

| Layer | Technology | Responsibility |
| --- | --- | --- |
| **UI & Routing** | Next.js 16 App Router, React 19, TypeScript | Server/Client split workspaces, responsive layout (`AppShell`), filterable tables, calendars, and dialogs |
| **Design System** | Tailwind CSS v4, shadcn/ui, Radix UI, Lucide | Accessible components, status badges, confirmation dialogs, loading/empty/error states |
| **API Layer** | Next.js Route Handlers (`app/api/**`) | JSON REST endpoints with strict payload validation and structured error responses (`ServiceError`, HTTP status codes, `fieldErrors`) |
| **Domain Services** | `services/*.service.ts` | Serializable Prisma transactions, cross-table integrity checks, lifecycle transitions, audit logging |
| **Scheduling Engine** | `lib/roster-engine.ts`, `lib/roster-analytics.ts`, `lib/backup-suggestions.ts` | Pure deterministic TypeScript engine for schedule generation, constraint checking, fairness scoring, backup ranking, and root-cause grouping |
| **Reporting & Export** | `lib/reports.ts`, `lib/csv.ts`, `lib/excel.ts` | Consistent report computation, formula-injection-safe RFC 4180 CSV, and styled multi-sheet `.xlsx` workbooks (`exceljs`) |
| **Persistence** | Prisma 7 + `@prisma/adapter-pg` + PostgreSQL / Supabase | Pooled runtime access (`DATABASE_URL` port 6543) and direct schema migrations (`DIRECT_URL` port 5432) |

---

## 3. Database Relationship Explanation

The PostgreSQL schema (`prisma/schema.prisma`) models the organization cleanly with foreign-key protection (`onDelete: Restrict` on historical roster links so audit history is never orphaned):

- **Organization & Workforce:**
  - `Pod` 1 ↔ N `Employee` (`members`), plus optional `lead` (`Employee` 1 ↔ N `Pod`).
  - `Brand` 1 ↔ N `BrandProcess` and `Process` 1 ↔ N `BrandProcess` with `@@unique([brandId, processId])`. Each `BrandProcess` stores `staffingMode` (`DEDICATED` or `SHARED`), `timezone`, `minHeadcount`, and `maxHeadcount`.
  - `EmployeeAssignment` links `Employee` ↔ `BrandProcess` with `role` (`PRIMARY`, `SECONDARY`, `BACKUP`), `status` (`ACTIVE`, `PAUSED`, `ENDED`), `allocationPercentage` (1–100%), and `effectiveFrom`/`effectiveTo` dates. An employee may hold multiple assignments across brands/processes provided overlapping active allocations total ≤ 100%.
- **Calendars & Availability:**
  - `WorkingRule` belongs to `BrandProcess` (effective-dated, no overlapping active rules per scope) and owns 7 `WorkingRuleOperatingDay` rows (`MONDAY`–`SUNDAY`) supporting weekday-specific `isOperating`, `minStaffingOverride`, and `workStartTimeOverride`/`workEndTimeOverride`.
  - `Holiday` supports `COMPANY_WIDE`, `BRAND`, and `BRAND_PROCESS` scopes with `isMandatoryOff`.
  - `WeeklyOffPattern` belongs to `Employee` (`FIXED`, `ALTERNATE`, `ROTATIONAL` with `cycleWeeks`) and owns `WeeklyOffPatternDay` entries.
  - `LeaveRequest` belongs to `Employee` and optionally links 1:1 to a `CompOff` credit (`usedLeaveRequestId`).
- **Rosters & Audit Trail:**
  - `Roster` is scoped to `(year, month, version)` and `scopeBrandProcessId`, tracking `status` (`DRAFT`, `UNDER_REVIEW`, `PUBLISHED`, `ARCHIVED`), `approvedById`, `approvedAt`, `publishedById`, and `publishedAt`.
  - `RosterEntry` stores individual shift or availability marker rows (`SCHEDULED`, `WEEKLY_OFF`, `HOLIDAY`, `LEAVE`, `COMP_OFF`, `CANCELLED`), `isOverride`, and historical name snapshots (`employeeNameSnapshot`, `brandNameSnapshot`, `processNameSnapshot`).
  - `RosterChangeLog` records every creation, manual edit, reassignment, cancellation, controlled regeneration, approval, and status transition with `actorId`, `actorName`, `changeType`, `fieldChanged`, `previousValue` (JSON), `updatedValue` (JSON), `reason`, and `changedAt`.

---

## 4. Scheduling Algorithm Explanation

Implemented in `lib/roster-engine.ts`:

1. **Day Context Construction (`buildDayContexts`):**
   - Iterates every calendar day of `(year, month)`.
   - Verifies IANA timezone validity and active Brand / Process / BrandProcess flags.
   - Matches exactly one active `WorkingRule` effective on that date (0 rules → `CONFIGURATION_MISSING` + `MISSING_WORKING_RULE`; >1 rule → `AMBIGUOUS_WORKING_RULE`).
   - Resolves `Holiday` precedence (`COMPANY_WIDE`, `BRAND`, `BRAND_PROCESS`) and `operatesOnPublicHolidays` / `isMandatoryOff` to separate `HOLIDAY` from `CLOSED` non-operating days.
   - Converts local operating windows (including weekday overrides and `crossesMidnight` overnight shifts) to UTC instants via `localDateTimeToUtc`.
2. **Candidate Filtering & Mandatory Constraint Enforcement (`candidateFailure`):**
   - Requires `employee.isActive`, employment within `joiningDate`..`exitDate`, and a single active `EmployeeAssignment` effective on that date.
   - Records `LEAVE`, `COMP_OFF` (validating linked `USED` credit), `WEEKLY_OFF` (fixed/alternate/rotational cycle week math), and `HOLIDAY` markers.
   - Checks across **all active rosters** (`existingEntries` + current entries) for:
     - Overlapping shifts (`intervalsOverlap`)
     - Minimum rest hours between shifts (`minRestHoursBetweenShift`)
     - Weekly allocation limit (`weeklyCapacityHours * allocationPercentage / 100`)
     - Total weekly capacity across all brands/processes (`weeklyCapacityHours`)
     - Maximum consecutive working days (`maxConsecutiveWorkDays`)
3. **Fairness & Deterministic Tie-Breaking:**
   - On undesirable days (weekends, holidays, or overnight shifts), eligible candidates are first balanced by prior undesirable shift ratio (`monthUndesirableShifts / effectiveCapacity`), then by overall monthly hours ratio (`monthShiftHours / effectiveCapacity`), total scheduled days, assignment role priority (`PRIMARY` < `SECONDARY` < `BACKUP`), and `employee.id` for strict determinism.
4. **Organization-Wide Coordination (`generateOrganizationMonthlyRoster`):**
   - Schedules all active Brand–Process scopes day-by-day across the month, rotating scope order daily so shared cross-brand employees are distributed fairly rather than exhausted by the first alphabetical scope, while passing newly scheduled shifts immediately into later scopes' capacity/overlap checks.

---

## 5. Conflict Detection Explanation

Implemented in `analyzeRosterEntries` (`lib/roster-engine.ts`) and `groupOperationalConflicts` (`lib/roster-analytics.ts`):

- **Severities:** `CRITICAL` (blocks publishing), `WARNING`, and `INFO`.
- **23 Specific Types Across 6 Categories:**
  - *Configuration:* `MISSING_WORKING_RULE`, `AMBIGUOUS_WORKING_RULE`, `INVALID_WORKING_DAY`, `INVALID_SHIFT_TIMING`, `INVALID_TIMEZONE`, `INACTIVE_BRAND_PROCESS`
  - *Staffing & Coverage:* `INSUFFICIENT_ASSIGNED_HEADCOUNT`, `EXCESS_ASSIGNED_HEADCOUNT`, `STAFFING_SHORTAGE`, `MAX_STAFFING_EXCEEDED`
  - *Capacity & Allocation:* `EMPLOYEE_ALLOCATION_LIMIT`, `EMPLOYEE_CAPACITY_LIMIT`, `MAX_CONSECUTIVE_DAYS`
  - *Shift Timing & Rest:* `EMPLOYEE_OVERLAPPING_SHIFT`, `PUBLISHED_ROSTER_CONFLICT`, `MINIMUM_REST_VIOLATION`
  - *Availability & Leave:* `APPROVED_LEAVE_CONFLICT`, `WEEKLY_OFF_CONFLICT`, `HOLIDAY_CONFLICT`, `COMPOFF_USAGE_INVALID`
  - *Assignment & Eligibility:* `EMPLOYEE_INACTIVE`, `INVALID_ASSIGNMENT`, `DUPLICATE_EMPLOYEE_ASSIGNMENT`
- **Live Revalidation & Grouping:** Every manual edit, reassignment, addition, or cancellation runs inside a serializable transaction and returns freshly analyzed conflicts. In the Conflict Center and Reports, repeated daily occurrences (such as 31 `MISSING_WORKING_RULE` days or multi-day `STAFFING_SHORTAGE`) are collapsed into root-cause groups with occurrence counts and date ranges while keeping all raw daily rows inspectable.

---

## 6. Key Features Checklist

- 36 employees, 10 brands (8 dedicated, 2 shared), 7 processes, 4 pods, 22 Brand–Process scopes (22/22 Working Rules configured), 34 active employee assignments (including Aether Retail secondary reserve assignments and Pod-aligned shared backup assignments).
- Working Rules & 365-day calendar workflow supporting 365-day operations, Sundays off, public holidays off, Sundays + public holidays off, and unconfigured-scope indicators (`/working-rules`).
- Weekly offs (fixed/alternate/rotational), holidays (3 scopes), leave requests, and Comp-Off credit lifecycle.
- Deterministic single-scope and organization-wide roster generation.
- Six operational views (Organization, Calendar, Pod, Brand, Process, Employee) + Drafts & Editor.
- Conflict Center with root-cause grouping, filters, one-click revalidation, and Backup Employee Suggestions.
- Phase 7 Change Management: Availability Impact Analysis, Ranked Backup Suggestions, Controlled Regeneration Preview & Apply, Fairness balancing, Reviewer Approval/Return-to-Draft workflow, and searchable Audit History.
- Operational Dashboard charts, Reports workspace, RFC 4180 CSV exports, and multi-sheet `.xlsx` Excel exports.
- Non-destructive What-If Simulator.

---

## 7. Business Assumptions & Known Limitations

### Business Assumptions
1. **All 22/22 Scopes Configured:** All 22 active Brand–Process scopes have documented Working Rules configured effective `2026-12-15`. Dedicated brand pairs (Cobalt Health, Drift Logistics, Ember Travel, Fjord Fintech, Helios Energy, Kestrel Media, Lumen Telecom) run non-overlapping weekday schedules matching their specialists' `50%/50%` or `60%/40%` allocations to prevent same-day rest violations while covering Sundays-off, public-holidays-off, Sundays+holidays-off, and holiday-open operating calendars. Shared Customer Support desks (`Meridian Banking` and `Vertex Commerce`) operate on **365-day** (`Sundays + holidays open`) schedules. Any scope left unconfigured in future periods reports `N/A` coverage rather than `100%`.
2. **Aether Retail & Shared Shortage Resolution:** Both `Aether Retail — Customer Support` and `Aether Retail — Quality Assurance` retain `minStaffing=1` (`38h/wk` per process). Previously `EMP-005 Priya Nair` (50% CS + 50% QA = `20h/wk` per scope) covered only `8/20` operating days (`40%`) under `maxHeadcount=1`; resolved legitimately by raising `maxHeadcount` to `2` and adding reserve specialists `EMP-031 Ishita Chatterjee` (`75% SECONDARY` -> CS) and `EMP-024 Nikhil Joshi` (`75% SECONDARY` -> QA). Additionally, single-day shared contention shortages on `Meridian Banking — Compliance` (Thu Jan 28), `Meridian Banking — Customer Support` (Tue Jan 26), and `Vertex Commerce — Sales Operations` (Tue Jan 5) were resolved using Pod-aligned reserves (`EMP-018 David Kowalski` 25% `BACKUP` with `maxHeadcount=3`, `EMP-033 Fatima Zahra` 100% of 20h `BACKUP`, and `EMP-021 Tessa Van Berg` 25% `BACKUP`), achieving **314/314 (100%)** coverage with `0` critical conflicts in organization-wide simulation.
3. **Half-Day Leaves & Half-Day Weekly Offs:** Because shift start/end sub-windows (AM vs PM) are not modeled separately on `LeaveRequest` / `WeeklyOffPatternDay`, a half-day leave or half-day weekly off conservatively withholds the full shift and records an explanatory note on the roster marker.
4. **Shift Time Edits:** Manual shift schedule edits must stay within the active Working Rule window for that date and satisfy at least the configured `dailyWorkingHours`.

### Known Limitations
1. **Absence of Role-Based Authentication (RBAC):** RosterIQ does not implement user login, sessions, or role-based access control in this assessment scope. Reviewer sign-off (`Approve for Publish`, `Return to Draft`, `Publish`) and leave/comp-off approvals record an explicit active employee selector (`actorId` / `reviewedById` / `approvedById`) into the database audit trail rather than reading an authenticated session user. Adding NextAuth/Supabase Auth + RBAC middleware is the recommended next step for production hardening.
2. **Manual Regeneration & Read Safety:** Ordinary GET requests (`/api/rosters`, `/api/rosters/overview`, `/api/rosters/[id]`, `/api/dashboard`) are strictly read-only and never mutate drafts. Regeneration is only triggered via explicit preview + confirmation (`POST /api/rosters/[id]/regenerate` with `confirmRegeneration: true`). *(Note: An earlier regeneration in `Aether Retail — Customer Support` occurred at `2026-12-16T15:52:59Z` with reason `"Generated shift was superseded by an explicit draft regeneration."` from an earlier user/test action; controlled regeneration now requires an explicit preview and `confirmRegeneration: true` guard.)*

---

## 8. Setup Guide

1. `npm install`
2. Copy `.env.example` to `.env` and populate `DATABASE_URL` and `DIRECT_URL`.
3. Run `npx prisma validate --config=prisma7.config.ts` and `npx prisma migrate deploy --config=prisma7.config.ts` (if targeting a fresh database).
4. Run `npm run dev` and open `http://localhost:3000`.
5. Run `npm test`, `npm run typecheck`, `npm run lint`, and `npm run build` to verify locally.

---

## 9. 3–5 Minute Demo Script

1. **Organization Setup (~30s):** Open `/` (Dashboard) to show live coverage KPIs, brand coverage bars, pod workload chart, and status cards. Navigate to `/brands`, `/processes`, and `/pods` to highlight the 10 brands (8 dedicated, 2 shared), 7 processes, and 4 pods.
2. **Employee & Process Assignments (~30s):** Open `/employees` and `/assignments` to show 36 employees and 29 effective-dated assignments, demonstrating how `<= 100%` allocation splits work across shared brands (e.g., `EMP-015` Maya Chen across Meridian Banking and Vertex Commerce).
3. **Working Rule Configuration (~30s):** Open `/working-rules` to show the **22/22** configuration coverage banner (no missing-rule gaps), weekday-specific operating schedules, 365-day vs Sundays-off vs holiday-off calendars, overnight shift toggle, and rest/consecutive-day limits.
4. **Monthly Roster Generation & Multi-View Inspection (~45s):** Open `/rosters` and walk through Organization Matrix, Monthly Calendar (day navigation & `No rule` vs `Holiday` vs `Closed` distinction), Pod View, Brand View, Process View, and Employee View.
5. **Conflict Detection (~30s):** Open `/conflicts` to demonstrate root-cause grouping (collapsing repeated daily missing-rule or shortage rows), severity/category filters, and direct jump into a draft.
6. **Employee Unavailability & Impact Analysis (~30s):** Open `/simulator` → **Availability Impact Analysis & Backups**, run an employee leave/unavailability scenario, and show affected brands, processes, broken saved shifts, coverage before/after, and ranked backup candidates.
7. **Backup Employee Suggestions (~20s):** In `/conflicts` or `/rosters` (Add Shift / Reassign Shift), open **Suggest Backup** to show ranked candidates with role, capacity headroom, and eligibility/blocking reasons.
8. **Roster Modification, Controlled Regeneration & Revalidation (~35s):** In `/rosters` → **Drafts & Editor**, demonstrate editing a shift's date/time or reassigning, inspecting **Audit History** (before/after diffs, actor, reason, timestamp), opening **Preview & Regenerate draft** to show unaffected-shift preservation, and running **Validate draft** / **Approve for Publish** (noting critical conflicts block publishing).
9. **Reports & Exports (~20s):** Open `/reports`, inspect Monthly Coverage, Employee Workload, Conflict, and Brand & Process tabs, and download both `.csv` and `.xlsx` workbooks matching the visible filtered data.

---

## 10. Concise Approach Note

- **Problem Understanding:** Multi-brand operations teams must staff heterogeneous client processes across dedicated and shared Pods while enforcing timezone calendars, statutory rest/consecutive-day limits, split percentage allocations, leaves, holidays, weekly offs, and Comp-Off credits—making manual spreadsheets error-prone when shared employees span competing queues.
- **Technology Stack:** Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS v4 + shadcn/ui + Prisma 7 (`@prisma/adapter-pg`) + PostgreSQL/Supabase + `exceljs`.
- **Database Design:** Normalized 14-model relational schema (`Pod`, `Employee`, `Brand`, `Process`, `BrandProcess`, `EmployeeAssignment`, `WorkingRule`, `WorkingRuleOperatingDay`, `Holiday`, `WeeklyOffPattern`, `WeeklyOffPatternDay`, `LeaveRequest`, `CompOff`, `Roster`, `RosterEntry`, `RosterChangeLog`) with `onDelete: Restrict` safeguarding audit history.
- **Scheduling Algorithm:** Deterministic day-by-day context builder -> mandatory constraint filter (`candidateFailure`) -> normalized fairness & role priority ranking -> daily rotating organization coordinator (`generateOrganizationMonthlyRoster`).
- **Mandatory Constraints vs. Preferences:** Hard invariants (active status, effective assignments, <=100% allocation & weekly capacity, zero shift overlap across active rosters, rest hours, consecutive days, leaves/holidays/weekly offs, shift window & minimum staffing) always dominate soft fairness preferences (undesirable shift balance, monthly utilization balance, `PRIMARY` > `SECONDARY` > `BACKUP`, ID tie-break).
- **Conflict Detection:** `analyzeRosterEntries` detects 23 conflict types across 6 categories split by `CRITICAL` (blocks publish), `WARNING`, and `INFO`; `groupOperationalConflicts` collapses repeated daily issues by root cause while preserving full daily drill-down.
- **Handling Shared Employees:** Cross-scope commitments are loaded across all non-archived rosters (`isExternalRosterEntry`) and passed incrementally during organization generation so split specialists cannot double-book or exceed total weekly capacity.
- **Limitations & Future Improvements:** No RBAC session authentication yet (explicit `actorId` selector logged to `RosterChangeLog`; add NextAuth/Supabase Auth + RBAC before production), conservative full-shift withholding for half-day unavailability without AM/PM timestamps, and single-organization tenancy.

---

## 11. Final Submission Email Template

> **Subject:** DataStraw Assessment Submission — RosterIQ Smart Roster Management System
>
> Hi [Hiring Manager / DataStraw Team],
>
> Please find below my submission for the **RosterIQ — Smart Roster Management System** assessment:
>
> - **Live Application URL:** `<DEPLOYMENT_URL_PLACEHOLDER>`
> - **GitHub Repository:** `<GITHUB_REPO_URL_PLACEHOLDER>`
> - **Demo Video / Walkthrough:** `<DEMO_LINK_PLACEHOLDER>`
> - **LinkedIn Profile:** `<LINKEDIN_URL_PLACEHOLDER>`
>
> **Summary of Implementation:**
> - Built a full-stack multi-brand, multi-process roster platform using Next.js 16, React 19, TypeScript, Tailwind CSS, Prisma 7, and PostgreSQL (Supabase).
> - Configured all **22/22 Brand–Process Working Rules** spanning 365-day operations, Sundays off, public holidays off, and Sundays + public holidays off calendars, while preserving non-overlapping cross-process schedules and resolving Aether Retail and shared-scope staffing shortages legitimately using Pod-aligned reserve employees.
> - Implemented deterministic monthly & organization-wide roster generation, cross-brand capacity/overlap checks, fairness balancing, availability governance (Weekly Offs, Holidays, Leaves, Comp-Offs), 23 conflict classifications with root-cause grouping, manual shift editing with automatic revalidation, Availability Impact Analysis, Ranked Backup Suggestions, Controlled Regeneration Preview/Apply, What-If Simulator, synchronized `.csv`/`.xlsx` exports, and complete before/after `RosterChangeLog` audit trails.
> - All 54 isolated automated tests, Prisma validation, TypeScript typecheck, ESLint, and production Next.js build pass.
>
> Thank you for your time and review.
>
> Best regards,
> [Your Name]
