-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT');

-- CreateEnum
CREATE TYPE "StaffingMode" AS ENUM ('DEDICATED', 'SHARED');

-- CreateEnum
CREATE TYPE "AssignmentRole" AS ENUM ('PRIMARY', 'SECONDARY', 'BACKUP');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ENDED');

-- CreateEnum
CREATE TYPE "DayOfWeek" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- CreateEnum
CREATE TYPE "HolidayScope" AS ENUM ('COMPANY_WIDE', 'BRAND', 'BRAND_PROCESS');

-- CreateEnum
CREATE TYPE "WeeklyOffPatternType" AS ENUM ('FIXED', 'ALTERNATE', 'ROTATIONAL');

-- CreateEnum
CREATE TYPE "LeaveType" AS ENUM ('CASUAL', 'SICK', 'EARNED', 'UNPAID', 'COMP_OFF', 'BEREAVEMENT', 'OTHER');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CompOffStatus" AS ENUM ('PENDING_APPROVAL', 'AVAILABLE', 'USED', 'EXPIRED', 'REJECTED');

-- CreateEnum
CREATE TYPE "RosterStatus" AS ENUM ('DRAFT', 'UNDER_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "RosterEntryStatus" AS ENUM ('SCHEDULED', 'WEEKLY_OFF', 'HOLIDAY', 'LEAVE', 'COMP_OFF', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RosterChangeType" AS ENUM ('ROSTER_CREATED', 'ENTRY_ADDED', 'ENTRY_UPDATED', 'ENTRY_REMOVED', 'STATUS_CHANGED', 'PUBLISHED', 'ARCHIVED', 'OVERRIDE_APPLIED');

-- CreateTable
CREATE TABLE "Employee" (
    "id" TEXT NOT NULL,
    "employeeCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "designation" TEXT NOT NULL,
    "employmentType" "EmploymentType" NOT NULL DEFAULT 'FULL_TIME',
    "joiningDate" DATE,
    "exitDate" DATE,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "weeklyCapacityHours" DECIMAL(5,2) NOT NULL DEFAULT 40.00,
    "notes" TEXT,
    "podId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Employee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Process" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Process_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Pod" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "leadId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BrandProcess" (
    "id" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "staffingMode" "StaffingMode" NOT NULL DEFAULT 'DEDICATED',
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "minHeadcount" INTEGER NOT NULL DEFAULT 1,
    "maxHeadcount" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BrandProcess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeAssignment" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "role" "AssignmentRole" NOT NULL DEFAULT 'PRIMARY',
    "status" "AssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "allocationPercentage" INTEGER NOT NULL DEFAULT 100,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkingRule" (
    "id" TEXT NOT NULL,
    "brandProcessId" TEXT NOT NULL,
    "name" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "workStartTime" TIME(0) NOT NULL,
    "workEndTime" TIME(0) NOT NULL,
    "crossesMidnight" BOOLEAN NOT NULL DEFAULT false,
    "dailyWorkingHours" DECIMAL(4,2) NOT NULL DEFAULT 8.00,
    "minStaffing" INTEGER NOT NULL DEFAULT 1,
    "maxStaffing" INTEGER,
    "operatesOnSundays" BOOLEAN NOT NULL DEFAULT false,
    "operatesOnPublicHolidays" BOOLEAN NOT NULL DEFAULT false,
    "maxConsecutiveWorkDays" INTEGER NOT NULL DEFAULT 6,
    "minRestHoursBetweenShift" INTEGER NOT NULL DEFAULT 11,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkingRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkingRuleOperatingDay" (
    "id" TEXT NOT NULL,
    "workingRuleId" TEXT NOT NULL,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "isOperating" BOOLEAN NOT NULL DEFAULT true,
    "minStaffingOverride" INTEGER,
    "workStartTimeOverride" TIME(0),
    "workEndTimeOverride" TIME(0),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkingRuleOperatingDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Holiday" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "scope" "HolidayScope" NOT NULL DEFAULT 'COMPANY_WIDE',
    "brandId" TEXT,
    "brandProcessId" TEXT,
    "isMandatoryOff" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Holiday_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyOffPattern" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "patternName" TEXT,
    "patternType" "WeeklyOffPatternType" NOT NULL DEFAULT 'FIXED',
    "cycleWeeks" INTEGER NOT NULL DEFAULT 1,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyOffPattern_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WeeklyOffPatternDay" (
    "id" TEXT NOT NULL,
    "patternId" TEXT NOT NULL,
    "weekNumberInCycle" INTEGER NOT NULL DEFAULT 1,
    "dayOfWeek" "DayOfWeek" NOT NULL,
    "isFullDay" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WeeklyOffPatternDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeaveRequest" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "leaveType" "LeaveType" NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'PENDING',
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "isHalfDay" BOOLEAN NOT NULL DEFAULT false,
    "totalDays" DECIMAL(4,1) NOT NULL,
    "reason" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CompOff" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "earnedDate" DATE NOT NULL,
    "availableFrom" DATE NOT NULL,
    "expiresAt" DATE,
    "status" "CompOffStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "earnedReason" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalNotes" TEXT,
    "usedDate" DATE,
    "usedLeaveRequestId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CompOff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Roster" (
    "id" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "title" TEXT,
    "status" "RosterStatus" NOT NULL DEFAULT 'DRAFT',
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "publishedById" TEXT,
    "publishedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Roster_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterEntry" (
    "id" TEXT NOT NULL,
    "rosterId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "brandId" TEXT NOT NULL,
    "processId" TEXT NOT NULL,
    "brandProcessId" TEXT,
    "assignmentId" TEXT,
    "shiftDate" DATE NOT NULL,
    "shiftStart" TIMESTAMP(3) NOT NULL,
    "shiftEnd" TIMESTAMP(3) NOT NULL,
    "entryStatus" "RosterEntryStatus" NOT NULL DEFAULT 'SCHEDULED',
    "isOverride" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "employeeNameSnapshot" TEXT,
    "brandNameSnapshot" TEXT,
    "processNameSnapshot" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RosterEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RosterChangeLog" (
    "id" TEXT NOT NULL,
    "rosterId" TEXT NOT NULL,
    "rosterEntryId" TEXT,
    "actorId" TEXT,
    "actorName" TEXT,
    "changeType" "RosterChangeType" NOT NULL,
    "fieldChanged" TEXT,
    "previousValue" JSONB,
    "updatedValue" JSONB,
    "reason" TEXT NOT NULL,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RosterChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Employee_employeeCode_key" ON "Employee"("employeeCode");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_email_key" ON "Employee"("email");

-- CreateIndex
CREATE INDEX "Employee_isActive_idx" ON "Employee"("isActive");

-- CreateIndex
CREATE INDEX "Employee_podId_idx" ON "Employee"("podId");

-- CreateIndex
CREATE INDEX "Employee_name_idx" ON "Employee"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_code_key" ON "Brand"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Brand_name_key" ON "Brand"("name");

-- CreateIndex
CREATE INDEX "Brand_isActive_idx" ON "Brand"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Process_code_key" ON "Process"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Process_name_key" ON "Process"("name");

-- CreateIndex
CREATE INDEX "Process_isActive_idx" ON "Process"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Pod_code_key" ON "Pod"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Pod_name_key" ON "Pod"("name");

-- CreateIndex
CREATE INDEX "Pod_isActive_idx" ON "Pod"("isActive");

-- CreateIndex
CREATE INDEX "Pod_leadId_idx" ON "Pod"("leadId");

-- CreateIndex
CREATE INDEX "BrandProcess_brandId_isActive_idx" ON "BrandProcess"("brandId", "isActive");

-- CreateIndex
CREATE INDEX "BrandProcess_processId_isActive_idx" ON "BrandProcess"("processId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "BrandProcess_brandId_processId_key" ON "BrandProcess"("brandId", "processId");

-- CreateIndex
CREATE INDEX "EmployeeAssignment_employeeId_status_idx" ON "EmployeeAssignment"("employeeId", "status");

-- CreateIndex
CREATE INDEX "EmployeeAssignment_brandProcessId_status_idx" ON "EmployeeAssignment"("brandProcessId", "status");

-- CreateIndex
CREATE INDEX "EmployeeAssignment_employeeId_brandProcessId_status_idx" ON "EmployeeAssignment"("employeeId", "brandProcessId", "status");

-- CreateIndex
CREATE INDEX "EmployeeAssignment_effectiveFrom_effectiveTo_idx" ON "EmployeeAssignment"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE INDEX "WorkingRule_brandProcessId_isActive_idx" ON "WorkingRule"("brandProcessId", "isActive");

-- CreateIndex
CREATE INDEX "WorkingRule_effectiveFrom_effectiveTo_idx" ON "WorkingRule"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "WorkingRuleOperatingDay_workingRuleId_dayOfWeek_key" ON "WorkingRuleOperatingDay"("workingRuleId", "dayOfWeek");

-- CreateIndex
CREATE INDEX "Holiday_date_scope_idx" ON "Holiday"("date", "scope");

-- CreateIndex
CREATE INDEX "Holiday_brandId_date_idx" ON "Holiday"("brandId", "date");

-- CreateIndex
CREATE INDEX "Holiday_brandProcessId_date_idx" ON "Holiday"("brandProcessId", "date");

-- CreateIndex
CREATE INDEX "WeeklyOffPattern_employeeId_isActive_idx" ON "WeeklyOffPattern"("employeeId", "isActive");

-- CreateIndex
CREATE INDEX "WeeklyOffPattern_effectiveFrom_effectiveTo_idx" ON "WeeklyOffPattern"("effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "WeeklyOffPatternDay_patternId_weekNumberInCycle_dayOfWeek_key" ON "WeeklyOffPatternDay"("patternId", "weekNumberInCycle", "dayOfWeek");

-- CreateIndex
CREATE INDEX "LeaveRequest_employeeId_status_idx" ON "LeaveRequest"("employeeId", "status");

-- CreateIndex
CREATE INDEX "LeaveRequest_employeeId_startDate_endDate_idx" ON "LeaveRequest"("employeeId", "startDate", "endDate");

-- CreateIndex
CREATE INDEX "LeaveRequest_status_idx" ON "LeaveRequest"("status");

-- CreateIndex
CREATE UNIQUE INDEX "CompOff_usedLeaveRequestId_key" ON "CompOff"("usedLeaveRequestId");

-- CreateIndex
CREATE INDEX "CompOff_employeeId_status_idx" ON "CompOff"("employeeId", "status");

-- CreateIndex
CREATE INDEX "CompOff_earnedDate_idx" ON "CompOff"("earnedDate");

-- CreateIndex
CREATE INDEX "CompOff_availableFrom_expiresAt_idx" ON "CompOff"("availableFrom", "expiresAt");

-- CreateIndex
CREATE INDEX "Roster_year_month_status_idx" ON "Roster"("year", "month", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Roster_year_month_version_key" ON "Roster"("year", "month", "version");

-- CreateIndex
CREATE INDEX "RosterEntry_rosterId_shiftDate_idx" ON "RosterEntry"("rosterId", "shiftDate");

-- CreateIndex
CREATE INDEX "RosterEntry_rosterId_employeeId_shiftDate_idx" ON "RosterEntry"("rosterId", "employeeId", "shiftDate");

-- CreateIndex
CREATE INDEX "RosterEntry_rosterId_brandId_processId_shiftDate_idx" ON "RosterEntry"("rosterId", "brandId", "processId", "shiftDate");

-- CreateIndex
CREATE INDEX "RosterEntry_employeeId_shiftStart_shiftEnd_idx" ON "RosterEntry"("employeeId", "shiftStart", "shiftEnd");

-- CreateIndex
CREATE INDEX "RosterEntry_brandProcessId_shiftDate_idx" ON "RosterEntry"("brandProcessId", "shiftDate");

-- CreateIndex
CREATE INDEX "RosterChangeLog_rosterId_changedAt_idx" ON "RosterChangeLog"("rosterId", "changedAt");

-- CreateIndex
CREATE INDEX "RosterChangeLog_rosterEntryId_idx" ON "RosterChangeLog"("rosterEntryId");

-- CreateIndex
CREATE INDEX "RosterChangeLog_actorId_idx" ON "RosterChangeLog"("actorId");

-- AddForeignKey
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_podId_fkey" FOREIGN KEY ("podId") REFERENCES "Pod"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Pod" ADD CONSTRAINT "Pod_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BrandProcess" ADD CONSTRAINT "BrandProcess_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAssignment" ADD CONSTRAINT "EmployeeAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeAssignment" ADD CONSTRAINT "EmployeeAssignment_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkingRule" ADD CONSTRAINT "WorkingRule_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkingRuleOperatingDay" ADD CONSTRAINT "WorkingRuleOperatingDay_workingRuleId_fkey" FOREIGN KEY ("workingRuleId") REFERENCES "WorkingRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyOffPattern" ADD CONSTRAINT "WeeklyOffPattern_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WeeklyOffPatternDay" ADD CONSTRAINT "WeeklyOffPatternDay_patternId_fkey" FOREIGN KEY ("patternId") REFERENCES "WeeklyOffPattern"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeaveRequest" ADD CONSTRAINT "LeaveRequest_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompOff" ADD CONSTRAINT "CompOff_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompOff" ADD CONSTRAINT "CompOff_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CompOff" ADD CONSTRAINT "CompOff_usedLeaveRequestId_fkey" FOREIGN KEY ("usedLeaveRequestId") REFERENCES "LeaveRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roster" ADD CONSTRAINT "Roster_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roster" ADD CONSTRAINT "Roster_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Roster" ADD CONSTRAINT "Roster_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "Roster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_brandProcessId_fkey" FOREIGN KEY ("brandProcessId") REFERENCES "BrandProcess"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterEntry" ADD CONSTRAINT "RosterEntry_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "EmployeeAssignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterChangeLog" ADD CONSTRAINT "RosterChangeLog_rosterId_fkey" FOREIGN KEY ("rosterId") REFERENCES "Roster"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterChangeLog" ADD CONSTRAINT "RosterChangeLog_rosterEntryId_fkey" FOREIGN KEY ("rosterEntryId") REFERENCES "RosterEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RosterChangeLog" ADD CONSTRAINT "RosterChangeLog_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
