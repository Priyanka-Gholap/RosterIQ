# RosterIQ — Smart Roster Management System

**A deterministic workforce scheduling and roster management platform built for multi-brand operations teams.**

RosterIQ helps operations managers manage employees, brands, processes, operational pods, working rules, employee availability and monthly rosters through a centralized platform.

It focuses on reliable scheduling, accurate coverage, conflict detection and controlled roster management.

## Live Application

**Live Website:** https://roster-iq-two.vercel.app/

**GitHub Repository:** https://github.com/Priyanka-Gholap/RosterIQ

---

## 1. Problem Statement

Operations teams managing multiple brands and processes face challenges when preparing monthly employee rosters.

Different brands have different operating calendars, staffing requirements, weekly offs, holidays and employee availability constraints.

Manual scheduling can result in:
- Insufficient brand or process coverage.
- Employees being assigned to overlapping shifts.
- Weekly-off and leave conflicts.
- Uneven workload distribution.
- Scheduling gaps when employees become unavailable.

RosterIQ addresses these challenges through deterministic roster generation, automated validation, availability impact analysis and backup recommendations.

## 2. Key Features

### Workforce Management
- Employee management.
- Brand and process management.
- Operational pod management and pod leads.
- Employee-to-brand and process assignments.
- Dedicated and shared resource allocation.

### Working Rules and Availability
- Configurable brand-process operating calendars.
- 365-day operational support.
- Sunday and public holiday configurations.
- Employee weekly-off patterns.
- Planned leave management.
- Comp-Off credit management.
- Minimum staffing requirements.

### Monthly Roster Generation
- Deterministic monthly roster generation.
- Organization-wide roster generation.
- Cross-brand resource coordination.
- Employee availability validation.
- Weekly capacity and shift-rest constraints.
- Workload and undesirable-shift fairness balancing.

### Conflict Detection
- Automatic conflict detection and classification.
- Coverage gap identification.
- Employee overlap detection.
- Leave and weekly-off conflict detection.
- Missing working-rule identification.
- Root-cause grouping.
- Validation before roster publication.

### Roster Management
- Company-wide roster matrix.
- Brand-wise schedules.
- Process-wise schedules.
- Pod-wise schedules.
- Employee-wise schedules.
- Manual roster editing.
- Before-and-after audit history.
- Draft, review, publish and archive workflow.

### Change Management
- Employee availability impact analysis.
- Backup employee recommendations.
- Controlled roster regeneration.
- Preview of added, preserved and cancelled shifts.
- Protection of manual overrides.
- Non-destructive What-If Simulator.

### Reports and Exports
- Monthly coverage reports.
- Employee workload reports.
- Conflict reports.
- Brand and process reports.
- CSV exports.
- Multi-sheet Excel exports.
- Dashboard charts and operational summaries.

---

## 3. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16, React 19 |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| UI Components | shadcn/ui, Radix UI, Lucide |
| Database | PostgreSQL / Supabase |
| ORM | Prisma 7 |
| Scheduling Engine | Custom deterministic TypeScript engine |
| CSV Export | RFC 4180 CSV |
| Excel Export | ExcelJS |
| Hosting | Vercel |

---

## 4. System Architecture

RosterIQ follows a layered architecture.

1. **Presentation Layer:** Next.js pages, reusable UI components and domain-specific workspaces.
2. **API Layer:** REST API route handlers for workforce management, scheduling, validation, reports and change management.
3. **Service Layer:** Transactional services responsible for database operations, business rules and audit logging.
4. **Scheduling Engine:** Deterministic TypeScript logic for roster generation, candidate evaluation, conflict detection and coverage analysis.
5. **Database Layer:** PostgreSQL relational database managed through Prisma ORM.

### Project Structure

