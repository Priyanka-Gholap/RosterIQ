/**
 * Core architectural and business domain TypeScript contracts for RosterIQ.
 * Model and enum types are aligned directly with prisma/schema.prisma via the
 * browser-safe generated Prisma entry point.
 */

export type {
  Brand,
  BrandProcess,
  CompOff,
  Employee,
  EmployeeAssignment,
  Holiday,
  LeaveRequest,
  Pod,
  Process,
  Roster,
  RosterChangeLog,
  RosterEntry,
  WeeklyOffPattern,
  WeeklyOffPatternDay,
  WorkingRule,
  WorkingRuleOperatingDay,
} from "@/generated/prisma/browser";

export {
  AssignmentRole,
  AssignmentStatus,
  CompOffStatus,
  DayOfWeek,
  EmploymentType,
  HolidayScope,
  LeaveType,
  RequestStatus,
  RosterChangeType,
  RosterEntryStatus,
  RosterStatus,
  StaffingMode,
  WeeklyOffPatternType,
} from "@/generated/prisma/browser";

import type {
  Brand,
  BrandProcess,
  Employee,
  EmployeeAssignment,
  Pod,
  Process,
  Roster,
  RosterChangeLog,
  RosterEntry,
  WeeklyOffPattern,
  WeeklyOffPatternDay,
  WorkingRule,
  WorkingRuleOperatingDay,
} from "@/generated/prisma/browser";

export type ArchitectureLayerId =
  | "app"
  | "components"
  | "features"
  | "lib"
  | "services"
  | "types"
  | "prisma";

export interface ArchitectureLayerSummary {
  id: ArchitectureLayerId;
  directory: string;
  responsibility: string;
}

export interface SystemReadinessSummary {
  environment: string;
  databaseConfigured: boolean;
  pooledConnectionPresent: boolean;
  directConnectionPresent: boolean;
  schedulingEngineStatus: "implemented";
}

export interface PodWithRelations extends Pod {
  lead: Employee | null;
  members: Employee[];
}

export interface EmployeeWithPod extends Employee {
  pod: Pod | null;
}

export interface WorkingRuleWithDays extends WorkingRule {
  operatingDays: WorkingRuleOperatingDay[];
}

export interface BrandProcessConfiguration extends BrandProcess {
  brand: Brand;
  process: Process;
  workingRules: WorkingRuleWithDays[];
}

export interface EmployeeAssignmentDetail extends EmployeeAssignment {
  employee: Employee;
  brandProcess: BrandProcess & {
    brand: Brand;
    process: Process;
  };
}

export interface WeeklyOffPatternWithDays extends WeeklyOffPattern {
  offDays: WeeklyOffPatternDay[];
}

export interface RosterEntryDetail extends RosterEntry {
  employee: Employee;
  brand: Brand;
  process: Process;
}

export interface RosterWithDetails extends Roster {
  entries: RosterEntryDetail[];
  changeLogs: RosterChangeLog[];
}
