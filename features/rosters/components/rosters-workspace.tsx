"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import {
  Archive,
  Building2,
  CalendarDays,
  Check,
  CircleAlert,
  Clock3,
  Download,
  GitBranch,
  Layers,
  LayoutGrid,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
  UserCheck,
  UserRoundPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  ConfirmActionDialog,
  EmptyStateBlock,
  LoadingStateCard,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { RosterEntryStatus, RosterStatus } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import { formatCoveragePercentage } from "@/lib/coverage";
import type { BackupSuggestionReport } from "@/lib/backup-suggestions";
import type { RosterConflict } from "@/lib/roster-engine";
import type {
  OrganizationRosterGenerationDTO,
  RegenerationPreviewDTO,
  RosterDetailDTO,
  RosterEntryDTO,
  RosterWorkspaceDTO,
} from "@/services/roster.service";
import type { MonthlyOperationalSnapshot } from "@/lib/roster-analytics";
import type { PeriodOption } from "@/services/roster-analytics.service";
import { OrganizationRosterView } from "@/features/rosters/components/organization-roster-view";
import { RosterCalendarView } from "@/features/rosters/components/roster-calendar-view";
import { PodRosterView } from "@/features/rosters/components/pod-roster-view";
import { BrandRosterView } from "@/features/rosters/components/brand-roster-view";
import { ProcessRosterView } from "@/features/rosters/components/process-roster-view";
import { EmployeeRosterView } from "@/features/rosters/components/employee-roster-view";
import { PeriodControls } from "@/features/rosters/components/roster-shared-ui";

type WorkspaceTab =
  | "organization"
  | "calendar"
  | "pod"
  | "brand"
  | "process"
  | "employee"
  | "drafts";

type ConfirmAction =
  | { type: "regenerate" }
  | { type: "organization-generate" }
  | { type: "publish" }
  | { type: "archive" }
  | { type: "cancel-entry"; entry: RosterEntryDTO }
  | null;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const CONFLICT_TYPES = [
  "MISSING_WORKING_RULE",
  "AMBIGUOUS_WORKING_RULE",
  "INVALID_WORKING_DAY",
  "INVALID_SHIFT_TIMING",
  "INVALID_TIMEZONE",
  "INACTIVE_BRAND_PROCESS",
  "INSUFFICIENT_ASSIGNED_HEADCOUNT",
  "EXCESS_ASSIGNED_HEADCOUNT",
  "STAFFING_SHORTAGE",
  "MAX_STAFFING_EXCEEDED",
  "EMPLOYEE_INACTIVE",
  "INVALID_ASSIGNMENT",
  "APPROVED_LEAVE_CONFLICT",
  "WEEKLY_OFF_CONFLICT",
  "HOLIDAY_CONFLICT",
  "EMPLOYEE_ALLOCATION_LIMIT",
  "EMPLOYEE_CAPACITY_LIMIT",
  "EMPLOYEE_OVERLAPPING_SHIFT",
  "MINIMUM_REST_VIOLATION",
  "MAX_CONSECUTIVE_DAYS",
  "DUPLICATE_EMPLOYEE_ASSIGNMENT",
  "COMPOFF_USAGE_INVALID",
  "PUBLISHED_ROSTER_CONFLICT",
] as const;

function statusClass(status: RosterStatus) {
  switch (status) {
    case RosterStatus.PUBLISHED:
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case RosterStatus.UNDER_REVIEW:
      return "border-blue-200 bg-blue-50 text-blue-800";
    case RosterStatus.ARCHIVED:
      return "border-slate-200 bg-slate-100 text-slate-600";
    default:
      return "border-amber-200 bg-amber-50 text-amber-800";
  }
}

function conflictClass(severity: RosterConflict["severity"]) {
  if (severity === "CRITICAL") return "border-red-200 bg-red-50 text-red-800";
  if (severity === "WARNING") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-slate-200 bg-slate-100 text-slate-700";
}

function formatTime(value: string, timeZone: string | null | undefined) {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timeZone || "UTC",
    }).format(new Date(value));
  } catch {
    return new Date(value).toISOString().slice(11, 16);
  }
}

function inputClock(value: string, timeZone: string | null | undefined) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: timeZone || "UTC",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(value));
    return `${parts.find((part) => part.type === "hour")?.value ?? "00"}:${parts.find((part) => part.type === "minute")?.value ?? "00"}`;
  } catch {
    return new Date(value).toISOString().slice(11, 16);
  }
}

function statusLabel(status: RosterEntryStatus) {
  switch (status) {
    case RosterEntryStatus.SCHEDULED: return "Scheduled";
    case RosterEntryStatus.WEEKLY_OFF: return "Weekly off";
    case RosterEntryStatus.HOLIDAY: return "Holiday";
    case RosterEntryStatus.LEAVE: return "Leave";
    case RosterEntryStatus.COMP_OFF: return "Comp-Off";
    case RosterEntryStatus.CANCELLED: return "Cancelled";
  }
}

function formatAuditDiff(
  previousValue: unknown,
  updatedValue: unknown,
  timeZone?: string,
): string | null {
  const prev = previousValue && typeof previousValue === "object" && !Array.isArray(previousValue)
    ? (previousValue as Record<string, unknown>)
    : null;
  const upd = updatedValue && typeof updatedValue === "object" && !Array.isArray(updatedValue)
    ? (updatedValue as Record<string, unknown>)
    : null;
  if (!prev && !upd) return null;

  if (prev && upd && (typeof prev.employeeName === "string" || typeof prev.employeeId === "string") &&
      (typeof upd.employeeName === "string" || typeof upd.employeeId === "string") &&
      prev.employeeId !== upd.employeeId) {
    const prevName = typeof prev.employeeName === "string" ? prev.employeeName : String(prev.employeeId);
    const updName = typeof upd.employeeName === "string" ? upd.employeeName : String(upd.employeeId);
    const dateLabel = typeof upd.shiftDate === "string" ? ` on ${upd.shiftDate}` : "";
    return `${prevName} → ${updName}${dateLabel}`;
  }
  if (prev && upd && typeof prev.shiftDate === "string" && typeof upd.shiftDate === "string" &&
      (prev.shiftDate !== upd.shiftDate || prev.shiftStart !== upd.shiftStart || prev.shiftEnd !== upd.shiftEnd) &&
      upd.entryStatus !== "CANCELLED") {
    const empPrefix = typeof upd.employeeName === "string" ? `${upd.employeeName}: ` : "";
    const prevTime =
      typeof prev.shiftStart === "string" && typeof prev.shiftEnd === "string"
        ? ` (${formatTime(prev.shiftStart, timeZone)}–${formatTime(prev.shiftEnd, timeZone)})`
        : "";
    const updTime =
      typeof upd.shiftStart === "string" && typeof upd.shiftEnd === "string"
        ? ` (${formatTime(upd.shiftStart, timeZone)}–${formatTime(upd.shiftEnd, timeZone)})`
        : "";
    return `${empPrefix}${prev.shiftDate}${prevTime} → ${upd.shiftDate}${updTime}`;
  }
  if (prev && upd && typeof prev.entryStatus === "string" && typeof upd.entryStatus === "string") {
    const empPrefix = typeof prev.employeeName === "string" ? `${prev.employeeName} (${prev.shiftDate ?? ""}): ` : "";
    return `${empPrefix}${prev.entryStatus} → ${upd.entryStatus}`;
  }
  if (upd && typeof upd.employeeName === "string" && typeof upd.shiftDate === "string" && !prev) {
    const timeRange = typeof upd.shiftStart === "string" && typeof upd.shiftEnd === "string"
      ? ` (${formatTime(upd.shiftStart, timeZone)}–${formatTime(upd.shiftEnd, timeZone)})`
      : "";
    return `Added ${upd.employeeName} on ${upd.shiftDate}${timeRange}`;
  }
  if (upd && typeof upd.approvedByName === "string") {
    return `Approved by ${upd.approvedByName}`;
  }
  if (prev && upd && typeof prev.status === "string" && typeof upd.status === "string") {
    return `${prev.status.replaceAll("_", " ")} → ${upd.status.replaceAll("_", " ")}`;
  }
  return null;
}

function detailError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

interface RosterWorkspaceProps {
  initialView?: "schedule" | "conflicts";
}