```text
RosterIQ/
├── app/
│   ├── api/
│   └── ... application pages
├── components/
├── features/
├── lib/
│   ├── roster-engine.ts
│   ├── roster-analytics.ts
│   ├── backup-suggestions.ts
│   ├── reports.ts
│   ├── excel.ts
│   ├── csv.ts
│   ├── roster-lifecycle.ts
│   └── prisma.ts
├── services/
├── prisma/
│   ├── schema.prisma
│   ├── migrations/
│   └── seed.ts
├── tests/
├── public/
├── prisma7.config.ts
├── postcss.config.mjs
├── README.md
└── SUBMISSION.md
```

---

## 5. Database Design

The database uses relational models to maintain operational consistency.

Important entities include:

- Employee
- Brand
- Process
- Pod
- BrandProcess
- EmployeeAssignment
- WorkingRule
- Holiday
- WeeklyOffPattern
- LeaveRequest
- CompOff
- Roster
- RosterEntry
- RosterChangeLog

Employee assignments connect employees to specific brand-process scopes.

The system supports:
- Dedicated and shared staffing models.
- Effective-dated assignments.
- Primary, secondary and backup roles.
- Allocation percentages.
- Employee availability.
- Historical roster versions and audit records.

---

## 6. Scheduling Algorithm

RosterIQ uses a custom deterministic scheduling engine.

The generation process follows these steps:

1. Resolve operating calendars and working rules for each brand-process scope.
2. Identify required staffing for each operating day.
3. Evaluate assigned employees and their availability.
4. Apply mandatory constraints such as approved leave, weekly offs, shift overlaps, allocation limits and minimum rest periods.
5. Coordinate employees working across multiple brands and processes.
6. Rank eligible employees using workload and fairness criteria.
7. Generate scheduled shifts.
8. Validate the resulting roster and identify coverage gaps or conflicts.

The engine prioritizes mandatory operational requirements over employee preferences.

If staffing requirements cannot be satisfied, the system identifies the resulting coverage issues rather than silently reducing staffing requirements.

---

## 7. Sample Dataset

The application uses realistic fictional operational data.

| Metric | Dataset |
|---|---:|
| Employees | 36 |
| Brands | 10 |
| Processes | 7 |
| Operational Pods | 4 |
| Brand-Process Scopes | 22 |
| Working Rules Configured | 22 |

The dataset follows the assessment's approximate 80/20 staffing structure:

- 8 dedicated brands.
- 2 shared brands.

It also demonstrates employees working across multiple brands and processes, including backup resource allocation.

### January 2027 Scheduling Results

| Metric | Result |
|---|---:|
| Required Shifts | 314 |
| Scheduled Shifts | 314 |
| Coverage | 100% |
| Uncovered Shifts | 0 |
| Pending Conflicts | 0 |
| Missing Working Rules | 0 |

These results represent the configured January 2027 sample dataset.

---

## 8. DataStraw Assessment Questions

### Q1. How did you model employees, brands, processes, pods and their relationships?

I used a relational database structure with separate models for employees, brands, processes, pods and brand-process scopes.

EmployeeAssignment connects employees to specific brand-process scopes and supports primary, secondary and backup roles.

This structure allows employees to work across multiple brands and processes while maintaining allocation limits and effective dates.

### Q2. How does your system generate a roster and determine whether it satisfies the required constraints?

The scheduling engine first resolves operating calendars and staffing requirements.

It then evaluates employee assignments, availability, weekly offs, approved leaves, working hours, allocation percentages, shift overlaps and minimum rest periods.

Eligible employees are selected using deterministic ranking and workload-balancing criteria.

After generation, the roster is validated to identify coverage gaps and scheduling conflicts.

### Q3. How did you handle single-resource brands versus brands with multiple employees?

The system supports both dedicated and shared staffing models.

Dedicated scopes prioritize their assigned specialists, while shared scopes coordinate employees across multiple brands and processes.

Primary, secondary and backup assignments provide flexibility when the primary employee is unavailable or additional coverage is required.

### Q4. What happens when an employee managing all processes for a brand becomes unavailable?

The system evaluates the employee's availability and identifies affected roster entries, brands and processes.

It provides an impact analysis, identifies resulting coverage gaps and suggests eligible backup employees.

The operations manager can review the recommendations and make controlled roster changes.

### Q5. How does your system handle conflicting requirements or insufficient staffing?

The scheduling engine distinguishes mandatory constraints from preferences.

Mandatory constraints include employee availability, approved leave, shift overlaps, capacity limits and required staffing.

Conflicts are classified and displayed in the Conflict Center.

Critical conflicts prevent roster publication until they are addressed.

### Q6. Which parts did you automate and which did you leave under human control?

I automated roster generation, employee eligibility checks, coverage validation, conflict detection, impact analysis, backup recommendations and reporting.

Human control is retained for manual roster changes, review, approval, publication and confirmation of controlled regeneration.

This approach combines scheduling automation with operational oversight.

### Q7. If the company doubled its team and brand count, what would you change?

I would prioritize scalability through background scheduling jobs, optimized database queries, better candidate indexing, caching and performance monitoring.

I would also evaluate scheduling optimization strategies for larger and more complex resource-allocation scenarios.

### Q8. If you had one additional week, what would you improve first?

I would prioritize stronger automated integration and end-to-end testing, more comprehensive scheduling validation, improved change tracking and additional performance optimization.

I would also consider authentication and role-based access control for a production deployment.

---

## 9. Local Setup Instructions

### Prerequisites

- Node.js and npm.
- PostgreSQL or a Supabase PostgreSQL project.
- Git.

### Clone the Repository

```bash
git clone https://github.com/Priyanka-Gholap/RosterIQ.git
cd RosterIQ
```

### Install Dependencies

```bash
npm install
```

### Configure Environment Variables

Copy `.env.example` to `.env` and configure the database credentials.

Required variables:

- `DATABASE_URL` — PostgreSQL transaction pooler connection.
- `DIRECT_URL` — Direct PostgreSQL connection for Prisma CLI operations.

Never commit actual database credentials.

### Database Setup

For a fresh database:

```bash
npx prisma validate --config=prisma7.config.ts
npx prisma migrate deploy --config=prisma7.config.ts
npm run db:seed
```

Only seed a fresh development database. Do not run seeds or destructive database operations against live operational data.

### Start Development Server

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

---

## 10. Testing and Verification

The project includes automated tests covering:

- Scheduling engine.
- Governance and availability validation.
- API validation.
- Roster lifecycle.
- Multi-view aggregation.
- Conflict detection.
- Fairness and backup recommendations.
- Availability impact analysis.
- Controlled regeneration.
- Audit history.
- CSV and Excel exports.

Run the checks using:

```bash
npx prisma validate --config=prisma7.config.ts
npm run typecheck
npm run lint
npm test
npm run build
```

**Latest recorded verification:**
- Production build successful.
- TypeScript checks passed.
- ESLint passed.
- 54 automated tests passed.

---

## 11. Deployment

RosterIQ is deployed using:

- **Application Hosting:** Vercel
- **Database Hosting:** Supabase PostgreSQL

Live application:

https://roster-iq-two.vercel.app/

The production deployment uses environment variables configured in Vercel. Database credentials are not included in the public repository.

---

## 12. Current Limitations

- Role-based authentication is not implemented.
- The application currently assumes one operational organization per database.
- Half-day leave conservatively blocks the full shift because sub-shift scheduling is not modeled.
- Human approval is required for important roster lifecycle operations.

These limitations are documented to distinguish the current implementation from possible future enhancements.

---

## 13. Conclusion

RosterIQ demonstrates how a workforce scheduling platform can coordinate employees, brands, processes and operational requirements through deterministic scheduling and centralized roster management.

The application combines workforce administration, configurable working rules, monthly roster generation, conflict detection, availability impact analysis, backup recommendations, approval workflows and operational reporting.

The primary objective is to ensure reliable staffing coverage while maintaining employee availability constraints, scheduling consistency and human oversight.