export function RostersWorkspace({ initialView = "schedule" }: RosterWorkspaceProps) {
  const searchParams = useSearchParams();
  const urlView = searchParams.get("view") as WorkspaceTab | null;
  const urlYear = searchParams.get("year");
  const urlMonth = searchParams.get("month");
  const urlScopeId = searchParams.get("scopeId");
  const urlRosterId = searchParams.get("rosterId");
  const urlPodId = searchParams.get("podId");
  const urlBrandId = searchParams.get("brandId");
  const urlProcessId = searchParams.get("processId");
  const urlEmployeeId = searchParams.get("employeeId");

  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>(
    urlView && ["organization", "calendar", "pod", "brand", "process", "employee", "drafts"].includes(urlView)
      ? urlView
      : initialView === "conflicts" || urlScopeId || urlRosterId
        ? "drafts"
        : "organization",
  );
  const [period, setPeriod] = React.useState<{ year: number; month: number } | null>(() => {
    const y = urlYear ? Number(urlYear) : null;
    const m = urlMonth ? Number(urlMonth) : null;
    return y && m && Number.isInteger(y) && Number.isInteger(m) ? { year: y, month: m } : null;
  });
  const year = period?.year ?? 2027;
  const month = period?.month ?? 1;
  const [snapshot, setSnapshot] = React.useState<MonthlyOperationalSnapshot | null>(null);
  const [availablePeriods, setAvailablePeriods] = React.useState<PeriodOption[]>([]);
  const [loadingOverview, setLoadingOverview] = React.useState(true);
  const selectedPodId = urlPodId;
  const selectedBrandId = urlBrandId;
  const selectedProcessId = urlProcessId;
  const [selectedEmployeeId, setSelectedEmployeeId] = React.useState<string | null>(urlEmployeeId);

  const [workspace, setWorkspace] = React.useState<RosterWorkspaceDTO | null>(null);
  const [scopeId, setScopeId] = React.useState(urlScopeId ?? "");
  const [rosterId, setRosterId] = React.useState(urlRosterId ?? "");
  const [loadedDetail, setLoadedDetail] = React.useState<RosterDetailDTO | null>(null);
  const [organizationResult, setOrganizationResult] = React.useState<OrganizationRosterGenerationDTO | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [dialogError, setDialogError] = React.useState<string | null>(null);
  const [confirmAction, setConfirmAction] = React.useState<ConfirmAction>(null);
  const [entryDialogOpen, setEntryDialogOpen] = React.useState(false);
  const [entryDate, setEntryDate] = React.useState("");
  const [entryEmployeeId, setEntryEmployeeId] = React.useState("");
  const [reassignEntry, setReassignEntry] = React.useState<RosterEntryDTO | null>(null);
  const [editEntry, setEditEntry] = React.useState<RosterEntryDTO | null>(null);
  const [editDate, setEditDate] = React.useState("");
  const [editStartTime, setEditStartTime] = React.useState("");
  const [editEndTime, setEditEndTime] = React.useState("");
  const [employeeSearch, setEmployeeSearch] = React.useState("");
  const [dateFilter, setDateFilter] = React.useState("");
  const [entryStatusFilter, setEntryStatusFilter] = React.useState("all");
  const [conflictSeverityFilter, setConflictSeverityFilter] = React.useState("all");
  const [conflictTypeFilter, setConflictTypeFilter] = React.useState("all");
  const [conflictEmployeeFilter, setConflictEmployeeFilter] = React.useState("all");
  const [conflictDateFilter, setConflictDateFilter] = React.useState("");
  const [historySearch, setHistorySearch] = React.useState("");
  const [historyTypeFilter, setHistoryTypeFilter] = React.useState("all");

  // Phase 7: Backup Suggestions, Controlled Regeneration Preview, Approval Dialog
  const [backupSuggestions, setBackupSuggestions] = React.useState<BackupSuggestionReport | null>(null);
  const [loadingBackups, setLoadingBackups] = React.useState(false);
  const [regenPreviewOpen, setRegenPreviewOpen] = React.useState(false);
  const [regenPreview, setRegenPreview] = React.useState<RegenerationPreviewDTO | null>(null);
  const [loadingRegenPreview, setLoadingRegenPreview] = React.useState(false);
  const [preserveManualOverrides, setPreserveManualOverrides] = React.useState(true);
  const [regenReason, setRegenReason] = React.useState("");
  const [approvalDialogMode, setApprovalDialogMode] = React.useState<"APPROVE" | "RETURN_TO_DRAFT" | null>(null);
  const [approvalActorId, setApprovalActorId] = React.useState("");
  const [approvalNotes, setApprovalNotes] = React.useState("");

  React.useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    if (period) {
      query.set("year", String(period.year));
      query.set("month", String(period.month));
    }
    const qs = query.toString();
    void apiRequest<{
      snapshot: MonthlyOperationalSnapshot;
      availablePeriods: PeriodOption[];
    }>(`/api/rosters/overview${qs ? `?${qs}` : ""}`)
      .then((data) => {
        if (!active) return;
        setSnapshot(data.snapshot);
        setAvailablePeriods(data.availablePeriods);
        if (!period) {
          setPeriod({ year: data.snapshot.year, month: data.snapshot.month });
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(detailError(err, "Could not load organization roster overview."));
      })
      .finally(() => {
        if (active) setLoadingOverview(false);
      });
    return () => {
      active = false;
    };
  }, [period]);

  const visibleRosters = React.useMemo(
    () => (workspace?.rosters ?? []).filter((item) => !scopeId || item.scopeBrandProcessId === scopeId),
    [workspace?.rosters, scopeId],
  );
  const scopeRosters = visibleRosters;
  const selectedRosterId = scopeRosters.some((item) => item.id === rosterId)
    ? rosterId
    : scopeRosters[0]?.id ?? "";
  const detail = loadedDetail?.id === selectedRosterId ? loadedDetail : null;
  const loadingDetail = Boolean(selectedRosterId && !detail && !error);
  const currentDraft = visibleRosters.find(
    (item) => item.status === RosterStatus.DRAFT || item.status === RosterStatus.UNDER_REVIEW,
  );
  const currentPublished = visibleRosters.find((item) => item.status === RosterStatus.PUBLISHED);
  const preview = workspace?.preview?.scopeBrandProcessId === scopeId ? workspace.preview : null;
  const loadingPreview = Boolean(scopeId && workspace && !preview && !error);
  const selectedScope = workspace?.scopes.find((scope) => scope.id === scopeId) ?? null;
  const canEdit = detail?.status === RosterStatus.DRAFT || detail?.status === RosterStatus.UNDER_REVIEW;
  const criticalCount = detail?.analysis.conflicts.filter((item) => item.severity === "CRITICAL").length ?? 0;
  const conflictCount = detail?.analysis.conflicts.length ?? 0;

  const loadOverview = React.useCallback(async (targetPeriod?: { year: number; month: number } | null) => {
    setLoadingOverview(true);
    try {
      const query = new URLSearchParams();
      if (targetPeriod) {
        query.set("year", String(targetPeriod.year));
        query.set("month", String(targetPeriod.month));
      }
      const qs = query.toString();
      const data = await apiRequest<{
        snapshot: MonthlyOperationalSnapshot;
        availablePeriods: PeriodOption[];
      }>(`/api/rosters/overview${qs ? `?${qs}` : ""}`);
      setSnapshot(data.snapshot);
      setAvailablePeriods(data.availablePeriods);
    } catch (err) {
      setError(detailError(err, "Could not load organization roster overview."));
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  async function loadWorkspace() {
    try {
      const query = new URLSearchParams({ year: String(year), month: String(month) });
      if (scopeId) query.set("scopeBrandProcessId", scopeId);
      const data = await apiRequest<RosterWorkspaceDTO>(`/api/rosters?${query.toString()}`);
      setWorkspace(data);
      setError(null);
      setScopeId((current) =>
        current && data.scopes.some((scope) => scope.id === current)
          ? current
          : data.scopes[0]?.id ?? "",
      );
    } catch (err) {
      setError(detailError(err, "Could not load rosters."));
      setWorkspace(null);
    } finally {
      setLoadingWorkspace(false);
    }
  }

  React.useEffect(() => {
    if (!period) return;
    let active = true;
    const query = new URLSearchParams({ year: String(year), month: String(month) });
    if (scopeId) query.set("scopeBrandProcessId", scopeId);
    void apiRequest<RosterWorkspaceDTO>(`/api/rosters?${query.toString()}`)
      .then((data) => {
        if (!active) return;
        setWorkspace(data);
        setError(null);
        setScopeId((current) =>
          current && data.scopes.some((scope) => scope.id === current)
            ? current
            : data.scopes[0]?.id ?? "",
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(detailError(err, "Could not load rosters."));
        setWorkspace(null);
      })
      .finally(() => {
        if (active) setLoadingWorkspace(false);
      });
    return () => {
      active = false;
    };
  }, [month, period, scopeId, year]);

  React.useEffect(() => {
    if (!selectedRosterId) return;
    let active = true;
    void apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${selectedRosterId}`)
      .then(({ item }) => {
        if (active) {
          setLoadedDetail(item);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(detailError(err, "Could not load roster details."));
      });
    return () => {
      active = false;
    };
  }, [selectedRosterId]);

  async function applyAction<T extends { item: RosterDetailDTO }>(
    action: () => Promise<T>,
    successMessage: string,
  ): Promise<string | null> {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await action();
      setLoadedDetail(result.item);
      setRosterId(result.item.id);
      setSuccess(successMessage);
      await Promise.all([loadWorkspace(), loadOverview(period)]);
      return null;
    } catch (err) {
      const message = detailError(err, "Roster operation failed.");
      setError(message);
      if (err instanceof ClientApiError && err.code === "DRAFT_ALREADY_EXISTS") {
        await loadWorkspace();
      }
      return message;
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  const loadBackupSuggestions = React.useCallback(
    async (targetRosterId: string, shiftDate: string, excludeEmployeeId?: string) => {
      if (!targetRosterId || !shiftDate) return;
      setLoadingBackups(true);
      try {
        const qs = new URLSearchParams({ shiftDate });
        if (excludeEmployeeId) qs.set("excludeEmployeeId", excludeEmployeeId);
        const { result } = await apiRequest<{ result: BackupSuggestionReport }>(
          `/api/rosters/${targetRosterId}/backup-suggestions?${qs.toString()}`,
        );
        setBackupSuggestions(result);
      } catch {
        setBackupSuggestions(null);
      } finally {
        setLoadingBackups(false);
      }
    },
    [],
  );

  async function openRegenerationPreview(preserve = true) {
    const targetId = detail?.id ?? currentDraft?.id;
    if (!targetId) return;
    setPreserveManualOverrides(preserve);
    setRegenPreviewOpen(true);
    setLoadingRegenPreview(true);
    setDialogError(null);
    try {
      const res = await apiRequest<{ preview: RegenerationPreviewDTO }>(
        `/api/rosters/${targetId}/regenerate-preview`,
        {
          method: "POST",
          body: JSON.stringify({ preserveManualOverrides: preserve }),
        },
      );
      setRegenPreview(res.preview);
    } catch (err) {
      setDialogError(detailError(err, "Could not preview regeneration changes."));
    } finally {
      setLoadingRegenPreview(false);
    }
  }

  async function applyControlledRegeneration() {
    const targetId = regenPreview?.rosterId ?? detail?.id ?? currentDraft?.id;
    if (!targetId) return;
    const failure = await applyAction(
      () =>
        apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${targetId}/regenerate`, {
          method: "POST",
          body: JSON.stringify({
            confirmRegeneration: true,
            preserveManualOverrides,
            reason:
              regenReason.trim() ||
              "Controlled draft regeneration applied after previewing changes.",
          }),
        }),
      "Controlled regeneration applied; unaffected schedules preserved and audit logs recorded.",
    );
    if (failure) {
      setDialogError(failure);
      return;
    }
    setRegenPreviewOpen(false);
    setRegenPreview(null);
    setRegenReason("");
  }

  async function submitApprovalDecision() {
    if (!detail || !approvalDialogMode) return;
    if (!approvalActorId) {
      setDialogError("Select a reviewer from the list.");
      return;
    }
    if (approvalDialogMode === "RETURN_TO_DRAFT" && !approvalNotes.trim()) {
      setDialogError("Provide review notes explaining why the draft is being returned.");
      return;
    }
    const failure = await applyAction(
      () =>
        apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${detail.id}/approve`, {
          method: "POST",
          body: JSON.stringify({
            decision: approvalDialogMode,
            actorId: approvalActorId,
            notes: approvalNotes.trim() || undefined,
          }),
        }),
      approvalDialogMode === "APPROVE"
        ? "Roster approved for publishing."
        : "Roster returned to draft with review notes.",
    );
    if (failure) {
      setDialogError(failure);
      return;
    }
    setApprovalDialogMode(null);
    setApprovalNotes("");
    setDialogError(null);
  }

  function startGeneration() {
    if (!scopeId) {
      setError("Create an active Brand–Process configuration before generating a roster.");
      return;
    }
    void applyAction(
      () => apiRequest<{ item: RosterDetailDTO }>("/api/rosters", {
        method: "POST",
        body: JSON.stringify({ year, month, scopeBrandProcessId: scopeId }),
      }),
      "Roster draft generated.",
    );
  }

  async function generateOrganization() {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const { result } = await apiRequest<{ result: OrganizationRosterGenerationDTO }>(
        "/api/rosters/organization",
        { method: "POST", body: JSON.stringify({ year, month }) },
      );
      setOrganizationResult(result);
      setSuccess(`Created ${result.rosters.length} coordinated Brand–Process draft(s).`);
      await Promise.all([loadWorkspace(), loadOverview(period)]);
    } catch (err) {
      setError(detailError(err, "Organization-wide roster generation failed."));
    } finally {
      setBusy(false);
      setConfirmAction(null);
    }
  }

  async function confirmCurrentAction() {
    if (!confirmAction) return;
    const action = confirmAction;
    if (action.type === "organization-generate") {
      await generateOrganization();
      return;
    }
    if (!detail) return;
    if (action.type === "regenerate") {
      void openRegenerationPreview(true);
      setConfirmAction(null);
      return;
    }
    if (action.type === "publish") {
      await applyAction(
        () =>
          apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${detail.id}/publish`, {
            method: "POST",
            body: JSON.stringify({
              publishedById: detail.approvedBy?.id ?? (approvalActorId || undefined),
            }),
          }),
        "Roster published.",
      );
    } else if (action.type === "archive") {
      await applyAction(
        () => apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${detail.id}/archive`, { method: "POST" }),
        "Published roster archived.",
      );
    } else if (action.type === "cancel-entry") {
      await applyAction(
        () => apiRequest<{ item: RosterDetailDTO }>(
          `/api/rosters/${detail.id}/entries/${action.entry.id}`,
          { method: "DELETE" },
        ),
        "Shift cancelled and retained in the audit history.",
      );
    }
  }

  function validateCurrent() {
    if (!detail) return;
    void applyAction(
      () => apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${detail.id}/validate`, { method: "POST" }),
      "Server-side validation completed.",
    );
  }

  async function addShift() {
    if (!detail || !entryEmployeeId || !entryDate) {
      setError("Choose an employee and an operating date.");
      return;
    }
    const failure = await applyAction(
      () => apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${detail.id}/entries`, {
        method: "POST",
        body: JSON.stringify({ employeeId: entryEmployeeId, shiftDate: entryDate }),
      }),
      "Eligible shift added to the draft.",
    );
    if (failure) {
      setDialogError(failure);
      return;
    }
    setDialogError(null);
    setEntryDialogOpen(false);
  }

  async function saveReassignment() {
    if (!detail || !reassignEntry || !entryEmployeeId) {
      setError("Choose an eligible employee for this shift.");
      return;
    }
    const failure = await applyAction(
      () => apiRequest<{ item: RosterDetailDTO }>(
        `/api/rosters/${detail.id}/entries/${reassignEntry.id}`,
        { method: "PATCH", body: JSON.stringify({ employeeId: entryEmployeeId }) },
      ),
      "Shift reassigned.",
    );
    if (failure) {
      setDialogError(failure);
      return;
    }
    setDialogError(null);
    setReassignEntry(null);
  }

  async function saveScheduleEdit() {
    if (!detail || !editEntry || !editDate || !editStartTime || !editEndTime) {
      setDialogError("Choose a date and both shift times.");
      return;
    }
    const failure = await applyAction(
      () => apiRequest<{ item: RosterDetailDTO }>(
        `/api/rosters/${detail.id}/entries/${editEntry.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ shiftDate: editDate, startTime: editStartTime, endTime: editEndTime }),
        },
      ),
      "Shift date and time updated; draft conflicts and coverage were recalculated.",
    );
    if (failure) {
      setDialogError(failure);
      return;
    }
    setDialogError(null);
    setEditEntry(null);
  }

  const filteredEntries = React.useMemo(() => {
    if (!detail) return [];
    const term = employeeSearch.trim().toLowerCase();
    return detail.entries.filter((entry) => {
      const employeeMatches = !term ||
        entry.employeeName.toLowerCase().includes(term) ||
        entry.employeeCode.toLowerCase().includes(term) ||
        (entry.podName ?? "").toLowerCase().includes(term);
      return employeeMatches &&
        (!dateFilter || entry.shiftDate === dateFilter) &&
        (entryStatusFilter === "all" || entry.entryStatus === entryStatusFilter);
    });
  }, [detail, employeeSearch, dateFilter, entryStatusFilter]);

  const filteredConflicts = React.useMemo(() => {
    return (detail?.analysis.conflicts ?? []).filter((conflict) =>
      (conflictSeverityFilter === "all" || conflict.severity === conflictSeverityFilter) &&
      (conflictTypeFilter === "all" || conflict.type === conflictTypeFilter) &&
      (conflictEmployeeFilter === "all" || conflict.employeeId === conflictEmployeeFilter) &&
      (!conflictDateFilter || conflict.date === conflictDateFilter),
    );
  }, [detail, conflictSeverityFilter, conflictTypeFilter, conflictEmployeeFilter, conflictDateFilter]);

  const filteredChangeLogs = React.useMemo(() => {
    const term = historySearch.trim().toLowerCase();
    return (detail?.changeLogs ?? []).filter((log) => {
      if (historyTypeFilter !== "all" && log.changeType !== historyTypeFilter) return false;
      if (!term) return true;
      const hay = [
        log.reason,
        log.changeType,
        log.fieldChanged ?? "",
        log.actorName ?? "",
        JSON.stringify(log.previousValue ?? ""),
        JSON.stringify(log.updatedValue ?? ""),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(term);
    });
  }, [detail, historySearch, historyTypeFilter]);

  if (!period || (loadingOverview && !snapshot)) return <LoadingStateCard label="Loading roster views and monthly schedule..." />;

  const openScopeRoster = (targetScopeId: string, targetRosterId?: string | null) => {
    setScopeId(targetScopeId);
    setRosterId(targetRosterId ?? "");
    setActiveTab("drafts");
  };

  const openEmployeeView = (empId: string) => {
    setSelectedEmployeeId(empId);
    setActiveTab("employee");
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-5 w-5 text-cyan-700" />
            <h2 className="text-xl font-semibold tracking-tight text-slate-900">
              {initialView === "conflicts" ? "Conflict Center" : "Monthly Rosters"}
            </h2>
          </div>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
            Inspect organization, pod, brand, process, and employee schedules, or generate and manage deterministic Brand–Process drafts.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2.5">
          <PeriodControls
            year={year}
            month={month}
            availablePeriods={availablePeriods}
            onChange={(nextYear, nextMonth) => {
              setError(null);
              setLoadingWorkspace(true);
              setLoadingOverview(true);
              setPeriod({ year: nextYear, month: nextMonth });
            }}
          />
          <Button
            variant="outline"
            size="sm"
            disabled={busy || loadingWorkspace || loadingOverview}
            onClick={() => {
              setLoadingWorkspace(true);
              const detailRefresh = selectedRosterId
                ? apiRequest<{ item: RosterDetailDTO }>(`/api/rosters/${selectedRosterId}`)
                    .then(({ item }) => setLoadedDetail(item))
                    .catch((err: unknown) => setError(detailError(err, "Could not load roster details.")))
                : Promise.resolve();
              void Promise.all([loadWorkspace(), loadOverview(period), detailRefresh]);
            }}
          >
            <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && <StatusBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />}

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as WorkspaceTab)}>
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 bg-slate-100 p-1">
          <TabsTrigger value="organization" className="gap-1.5">
            <LayoutGrid className="h-3.5 w-3.5" /> Organization
          </TabsTrigger>
          <TabsTrigger value="calendar" className="gap-1.5">
            <CalendarDays className="h-3.5 w-3.5" /> Calendar
          </TabsTrigger>
          <TabsTrigger value="pod" className="gap-1.5">
            <Layers className="h-3.5 w-3.5" /> By Pod
          </TabsTrigger>
          <TabsTrigger value="brand" className="gap-1.5">
            <Building2 className="h-3.5 w-3.5" /> By Brand
          </TabsTrigger>
          <TabsTrigger value="process" className="gap-1.5">
            <GitBranch className="h-3.5 w-3.5" /> By Process
          </TabsTrigger>
          <TabsTrigger value="employee" className="gap-1.5">
            <User className="h-3.5 w-3.5" /> By Employee
          </TabsTrigger>
          <TabsTrigger value="drafts" className="gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Drafts &amp; Editor
          </TabsTrigger>
        </TabsList>

        <TabsContent value="organization" className="mt-4">
          {snapshot && (
            <OrganizationRosterView
              snapshot={snapshot}
              onOpenScopeRoster={openScopeRoster}
            />
          )}
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          {snapshot && (
            <RosterCalendarView
              snapshot={snapshot}
              onOpenScopeRoster={openScopeRoster}
            />
          )}
        </TabsContent>

        <TabsContent value="pod" className="mt-4">
          {snapshot && (
            <PodRosterView
              snapshot={snapshot}
              initialPodId={selectedPodId}
              onOpenEmployeeView={openEmployeeView}
              onOpenScopeRoster={openScopeRoster}
            />
          )}
        </TabsContent>

        <TabsContent value="brand" className="mt-4">
          {snapshot && (
            <BrandRosterView
              snapshot={snapshot}
              initialBrandId={selectedBrandId}
              onOpenScopeRoster={openScopeRoster}
              onOpenEmployeeView={openEmployeeView}
            />
          )}
        </TabsContent>

        <TabsContent value="process" className="mt-4">
          {snapshot && (
            <ProcessRosterView
              snapshot={snapshot}
              initialProcessId={selectedProcessId}
              onOpenScopeRoster={openScopeRoster}
              onOpenEmployeeView={openEmployeeView}
            />
          )}
        </TabsContent>

        <TabsContent value="employee" className="mt-4">
          {snapshot && (
            <EmployeeRosterView
              snapshot={snapshot}
              initialEmployeeId={selectedEmployeeId}
              onOpenScopeRoster={openScopeRoster}
            />
          )}
        </TabsContent>

        <TabsContent value="drafts" className="mt-4 space-y-5">
      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Generation scope</CardTitle>
          <CardDescription>Generate one Brand–Process draft or coordinate all active scopes for the month.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-[1fr_0.7fr_2fr_1.5fr_auto] md:items-end">
          <div className="space-y-1.5">
            <Label htmlFor="roster-month">Month</Label>
            <Select value={String(month)} onValueChange={(value) => { setError(null); setLoadingWorkspace(true); setPeriod((current) => ({ year: current?.year ?? year, month: Number(value) })); }}>
              <SelectTrigger id="roster-month"><SelectValue /></SelectTrigger>
              <SelectContent>
                {MONTHS.map((name, index) => (
                  <SelectItem key={name} value={String(index + 1)}>{name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roster-year">Year</Label>
            <Input id="roster-year" type="number" min={1900} max={2200} value={year} onChange={(event) => { setError(null); setLoadingWorkspace(true); setPeriod((current) => ({ year: Number(event.target.value), month: current?.month ?? month })); }} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roster-scope">Brand–Process</Label>
            <Select value={scopeId || undefined} onValueChange={(value) => { setError(null); setScopeId(value); }}>
              <SelectTrigger id="roster-scope"><SelectValue placeholder="Select Brand–Process" /></SelectTrigger>
              <SelectContent>
                {(workspace?.scopes ?? []).map((scope) => (
                  <SelectItem key={scope.id} value={scope.id}>
                    {scope.brandName} — {scope.processName} ({scope.staffingMode})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="roster-version">Roster version</Label>
            <Select value={selectedRosterId || undefined} onValueChange={(value) => { setError(null); setRosterId(value); }}>
              <SelectTrigger id="roster-version"><SelectValue placeholder="Select version" /></SelectTrigger>
              <SelectContent>
                {visibleRosters.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    v{item.version} · {item.status.replaceAll("_", " ")} · {item.entryCount} entries
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-wrap gap-2">
            {currentDraft ? (
              <Button disabled={busy} onClick={() => void openRegenerationPreview(true)}>
                <RefreshCw className="mr-1.5 h-4 w-4" /> Preview &amp; Regenerate draft
              </Button>
            ) : currentPublished ? (
              <div className="max-w-xs text-xs text-muted-foreground">
                Version {currentPublished.version} is published. Archive it explicitly before generating a replacement.
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Button disabled={busy || !scopeId} onClick={() => startGeneration()}>
                  <CalendarDays className="mr-1.5 h-4 w-4" /> Generate draft
                </Button>
                <Button variant="outline" disabled={busy || !workspace?.scopes.length} onClick={() => setConfirmAction({ type: "organization-generate" })}>
                  <Users className="mr-1.5 h-4 w-4" /> Generate all scopes
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {organizationResult?.year === year && organizationResult.month === month && (
        <OrganizationGenerationSummary
          result={organizationResult}
          onOpenRoster={(scopeIdToOpen, id) => {
            setScopeId(scopeIdToOpen);
            setRosterId(id);
          }}
        />
      )}

      {!workspace?.scopes.length ? (
        <Card className="border-border bg-white shadow-xs">
          <EmptyStateBlock
            title="No active Brand–Process scopes"
            description="Activate a Brand, Process, and Brand–Process configuration and add its Working Rules and Employee Assignments before generating a roster."
          />
        </Card>
      ) : loadingDetail && selectedRosterId ? (
        <LoadingStateCard label="Loading roster and validating its schedule..." />
      ) : loadingPreview && !detail ? (
        <LoadingStateCard label="Calculating operating requirements and current availability..." />
      ) : !detail ? (
        <div className="space-y-4">
          {preview && <RequirementsPreview analysis={preview.analysis} />}
          <Card className="border-border bg-white shadow-xs">
            <EmptyStateBlock
              title="No roster draft for this scope and month"
              description="Review the operating requirements above, then generate a draft to calculate employee coverage and identify unresolved constraints."
            />
          </Card>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-slate-900">{detail.title ?? `${MONTHS[detail.month - 1]} ${detail.year}`}</h3>
              <Badge variant="outline" className={statusClass(detail.status)}>{detail.status.replaceAll("_", " ")}</Badge>
              <Badge variant="outline" className="border-slate-200 bg-white text-slate-700">Version {detail.version}</Badge>
              {detail.approvedBy && detail.approvedAt && (
                <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-emerald-800">
                  <UserCheck className="mr-1 h-3 w-3" />
                  Approved by {detail.approvedBy.name}
                </Badge>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={`/api/reports/export?type=roster&rosterId=${detail.id}`} download>
                  <Download className="mr-1.5 h-4 w-4" /> Export Excel (.xlsx)
                </a>
              </Button>
              {canEdit && <Button variant="outline" disabled={busy} onClick={validateCurrent}><ShieldCheck className="mr-1.5 h-4 w-4" /> Validate draft</Button>}
              {detail.status === RosterStatus.UNDER_REVIEW && (
                <>
                  <Button
                    variant="outline"
                    disabled={busy || criticalCount > 0}
                    onClick={() => {
                      setDialogError(null);
                      setApprovalActorId(detail.availableReviewers[0]?.id ?? "");
                      setApprovalNotes("");
                      setApprovalDialogMode("APPROVE");
                    }}
                  >
                    <UserCheck className="mr-1.5 h-4 w-4" /> {detail.approvedAt ? "Update Approval" : "Approve for Publish"}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => {
                      setDialogError(null);
                      setApprovalActorId(detail.availableReviewers[0]?.id ?? "");
                      setApprovalNotes("");
                      setApprovalDialogMode("RETURN_TO_DRAFT");
                    }}
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" /> Return to Draft
                  </Button>
                  <Button disabled={busy || criticalCount > 0} onClick={() => setConfirmAction({ type: "publish" })}>
                    <Check className="mr-1.5 h-4 w-4" /> Publish roster
                  </Button>
                </>
              )}
              {detail.status === RosterStatus.PUBLISHED && (
                <Button variant="outline" disabled={busy} onClick={() => setConfirmAction({ type: "archive" })}>
                  <Archive className="mr-1.5 h-4 w-4" /> Archive published version
                </Button>
              )}
            </div>
          </div>

          {detail.status === RosterStatus.UNDER_REVIEW && (
            <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-blue-900">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <strong>Review &amp; Approval Governance:</strong>{" "}
                  {detail.approvedBy && detail.approvedAt
                    ? `Signed off by ${detail.approvedBy.name} (${detail.approvedBy.employeeCode}) on ${new Date(detail.approvedAt).toLocaleString()}. Ready to publish.`
                    : "Validation passed with 0 critical conflicts. Record a reviewer sign-off or publish directly."}
                </div>
                <span className="text-[11px] text-blue-700">
                  Note: Reviewer identity is selected manually (no RBAC login in this assessment build).
                </span>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
            <MetricCard label="Employees" value={detail.analysis.totalEmployees} icon={<Users className="h-4 w-4" />} />
            <MetricCard label="Scheduled shifts" value={detail.analysis.totalScheduledShifts} icon={<Clock3 className="h-4 w-4" />} />
            <MetricCard label="Operating days" value={detail.analysis.workingDays} icon={<CalendarDays className="h-4 w-4" />} />
            <MetricCard label="Coverage" value={formatCoveragePercentage(detail.analysis.coveragePercentage)} icon={<Check className="h-4 w-4" />} />
            <MetricCard label="Conflicts" value={conflictCount} icon={<CircleAlert className="h-4 w-4" />} />
            <MetricCard label="Critical" value={criticalCount} icon={<CircleAlert className="h-4 w-4 text-red-600" />} critical={criticalCount > 0} />
          </div>

          {criticalCount > 0 && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              Publishing is blocked until all {criticalCount} critical conflict(s) are corrected. Warnings remain visible during review.
            </div>
          )}

          <Tabs defaultValue={initialView}>
            <TabsList>
              <TabsTrigger value="schedule">Schedule & coverage</TabsTrigger>
              <TabsTrigger value="conflicts">Conflicts ({conflictCount})</TabsTrigger>
              <TabsTrigger value="history">Audit history ({detail.changeLogs.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="schedule" className="space-y-4">
              <CoverageTable days={detail.analysis.days} />
              <Card className="border-border bg-white shadow-xs">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-sm">Employee schedule</CardTitle>
                    <CardDescription>Scheduled shifts and availability markers for this Brand–Process.</CardDescription>
                  </div>
                  {canEdit && (
                    <Button size="sm" onClick={() => {
                      const nextDate = detail.analysis.days.find((day) => day.operating && !day.covered)?.date ?? detail.analysis.days.find((day) => day.operating)?.date ?? "";
                      setDialogError(null);
                      setEntryDate(nextDate);
                      setEntryEmployeeId("");
                      setEntryDialogOpen(true);
                      if (nextDate) void loadBackupSuggestions(detail.id, nextDate);
                    }}>
                      <UserRoundPlus className="mr-1.5 h-4 w-4" /> Add shift
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-2 sm:grid-cols-4">
                    <div className="relative sm:col-span-2">
                      <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                      <Input className="pl-8" value={employeeSearch} onChange={(event) => setEmployeeSearch(event.target.value)} placeholder="Search employee, ID, pod" aria-label="Search roster employees" />
                    </div>
                    <Input type="date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} aria-label="Filter by shift date" />
                    <div className="flex gap-2">
                      <Select value={entryStatusFilter} onValueChange={setEntryStatusFilter}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">All entry statuses</SelectItem>
                          {Object.values(RosterEntryStatus).map((status) => <SelectItem key={status} value={status}>{statusLabel(status)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      {(employeeSearch || dateFilter || entryStatusFilter !== "all") && (
                        <Button variant="ghost" size="sm" onClick={() => { setEmployeeSearch(""); setDateFilter(""); setEntryStatusFilter("all"); }}>
                          Clear
                        </Button>
                      )}
                    </div>
                  </div>
                  <ScheduleTable
                    entries={filteredEntries}
                    timeZone={selectedScope?.timezone}
                    canEdit={Boolean(canEdit)}
                    onReassign={(entry) => {
                      setDialogError(null);
                      setReassignEntry(entry);
                      setEntryEmployeeId("");
                      void loadBackupSuggestions(detail.id, entry.shiftDate, entry.employeeId);
                    }}
                    onEdit={(entry) => {
                      const timeZone = workspace?.scopes.find((scope) => scope.id === entry.brandProcessId)?.timezone ?? selectedScope?.timezone ?? "UTC";
                      setDialogError(null);
                      setEditEntry(entry);
                      setEditDate(entry.shiftDate);
                      setEditStartTime(inputClock(entry.shiftStart, timeZone));
                      setEditEndTime(inputClock(entry.shiftEnd, timeZone));
                    }}
                    onCancel={(entry) => setConfirmAction({ type: "cancel-entry", entry })}
                  />
                </CardContent>
              </Card>
            </TabsContent>
            <TabsContent value="conflicts">
              <ConflictsTable
                conflicts={filteredConflicts}
                employees={detail.employees}
                severity={conflictSeverityFilter}
                type={conflictTypeFilter}
                employee={conflictEmployeeFilter}
                date={conflictDateFilter}
                onSeverity={setConflictSeverityFilter}
                onType={setConflictTypeFilter}
                onEmployee={setConflictEmployeeFilter}
                onDate={setConflictDateFilter}
              />
            </TabsContent>
            <TabsContent value="history">
              <Card className="border-border bg-white shadow-xs">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="text-sm">Roster audit history ({filteredChangeLogs.length})</CardTitle>
                    <CardDescription>Before/after diffs, affected employee, date, process, actor, reason, and timestamp.</CardDescription>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="relative w-52">
                      <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                      <Input
                        className="h-8 pl-8 text-xs"
                        placeholder="Search employee, reason..."
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                      />
                    </div>
                    <Select value={historyTypeFilter} onValueChange={setHistoryTypeFilter}>
                      <SelectTrigger className="h-8 w-40 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All change types</SelectItem>
                        <SelectItem value="ROSTER_CREATED">Roster created</SelectItem>
                        <SelectItem value="ENTRY_ADDED">Entry added</SelectItem>
                        <SelectItem value="ENTRY_UPDATED">Entry updated</SelectItem>
                        <SelectItem value="ENTRY_REMOVED">Entry removed</SelectItem>
                        <SelectItem value="STATUS_CHANGED">Status changed</SelectItem>
                        <SelectItem value="PUBLISHED">Published</SelectItem>
                        <SelectItem value="ARCHIVED">Archived</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </CardHeader>
                <CardContent>
                  {filteredChangeLogs.length === 0 ? (
                    <EmptyStateBlock title="No matching audit events" description="Roster changes matching these filters will appear here." />
                  ) : (
                    <ol className="space-y-3">
                      {filteredChangeLogs.map((log) => {
                        const diffLabel = formatAuditDiff(log.previousValue, log.updatedValue, selectedScope?.timezone);
                        return (
                          <li key={log.id} className="flex flex-col gap-1 border-l-2 border-cyan-300 pl-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge variant="outline" className="text-[10px]">
                                  {log.changeType.replaceAll("_", " ")}
                                </Badge>
                                {log.fieldChanged && (
                                  <span className="text-[11px] font-medium text-slate-600">{log.fieldChanged}</span>
                                )}
                                {log.actorName && (
                                  <span className="text-[11px] text-cyan-800">· Actor: {log.actorName}</span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-slate-800">{log.reason}</p>
                              {diffLabel && (
                                <p className="inline-block rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                                  {diffLabel}
                                </p>
                              )}
                            </div>
                            <time className="shrink-0 text-xs text-muted-foreground">{new Date(log.changedAt).toLocaleString()}</time>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </>
      )}
        </TabsContent>
      </Tabs>

      <Dialog open={entryDialogOpen} onOpenChange={(open) => { setEntryDialogOpen(open); if (!open) setDialogError(null); }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Add an eligible shift</DialogTitle>
            <DialogDescription>Server validation checks the Working Rule, assignment, leave, weekly off, capacity, rest, and overlap constraints.</DialogDescription>
          </DialogHeader>
          {dialogError && <StatusBanner variant="error" message={dialogError} />}
          <EntryForm
            date={entryDate}
            employeeId={entryEmployeeId}
            employees={detail?.employees ?? []}
            operatingDays={detail?.analysis.days.filter((day) => day.operating).map((day) => day.date) ?? []}
            onDate={(nextDate) => {
              setEntryDate(nextDate);
              if (detail?.id && nextDate) void loadBackupSuggestions(detail.id, nextDate);
            }}
            onEmployee={setEntryEmployeeId}
          />
          <BackupSuggestionsList
            report={backupSuggestions}
            loading={loadingBackups}
            selectedEmployeeId={entryEmployeeId}
            onSelectEmployee={setEntryEmployeeId}
          />
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setEntryDialogOpen(false)}>Cancel</Button>
            <Button disabled={busy || !entryDate || !entryEmployeeId} onClick={addShift}>{busy ? "Saving…" : "Add shift"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(reassignEntry)} onOpenChange={(open) => { if (!open) { setReassignEntry(null); setDialogError(null); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Reassign scheduled shift</DialogTitle>
            <DialogDescription>{reassignEntry ? `${reassignEntry.shiftDate} · ${reassignEntry.brandName} — ${reassignEntry.processName}` : "Choose a replacement employee."}</DialogDescription>
          </DialogHeader>
          {dialogError && <StatusBanner variant="error" message={dialogError} />}
          <div className="space-y-1.5">
            <Label>Employee</Label>
            <EmployeeSelect employees={detail?.employees ?? []} value={entryEmployeeId} onChange={setEntryEmployeeId} excludeId={reassignEntry?.employeeId} />
          </div>
          <BackupSuggestionsList
            report={backupSuggestions}
            loading={loadingBackups}
            selectedEmployeeId={entryEmployeeId}
            onSelectEmployee={setEntryEmployeeId}
          />
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setReassignEntry(null)}>Cancel</Button>
            <Button disabled={busy || !entryEmployeeId} onClick={saveReassignment}>{busy ? "Saving…" : "Reassign shift"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={regenPreviewOpen} onOpenChange={(open) => { if (!busy) { setRegenPreviewOpen(open); if (!open) setDialogError(null); } }}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Controlled Draft Regeneration Preview</DialogTitle>
            <DialogDescription>
              Review exactly what will change before confirming. Unaffected schedules and valid manual overrides are preserved.
            </DialogDescription>
          </DialogHeader>
          {dialogError && <StatusBanner variant="error" message={dialogError} />}
          {loadingRegenPreview ? (
            <LoadingStateCard label="Calculating before/after schedule diff..." />
          ) : regenPreview ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-slate-50 p-3 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={preserveManualOverrides}
                    onChange={(e) => void openRegenerationPreview(e.target.checked)}
                  />
                  Preserve valid manual overrides ({regenPreview.summary.manualOverridesPreserved} preserved
                  {regenPreview.summary.manualOverridesAtRisk > 0 ? `, ${regenPreview.summary.manualOverridesAtRisk} at risk` : ""})
                </label>
                <span className="text-muted-foreground">{regenPreview.scopeLabel}</span>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border p-3 text-xs">
                  <p className="text-muted-foreground">Unaffected / Preserved</p>
                  <p className="mt-1 text-lg font-semibold text-slate-900">{regenPreview.summary.preservedCount}</p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 text-xs">
                  <p className="text-emerald-800">Shifts to Add</p>
                  <p className="mt-1 text-lg font-semibold text-emerald-900">+{regenPreview.summary.addedCount}</p>
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-3 text-xs">
                  <p className="text-amber-800">Shifts to Cancel</p>
                  <p className="mt-1 text-lg font-semibold text-amber-900">-{regenPreview.summary.removedCount}</p>
                </div>
              </div>

              <div className="grid gap-3 rounded-lg border border-border p-3 text-xs sm:grid-cols-2">
                <div>
                  <p className="font-semibold text-slate-700">Before Regeneration</p>
                  <p className="mt-1 text-slate-600">
                    {regenPreview.before.scheduledShifts} shifts · {regenPreview.before.coveredSlots}/{regenPreview.before.requiredSlots} slots ({formatCoveragePercentage(regenPreview.before.coveragePercentage)}) · {regenPreview.before.criticalConflicts} critical
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-slate-900">After Regeneration</p>
                  <p className="mt-1 text-slate-800">
                    {regenPreview.after.scheduledShifts} shifts · {regenPreview.after.coveredSlots}/{regenPreview.after.requiredSlots} slots ({formatCoveragePercentage(regenPreview.after.coveragePercentage)}) · {regenPreview.after.criticalConflicts} critical
                  </p>
                </div>
              </div>

              {(regenPreview.addedEntries.length > 0 || regenPreview.removedEntries.length > 0) && (
                <div className="max-h-52 space-y-2 overflow-y-auto rounded-lg border border-border p-3 text-xs">
                  {regenPreview.removedEntries.map((item, idx) => (
                    <div key={`rem-${idx}`} className="flex items-center justify-between gap-2 text-red-800">
                      <span>− {item.shiftDate} · {item.employeeName} ({item.entryStatus})</span>
                      <span className="text-[11px] text-red-600">{item.reason}</span>
                    </div>
                  ))}
                  {regenPreview.addedEntries.map((item, idx) => (
                    <div key={`add-${idx}`} className="flex items-center justify-between gap-2 text-emerald-800">
                      <span>+ {item.shiftDate} · {item.employeeName} ({item.entryStatus})</span>
                      <span className="text-[11px] text-emerald-700">{item.reason}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="regen-reason">Audit reason</Label>
                <Input
                  id="regen-reason"
                  placeholder="e.g., Recalculated after updating leave and working rules"
                  value={regenReason}
                  onChange={(e) => setRegenReason(e.target.value)}
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setRegenPreviewOpen(false)}>Cancel</Button>
            <Button
              disabled={busy || loadingRegenPreview || !regenPreview}
              onClick={() => void applyControlledRegeneration()}
            >
              {busy ? "Applying…" : "Confirm & Apply Regeneration"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(approvalDialogMode)} onOpenChange={(open) => { if (!open && !busy) { setApprovalDialogMode(null); setDialogError(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {approvalDialogMode === "APPROVE" ? "Approve Roster for Publishing" : "Return Roster to Draft"}
            </DialogTitle>
            <DialogDescription>
              {approvalDialogMode === "APPROVE"
                ? "Record reviewer sign-off before publishing. All actions are captured in the roster audit history."
                : "Return this roster to DRAFT status with feedback for further edits."}
            </DialogDescription>
          </DialogHeader>
          {dialogError && <StatusBanner variant="error" message={dialogError} />}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Reviewer</Label>
              <Select value={approvalActorId} onValueChange={setApprovalActorId}>
                <SelectTrigger><SelectValue placeholder="Select reviewer" /></SelectTrigger>
                <SelectContent>
                  {(detail?.availableReviewers ?? []).map((rev) => (
                    <SelectItem key={rev.id} value={rev.id}>
                      {rev.employeeCode} — {rev.name} ({rev.designation})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="approval-notes">
                {approvalDialogMode === "RETURN_TO_DRAFT" ? "Reason / Required Changes *" : "Approval Notes (optional)"}
              </Label>
              <Input
                id="approval-notes"
                placeholder={approvalDialogMode === "RETURN_TO_DRAFT" ? "Describe changes needed..." : "Verified coverage and rest periods"}
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setApprovalDialogMode(null)}>Cancel</Button>
            <Button
              disabled={busy || !approvalActorId || (approvalDialogMode === "RETURN_TO_DRAFT" && !approvalNotes.trim())}
              variant={approvalDialogMode === "RETURN_TO_DRAFT" ? "destructive" : "default"}
              onClick={() => void submitApprovalDecision()}
            >
              {busy ? "Saving…" : approvalDialogMode === "APPROVE" ? "Confirm Approval" : "Return to Draft"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editEntry)} onOpenChange={(open) => { if (!open) { setEditEntry(null); setDialogError(null); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit shift date and time</DialogTitle>
            <DialogDescription>
              {editEntry ? `${editEntry.employeeName} · ${editEntry.brandName} — ${editEntry.processName}. The shift must remain inside that date’s active Working Rule window and provide its required daily hours.` : "Update the scheduled shift."}
            </DialogDescription>
          </DialogHeader>
          {dialogError && <StatusBanner variant="error" message={dialogError} />}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-shift-date">Date</Label>
              <Input id="edit-shift-date" type="date" min={`${detail?.year}-${String(detail?.month ?? 1).padStart(2, "0")}-01`} max={`${detail?.year}-${String(detail?.month ?? 1).padStart(2, "0")}-${new Date(Date.UTC(detail?.year ?? year, detail?.month ?? month, 0)).getUTCDate()}`} value={editDate} onChange={(event) => setEditDate(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-shift-start">Start time</Label>
              <Input id="edit-shift-start" type="time" value={editStartTime} onChange={(event) => setEditStartTime(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-shift-end">End time</Label>
              <Input id="edit-shift-end" type="time" value={editEndTime} onChange={(event) => setEditEndTime(event.target.value)} />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">The server checks assignment, calendar, availability, capacity, overlaps and rest before saving. Coverage is recalculated, and the roster returns to draft for review.</p>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setEditEntry(null)}>Cancel</Button>
            <Button disabled={busy || !editDate || !editStartTime || !editEndTime} onClick={saveScheduleEdit}>{busy ? "Saving…" : "Save shift"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmAction)}
        onOpenChange={(open) => !open && !busy && setConfirmAction(null)}
        title={confirmTitle(confirmAction)}
        description={confirmDescription(confirmAction, detail?.analysis.conflicts ?? [])}
        confirmLabel={confirmLabel(confirmAction)}
        destructive={confirmAction?.type === "archive" || confirmAction?.type === "cancel-entry"}
        pending={busy}
        onConfirm={confirmCurrentAction}
      />
    </div>
  );
}

function confirmTitle(action: ConfirmAction) {
  switch (action?.type) {
    case "organization-generate": return "Generate organization-wide drafts?";
    case "regenerate": return "Regenerate this draft?";
    case "publish": return "Publish this roster?";
    case "archive": return "Archive this published roster?";
    case "cancel-entry": return "Cancel this shift?";
    default: return "Confirm roster action";
  }
}

function confirmDescription(action: ConfirmAction, conflicts: RosterConflict[]) {
  switch (action?.type) {
    case "organization-generate": return "This creates coordinated drafts for every active Brand–Process. Shared employee capacity is scheduled across scopes. If a draft or published roster already exists for any included scope, generation stops without creating drafts.";
    case "regenerate": return "Generated entries will be cancelled in the audit history and recalculated from current database records. Drafts with manual overrides cannot be regenerated.";
    case "publish": return `This publishes the reviewed version for use. ${conflicts.filter((item) => item.severity === "WARNING").length} warning(s) will remain visible.`;
    case "archive": return "The published version becomes read-only and is no longer the active published version for this scope and month.";
    case "cancel-entry": return `Cancel ${action.entry.employeeName}'s ${action.entry.shiftDate} shift? The entry remains in the audit history and coverage will be recalculated.`;
    default: return "Review this roster action before confirming.";
  }
}

function confirmLabel(action: ConfirmAction) {
  if (action?.type === "organization-generate") return "Generate all drafts";
  if (action?.type === "regenerate") return "Regenerate draft";
  if (action?.type === "publish") return "Publish roster";
  if (action?.type === "archive") return "Archive roster";
  if (action?.type === "cancel-entry") return "Cancel shift";
  return "Confirm";
}

function MetricCard({
  label,
  value,
  icon,
  critical = false,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  critical?: boolean;
}) {
  return (
    <Card className={`border-border bg-white shadow-xs ${critical ? "border-red-200" : ""}`}>
      <CardContent className="flex items-center justify-between gap-2 p-4">
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className={`mt-1 text-xl font-semibold ${critical ? "text-red-700" : "text-slate-900"}`}>{value}</p>
        </div>
        <span className={`rounded-lg p-2 ${critical ? "bg-red-50 text-red-700" : "bg-cyan-50 text-cyan-700"}`}>{icon}</span>
      </CardContent>
    </Card>
  );
}

function CoverageTable({ days }: { days: RosterDetailDTO["analysis"]["days"] }) {
  const operating = days.filter((day) => day.operating || day.dayStatus === "CONFIGURATION_MISSING");
  return (
    <Card className="border-border bg-white shadow-xs">
      <CardHeader>
        <CardTitle className="text-sm">Daily staffing coverage</CardTitle>
        <CardDescription>Non-operating dates are shown in the employee schedule as availability markers when applicable.</CardDescription>
      </CardHeader>
      <CardContent>
        {operating.length === 0 ? (
          <EmptyStateBlock title="No configured operating days" description="Check the effective Working Rules for this month." />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead><TableHead>Operating window</TableHead><TableHead>Status</TableHead><TableHead>Coverage</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {operating.map((day) => (
                <TableRow key={day.date}>
                  <TableCell className="font-medium">{day.date} · {day.dayLabel}</TableCell>
                  <TableCell>{day.startTime && day.endTime ? `${day.startTime}–${day.endTime}` : "—"}</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={
                        day.dayStatus === "CONFIGURATION_MISSING"
                          ? "border-red-200 bg-red-50 text-red-800"
                          : day.dayStatus === "HOLIDAY"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : day.dayStatus === "CLOSED"
                              ? "border-slate-200 bg-slate-100 text-slate-700"
                              : day.covered
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-red-200 bg-red-50 text-red-800"
                      }
                    >
                      {day.dayStatus === "CONFIGURATION_MISSING"
                        ? "Missing working rule"
                        : day.dayStatus === "HOLIDAY"
                          ? "Holiday"
                          : day.dayStatus === "CLOSED"
                            ? "Closed"
                            : day.covered
                              ? "Covered"
                              : "Uncovered"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {day.dayStatus === "CONFIGURATION_MISSING"
                      ? "N/A (no rule)"
                      : `${day.scheduledStaff} / ${day.requiredStaff}${day.requiredStaff > 0 ? " staff" : ""}`}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function RequirementsPreview({ analysis }: { analysis: RosterDetailDTO["analysis"] }) {
  const critical = analysis.conflicts.filter((conflict) => conflict.severity === "CRITICAL");
  const previewConflicts = analysis.conflicts.slice(0, 8);
  return (
    <Card className="border-border bg-white shadow-xs">
      <CardHeader>
        <CardTitle className="text-sm">Read-only operating requirements preview</CardTitle>
        <CardDescription>Current rules and availability for this month and Brand–Process. Generating a draft saves the deterministic result and its audit event.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Assigned employees" value={analysis.totalEmployees} icon={<Users className="h-4 w-4" />} />
          <MetricCard label="Operating days" value={analysis.workingDays} icon={<CalendarDays className="h-4 w-4" />} />
          <MetricCard label="Required shift slots" value={analysis.requiredSlots} icon={<Clock3 className="h-4 w-4" />} />
          <MetricCard label="Current conflicts" value={`${critical.length} critical / ${analysis.conflicts.length} total`} icon={<CircleAlert className="h-4 w-4" />} critical={critical.length > 0} />
        </div>
        <CoverageTable days={analysis.days} />
        {previewConflicts.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">Requirements to resolve or review</h4>
            {previewConflicts.map((conflict) => (
              <div key={conflict.key} className="rounded-lg border border-border p-3">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={conflictClass(conflict.severity)}>{conflict.severity}</Badge>
                  <span className="text-xs font-medium text-slate-600">{conflict.type.replaceAll("_", " ")}</span>
                  {conflict.date && <span className="text-xs text-muted-foreground">{conflict.date}</span>}
                </div>
                <p className="text-sm font-medium text-slate-900">{conflict.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">{conflict.correctiveAction}</p>
              </div>
            ))}
            {analysis.conflicts.length > previewConflicts.length && (
              <p className="text-xs text-muted-foreground">{analysis.conflicts.length - previewConflicts.length} additional finding(s) will appear in the generated roster review.</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function OrganizationGenerationSummary({
  result,
  onOpenRoster,
}: {
  result: OrganizationRosterGenerationDTO;
  onOpenRoster: (scopeId: string, rosterId: string) => void;
}) {
  const critical = result.analysis.conflicts.filter((conflict) => conflict.severity === "CRITICAL").length;
  return (
    <Card className="border-cyan-200 bg-cyan-50/30 shadow-xs">
      <CardHeader>
        <CardTitle className="text-sm">Organization-wide generation summary</CardTitle>
        <CardDescription>
          Coordinated draft batch · {result.rosters.length} active Brand–Process scope(s) · shared employee capacity was considered across the batch.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Combined coverage" value={formatCoveragePercentage(result.analysis.coveragePercentage)} icon={<Check className="h-4 w-4" />} />
          <MetricCard label="Covered / required slots" value={`${result.analysis.coveredSlots} / ${result.analysis.requiredSlots}`} icon={<CalendarDays className="h-4 w-4" />} />
          <MetricCard label="Scheduled shifts" value={result.analysis.totalScheduledShifts} icon={<Clock3 className="h-4 w-4" />} />
          <MetricCard label="Critical conflicts" value={critical} icon={<CircleAlert className="h-4 w-4" />} critical={critical > 0} />
        </div>
        <div className="overflow-x-auto rounded-md border bg-white">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Brand–Process</TableHead><TableHead>Mode</TableHead><TableHead>Coverage</TableHead><TableHead>Shifts</TableHead><TableHead>Critical</TableHead><TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.scopes.map((scope) => (
                <TableRow key={scope.brandProcessId}>
                  <TableCell className="font-medium">{scope.brandName} — {scope.processName}</TableCell>
                  <TableCell>{scope.staffingMode}</TableCell>
                  <TableCell>{scope.coveredSlots} / {scope.requiredSlots} · {formatCoveragePercentage(scope.coveragePercentage)}</TableCell>
                  <TableCell>{scope.scheduledShifts}</TableCell>
                  <TableCell>{scope.criticalConflicts}</TableCell>
                  <TableCell>
                    <Button variant="outline" size="sm" onClick={() => onOpenRoster(scope.brandProcessId, scope.rosterId)}>Open draft</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {result.analysis.conflicts.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-900">Combined conflicts by responsible scope</h4>
            {result.analysis.conflicts.slice(0, 12).map((conflict) => (
              <div key={conflict.key} className="rounded-lg border bg-white p-3">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="outline" className={conflictClass(conflict.severity)}>{conflict.severity}</Badge>
                  <span className="text-xs font-medium text-slate-600">{conflict.brandName} — {conflict.processName}</span>
                  <span className="text-xs text-muted-foreground">{conflict.type.replaceAll("_", " ")}</span>
                  {conflict.date && <span className="text-xs text-muted-foreground">{conflict.date}</span>}
                </div>
                <p className="text-sm font-medium text-slate-900">{conflict.message}</p>
                <p className="mt-1 text-xs text-muted-foreground">{conflict.correctiveAction}</p>
              </div>
            ))}
            {result.analysis.conflicts.length > 12 && <p className="text-xs text-muted-foreground">{result.analysis.conflicts.length - 12} additional conflicts appear in the individual draft reviews.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ScheduleTable({
  entries,
  timeZone,
  canEdit,
  onReassign,
  onEdit,
  onCancel,
}: {
  entries: RosterEntryDTO[];
  timeZone?: string;
  canEdit: boolean;
  onReassign: (entry: RosterEntryDTO) => void;
  onEdit: (entry: RosterEntryDTO) => void;
  onCancel: (entry: RosterEntryDTO) => void;
}) {
  if (!entries.length) {
    return <EmptyStateBlock title="No matching schedule rows" description="Change the filters or add an eligible shift to the draft." />;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Employee</TableHead><TableHead>Pod</TableHead><TableHead>Brand</TableHead><TableHead>Process</TableHead><TableHead>Date</TableHead><TableHead>Shift</TableHead><TableHead>Status</TableHead>{canEdit && <TableHead>Actions</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {entries.map((entry) => (
          <TableRow key={entry.id}>
            <TableCell><div className="font-medium text-slate-900">{entry.employeeName}</div><div className="text-xs text-muted-foreground">{entry.employeeCode}</div></TableCell>
            <TableCell>{entry.podName ?? "—"}</TableCell>
            <TableCell>{entry.brandName}</TableCell>
            <TableCell>{entry.processName}</TableCell>
            <TableCell>{entry.shiftDate}</TableCell>
            <TableCell>{entry.entryStatus === RosterEntryStatus.SCHEDULED ? `${formatTime(entry.shiftStart, timeZone)}–${formatTime(entry.shiftEnd, timeZone)}` : "—"}</TableCell>
            <TableCell>
              <Badge variant="outline" className={entry.entryStatus === RosterEntryStatus.SCHEDULED ? "border-cyan-200 bg-cyan-50 text-cyan-800" : entry.entryStatus === RosterEntryStatus.CANCELLED ? "border-slate-200 bg-slate-100 text-slate-600" : "border-amber-200 bg-amber-50 text-amber-800"}>
                {statusLabel(entry.entryStatus)}
              </Badge>
              {entry.isOverride && <span className="ml-1 text-[10px] text-muted-foreground">Manual</span>}
              {entry.notes && <div className="mt-1 max-w-sm text-xs text-muted-foreground">{entry.notes}</div>}
            </TableCell>
            {canEdit && (
              <TableCell>
                {entry.entryStatus === RosterEntryStatus.SCHEDULED && (
                  <div className="flex gap-1">
                    <Button variant="outline" size="sm" onClick={() => onEdit(entry)}>Edit date/time</Button>
                    <Button variant="outline" size="sm" onClick={() => onReassign(entry)}>Reassign</Button>
                    <Button variant="ghost" size="sm" className="text-red-700 hover:bg-red-50" onClick={() => onCancel(entry)}>Cancel</Button>
                  </div>
                )}
              </TableCell>
            )}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function BackupSuggestionsList({
  report,
  loading,
  selectedEmployeeId,
  onSelectEmployee,
}: {
  report: BackupSuggestionReport | null;
  loading: boolean;
  selectedEmployeeId: string;
  onSelectEmployee: (id: string) => void;
}) {
  if (loading) {
    return (
      <div className="rounded-lg border border-border bg-slate-50 p-3 text-xs text-muted-foreground">
        Evaluating eligible backup employees, capacity, rest windows, and availability...
      </div>
    );
  }
  if (!report) return null;

  return (
    <div className="space-y-2 rounded-lg border border-border bg-slate-50/70 p-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-900">
          Backup &amp; Eligibility Suggestions ({report.shiftDate})
        </span>
        <span className="text-muted-foreground">
          {report.eligibleCount} eligible · {report.unavailableCount} unavailable
        </span>
      </div>
      {report.candidates.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          No assigned employees found for this Brand–Process.
        </p>
      ) : (
        <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
          {report.candidates.map((c) => {
            const isSelected = c.employeeId === selectedEmployeeId;
            return (
              <div
                key={c.employeeId}
                className={`rounded-md border p-2 text-xs ${
                  isSelected
                    ? "border-cyan-500 bg-cyan-50/60"
                    : c.eligible
                      ? "border-emerald-200 bg-white"
                      : "border-slate-200 bg-slate-50/80 opacity-85"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {c.rank !== null && (
                      <Badge variant="outline" className="border-emerald-300 bg-emerald-50 text-[10px] text-emerald-800">
                        Rank #{c.rank} · {c.score}
                      </Badge>
                    )}
                    <span className="font-semibold text-slate-900">
                      {c.employeeName} ({c.employeeCode})
                    </span>
                    <Badge variant="secondary" className="text-[10px]">
                      {c.assignmentRole ?? "N/A"} · {c.allocationPercentage}%
                    </Badge>
                  </div>
                  {c.eligible ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={isSelected ? "default" : "outline"}
                      className="h-6 px-2 text-[11px]"
                      onClick={() => onSelectEmployee(c.employeeId)}
                    >
                      {isSelected ? "Selected" : "Select"}
                    </Button>
                  ) : (
                    <Badge variant="outline" className="border-red-200 bg-red-50 text-[10px] text-red-800">
                      Unavailable
                    </Badge>
                  )}
                </div>
                <p className="mt-1 text-[11px] text-slate-600">
                  Weekly: {c.weeklyHoursUsed}/{c.weeklyCapacityHours}h used ({c.remainingWeeklyHours}h free) · Scope headroom: {c.remainingScopeHours}h
                </p>
                {c.eligible ? (
                  <p className="mt-0.5 text-[11px] text-emerald-800">{c.reasons.join(" ")}</p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-red-700">{c.blockingReasons.join(" ")}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
      {report.crossProcessUnassigned.length > 0 && (
        <div className="border-t border-border pt-2 text-[11px] text-muted-foreground">
          <span className="font-medium text-slate-700">Cross-brand peers (same process, unassigned here): </span>
          {report.crossProcessUnassigned
            .slice(0, 4)
            .map((p) => `${p.employeeName} (${p.reasons[0]})`)
            .join(" · ")}
        </div>
      )}
    </div>
  );
}

function EmployeeSelect({
  employees,
  value,
  onChange,
  excludeId,
}: {
  employees: RosterDetailDTO["employees"];
  value: string;
  onChange: (value: string) => void;
  excludeId?: string;
}) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder="Select an employee" /></SelectTrigger>
      <SelectContent>
        {employees.filter((employee) => employee.id !== excludeId).map((employee) => (
          <SelectItem key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}{employee.podName ? ` · ${employee.podName}` : ""}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function EntryForm({
  date,
  employeeId,
  employees,
  operatingDays,
  onDate,
  onEmployee,
}: {
  date: string;
  employeeId: string;
  employees: RosterDetailDTO["employees"];
  operatingDays: string[];
  onDate: (date: string) => void;
  onEmployee: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="add-shift-date">Operating date</Label>
        <Input id="add-shift-date" type="date" value={date} onChange={(event) => onDate(event.target.value)} />
        <p className="text-xs text-muted-foreground">Configured operating dates: {operatingDays.length ? operatingDays.join(", ") : "none"}</p>
      </div>
      <div className="space-y-1.5">
        <Label>Employee</Label>
        <EmployeeSelect employees={employees} value={employeeId} onChange={onEmployee} />
      </div>
    </div>
  );
}

function ConflictsTable({
  conflicts,
  employees,
  severity,
  type,
  employee,
  date,
  onSeverity,
  onType,
  onEmployee,
  onDate,
}: {
  conflicts: RosterConflict[];
  employees: RosterDetailDTO["employees"];
  severity: string;
  type: string;
  employee: string;
  date: string;
  onSeverity: (value: string) => void;
  onType: (value: string) => void;
  onEmployee: (value: string) => void;
  onDate: (value: string) => void;
}) {
  return (
    <Card className="border-border bg-white shadow-xs">
      <CardHeader>
        <CardTitle className="text-sm">Validation results</CardTitle>
        <CardDescription>Critical conflicts block publishing. Warnings and informational findings remain visible.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <Select value={severity} onValueChange={onSeverity}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="all">All severities</SelectItem><SelectItem value="CRITICAL">Critical</SelectItem><SelectItem value="WARNING">Warning</SelectItem><SelectItem value="INFO">Informational</SelectItem>
          </SelectContent></Select>
          <Select value={type} onValueChange={onType}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="all">All conflict types</SelectItem>{CONFLICT_TYPES.map((item) => <SelectItem key={item} value={item}>{item.replaceAll("_", " ")}</SelectItem>)}
          </SelectContent></Select>
          <Select value={employee} onValueChange={onEmployee}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>
            <SelectItem value="all">All employees</SelectItem>{employees.map((item) => <SelectItem key={item.id} value={item.id}>{item.employeeCode} — {item.name}</SelectItem>)}
          </SelectContent></Select>
          <Input type="date" value={date} onChange={(event) => onDate(event.target.value)} aria-label="Filter conflicts by date" />
        </div>
        {!conflicts.length ? (
          <EmptyStateBlock title="No conflicts match these filters" description="The current roster has no matching validation issues." />
        ) : (
          <div className="space-y-2">
            {conflicts.map((conflict) => (
              <article key={conflict.key} className="rounded-lg border border-border p-3 sm:p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className={conflictClass(conflict.severity)}>{conflict.severity}</Badge>
                      <span className="text-xs font-semibold tracking-wide text-slate-600">{conflict.type.replaceAll("_", " ")}</span>
                      {conflict.date && <span className="text-xs text-muted-foreground">{conflict.date}</span>}
                    </div>
                    <p className="text-sm font-medium text-slate-900">{conflict.message}</p>
                    <p className="text-xs text-muted-foreground">{conflict.correctiveAction}</p>
                  </div>
                  <div className="text-xs text-right text-muted-foreground">
                    {conflict.employeeName && <div>{conflict.employeeName}{conflict.employeeCode ? ` · ${conflict.employeeCode}` : ""}</div>}
                    <div>{conflict.brandName} — {conflict.processName}</div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

