"use client";

import * as React from "react";
import { Eye, Moon, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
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
import { Textarea } from "@/components/ui/textarea";
import {
  ConfirmActionDialog,
  EmptyStateBlock,
  FieldErrorText,
  LoadingStateCard,
  PaginationControls,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { DayOfWeek } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type {
  WorkingRuleDTO,
  WorkingRuleListResponse,
} from "@/services/working-rule.service";

const WEEKDAYS: Array<{ key: DayOfWeek; short: string; label: string }> = [
  { key: DayOfWeek.MONDAY, short: "Mon", label: "Monday" },
  { key: DayOfWeek.TUESDAY, short: "Tue", label: "Tuesday" },
  { key: DayOfWeek.WEDNESDAY, short: "Wed", label: "Wednesday" },
  { key: DayOfWeek.THURSDAY, short: "Thu", label: "Thursday" },
  { key: DayOfWeek.FRIDAY, short: "Fri", label: "Friday" },
  { key: DayOfWeek.SATURDAY, short: "Sat", label: "Saturday" },
  { key: DayOfWeek.SUNDAY, short: "Sun", label: "Sunday" },
];

interface OperatingDayFormRow {
  dayOfWeek: DayOfWeek;
  isOperating: boolean;
  minStaffingOverride: string;
  workStartTimeOverride: string;
  workEndTimeOverride: string;
}

interface WorkingRuleFormState {
  brandProcessId: string;
  name: string;
  effectiveFrom: string;
  effectiveTo: string;
  workStartTime: string;
  workEndTime: string;
  crossesMidnight: boolean;
  dailyWorkingHours: string;
  minStaffing: string;
  maxStaffing: string;
  operatesOnSundays: boolean;
  operatesOnPublicHolidays: boolean;
  maxConsecutiveWorkDays: string;
  minRestHoursBetweenShift: string;
  isActive: boolean;
  notes: string;
  operatingDays: OperatingDayFormRow[];
}

function defaultOperatingDays(operatesOnSundays = false): OperatingDayFormRow[] {
  return WEEKDAYS.map((d) => ({
    dayOfWeek: d.key,
    isOperating:
      d.key === DayOfWeek.SUNDAY ? operatesOnSundays : d.key !== DayOfWeek.SATURDAY,
    minStaffingOverride: "",
    workStartTimeOverride: "",
    workEndTimeOverride: "",
  }));
}

export function WorkingRulesPanel() {
  const [data, setData] = React.useState<WorkingRuleListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingRule, setEditingRule] = React.useState<WorkingRuleDTO | null>(null);
  const [form, setForm] = React.useState<WorkingRuleFormState>({
    brandProcessId: "",
    name: "",
    effectiveFrom: "",
    effectiveTo: "",
    workStartTime: "09:00",
    workEndTime: "17:00",
    crossesMidnight: false,
    dailyWorkingHours: "8",
    minStaffing: "1",
    maxStaffing: "",
    operatesOnSundays: false,
    operatesOnPublicHolidays: false,
    maxConsecutiveWorkDays: "6",
    minRestHoursBetweenShift: "11",
    isActive: true,
    notes: "",
    operatingDays: defaultOperatingDays(false),
  });
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [detailRule, setDetailRule] = React.useState<WorkingRuleDTO | null>(null);
  const [confirmState, setConfirmState] = React.useState<{
    type: "toggle" | "delete";
    rule: WorkingRuleDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const fetchRules = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (brandFilter !== "all") qs.set("brandId", brandFilter);
    if (processFilter !== "all") qs.set("processId", processFilter);
    if (statusFilter !== "all") qs.set("status", statusFilter);

    return apiRequest<WorkingRuleListResponse>(`/api/working-rules?${qs.toString()}`);
  }, [page, searchQuery, brandFilter, processFilter, statusFilter]);

  const loadRules = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchRules();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load working rules.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchRules]);

  React.useEffect(() => {
    let cancelled = false;
    fetchRules()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load working rules.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchRules]);

  function openCreateDialog(targetBrandProcessId?: string) {
    const defaultBp =
      targetBrandProcessId ??
      data?.brandProcesses.find((bp) => bp.isActive && bp.activeRuleCount === 0)?.id ??
      data?.brandProcesses.find((bp) => bp.isActive)?.id ??
      "";
    setEditingRule(null);
    setForm({
      brandProcessId: defaultBp,
      name: "",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: "",
      workStartTime: "09:00",
      workEndTime: "17:00",
      crossesMidnight: false,
      dailyWorkingHours: "8",
      minStaffing: "1",
      maxStaffing: "",
      operatesOnSundays: false,
      operatesOnPublicHolidays: false,
      maxConsecutiveWorkDays: "6",
      minRestHoursBetweenShift: "11",
      isActive: true,
      notes: "",
      operatingDays: defaultOperatingDays(false),
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function applyTemplateFromRule(templateRuleId: string) {
    const source = items.find((r) => r.id === templateRuleId);
    if (!source) return;
    const dayMap = new Map(source.operatingDays.map((d) => [d.dayOfWeek, d]));
    setForm((prev) => ({
      ...prev,
      name: source.name ?? prev.name,
      workStartTime: source.workStartTime,
      workEndTime: source.workEndTime,
      crossesMidnight: source.crossesMidnight,
      dailyWorkingHours: String(source.dailyWorkingHours),
      minStaffing: String(source.minStaffing),
      maxStaffing: source.maxStaffing !== null ? String(source.maxStaffing) : "",
      operatesOnSundays: source.operatesOnSundays,
      operatesOnPublicHolidays: source.operatesOnPublicHolidays,
      maxConsecutiveWorkDays: String(source.maxConsecutiveWorkDays),
      minRestHoursBetweenShift: String(source.minRestHoursBetweenShift),
      operatingDays: WEEKDAYS.map((w) => {
        const existing = dayMap.get(w.key);
        return {
          dayOfWeek: w.key,
          isOperating: existing ? existing.isOperating : false,
          minStaffingOverride:
            existing?.minStaffingOverride !== null &&
            existing?.minStaffingOverride !== undefined
              ? String(existing.minStaffingOverride)
              : "",
          workStartTimeOverride: existing?.workStartTimeOverride ?? "",
          workEndTimeOverride: existing?.workEndTimeOverride ?? "",
        };
      }),
    }));
  }

  function openEditDialog(rule: WorkingRuleDTO) {
    setEditingRule(rule);
    const dayMap = new Map(rule.operatingDays.map((d) => [d.dayOfWeek, d]));
    setForm({
      brandProcessId: rule.brandProcessId,
      name: rule.name ?? "",
      effectiveFrom: rule.effectiveFrom,
      effectiveTo: rule.effectiveTo ?? "",
      workStartTime: rule.workStartTime,
      workEndTime: rule.workEndTime,
      crossesMidnight: rule.crossesMidnight,
      dailyWorkingHours: String(rule.dailyWorkingHours),
      minStaffing: String(rule.minStaffing),
      maxStaffing: rule.maxStaffing !== null ? String(rule.maxStaffing) : "",
      operatesOnSundays: rule.operatesOnSundays,
      operatesOnPublicHolidays: rule.operatesOnPublicHolidays,
      maxConsecutiveWorkDays: String(rule.maxConsecutiveWorkDays),
      minRestHoursBetweenShift: String(rule.minRestHoursBetweenShift),
      isActive: rule.isActive,
      notes: rule.notes ?? "",
      operatingDays: WEEKDAYS.map((w) => {
        const existing = dayMap.get(w.key);
        return {
          dayOfWeek: w.key,
          isOperating: existing ? existing.isOperating : false,
          minStaffingOverride:
            existing?.minStaffingOverride !== null &&
            existing?.minStaffingOverride !== undefined
              ? String(existing.minStaffingOverride)
              : "",
          workStartTimeOverride: existing?.workStartTimeOverride ?? "",
          workEndTimeOverride: existing?.workEndTimeOverride ?? "",
        };
      }),
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function updateOperatingDay(
    dayOfWeek: DayOfWeek,
    patch: Partial<OperatingDayFormRow>,
  ) {
    setForm((prev) => {
      const nextDays = prev.operatingDays.map((d) =>
        d.dayOfWeek === dayOfWeek ? { ...d, ...patch } : d,
      );
      const sundayRow = nextDays.find((d) => d.dayOfWeek === DayOfWeek.SUNDAY);
      return {
        ...prev,
        operatesOnSundays:
          dayOfWeek === DayOfWeek.SUNDAY && patch.isOperating !== undefined
            ? patch.isOperating
            : (sundayRow?.isOperating ?? prev.operatesOnSundays),
        operatingDays: nextDays,
      };
    });
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    const payload = {
      brandProcessId: form.brandProcessId,
      name: form.name || null,
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo || null,
      workStartTime: form.workStartTime,
      workEndTime: form.workEndTime,
      crossesMidnight: form.crossesMidnight,
      dailyWorkingHours: Number(form.dailyWorkingHours),
      minStaffing: Number(form.minStaffing),
      maxStaffing: form.maxStaffing ? Number(form.maxStaffing) : null,
      operatesOnSundays: form.operatesOnSundays,
      operatesOnPublicHolidays: form.operatesOnPublicHolidays,
      maxConsecutiveWorkDays: Number(form.maxConsecutiveWorkDays),
      minRestHoursBetweenShift: Number(form.minRestHoursBetweenShift),
      isActive: form.isActive,
      notes: form.notes || null,
      operatingDays: form.operatingDays.map((d) => ({
        dayOfWeek: d.dayOfWeek,
        isOperating: d.isOperating,
        minStaffingOverride: d.minStaffingOverride
          ? Number(d.minStaffingOverride)
          : null,
        workStartTimeOverride: d.workStartTimeOverride || null,
        workEndTimeOverride: d.workEndTimeOverride || null,
      })),
    };

    try {
      if (editingRule) {
        const res = await apiRequest<{ item: WorkingRuleDTO }>(
          `/api/working-rules/${editingRule.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(
          `Updated working rule for ${res.item.brandName} — ${res.item.processName}.`,
        );
      } else {
        const res = await apiRequest<{ item: WorkingRuleDTO }>(
          "/api/working-rules",
          { method: "POST", body: JSON.stringify(payload) },
        );
        setSuccessMessage(
          `Created working rule for ${res.item.brandName} — ${res.item.processName}.`,
        );
      }
      setFormOpen(false);
      await loadRules();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save working rule.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmState) return;
    setConfirmPending(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { type, rule } = confirmState;
      if (type === "toggle") {
        const nextActive = !rule.isActive;
        await apiRequest<{ item: WorkingRuleDTO }>(
          `/api/working-rules/${rule.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ action: "toggleStatus", isActive: nextActive }),
          },
        );
        setSuccessMessage(
          `Working rule for ${rule.brandName} — ${rule.processName} ${nextActive ? "activated" : "deactivated"}.`,
        );
      } else {
        await apiRequest<{ deleted: boolean }>(`/api/working-rules/${rule.id}`, {
          method: "DELETE",
        });
        setSuccessMessage(
          `Deleted working rule for ${rule.brandName} — ${rule.processName}.`,
        );
      }
      setConfirmState(null);
      await loadRules();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Action could not be completed.",
      );
      setConfirmState(null);
    } finally {
      setConfirmPending(false);
    }
  }

  const items = data?.items ?? [];
  const brandProcesses = data?.brandProcesses ?? [];
  const activeScopes = brandProcesses.filter((bp) => bp.isActive);
  const configuredScopesCount = activeScopes.filter((bp) => bp.activeRuleCount > 0).length;
  const unconfiguredScopes = activeScopes.filter((bp) => bp.activeRuleCount === 0);
  const brands = data?.brands ?? [];
  const processes = data?.processes ?? [];

  const computedWindowHours = React.useMemo(() => {
    const [sh, sm] = form.workStartTime.split(":").map(Number);
    const [eh, em] = form.workEndTime.split(":").map(Number);
    if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
      return null;
    }
    const startMin = sh! * 60 + sm!;
    const endMin = eh! * 60 + em!;
    const diff = form.crossesMidnight ? endMin + 24 * 60 - startMin : endMin - startMin;
    if (diff <= 0) return null;
    return Number((diff / 60).toFixed(2));
  }, [form.workStartTime, form.workEndTime, form.crossesMidnight]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Brand &amp; Process Operating Rules
          </h3>
          <p className="text-xs text-muted-foreground">
            Process operating calendars (shifts, staffing bounds, Sunday/holiday policy,
            and rest constraints) — independent from employee schedules.
          </p>
        </div>
        <Button
          onClick={() => openCreateDialog()}
          className="w-fit bg-cyan-600 text-white hover:bg-cyan-700"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Working Rule
        </Button>
      </div>

      {data && activeScopes.length > 0 && (
        <Card className="border-border bg-white shadow-xs">
          <CardContent className="space-y-3 p-4">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div className="text-xs">
                <span className="font-semibold text-slate-900">
                  Configuration Coverage: {configuredScopesCount} / {activeScopes.length} active Brand–Process scopes have active Working Rules
                </span>
                <p className="text-muted-foreground">
                  Scopes without rules remain explicitly flagged as missing configuration (never auto-invented or treated as closed).
                </p>
              </div>
              <Badge
                variant="outline"
                className={
                  unconfiguredScopes.length === 0
                    ? "w-fit border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "w-fit border-amber-200 bg-amber-50 text-amber-800"
                }
              >
                {unconfiguredScopes.length === 0
                  ? "All scopes configured"
                  : `${unconfiguredScopes.length} unconfigured scope(s)`}
              </Badge>
            </div>
            {unconfiguredScopes.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {unconfiguredScopes.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => openCreateDialog(bp.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-xs font-medium text-amber-900 transition-colors hover:border-cyan-400 hover:bg-cyan-50 hover:text-cyan-900"
                  >
                    <Plus className="h-3 w-3" />
                    {bp.brandName} — {bp.processName}
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {errorMessage && (
        <StatusBanner
          variant="error"
          message={errorMessage}
          onDismiss={() => setErrorMessage(null)}
        />
      )}
      {successMessage && (
        <StatusBanner
          variant="success"
          message={successMessage}
          onDismiss={() => setSuccessMessage(null)}
        />
      )}

      <Card className="border-border bg-white shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setSearchQuery(searchInput.trim());
              }}
              className="flex w-full max-w-md gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search rule name, brand, or process..."
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={brandFilter}
                onValueChange={(v) => {
                  setBrandFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Brands</SelectItem>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={processFilter}
                onValueChange={(v) => {
                  setProcessFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Processes</SelectItem>
                  {processes.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={statusFilter}
                onValueChange={(v) => {
                  setStatusFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading working rules..." />
          ) : !data ? (
            <EmptyStateBlock
              title="Unable to load working rules"
              description={errorMessage ?? "The working-rule list could not be loaded."}
              action={<Button variant="outline" size="sm" onClick={() => void loadRules()}>Retry</Button>}
            />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No working rules configured"
              description="Define operating calendars, staffing bounds, and rest constraints per Brand + Process."
              action={
                <Button variant="outline" size="sm" onClick={() => openCreateDialog()}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Working Rule
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Brand &amp; Process</TableHead>
                    <TableHead>Shift Window</TableHead>
                    <TableHead className="hidden md:table-cell">Operating Days</TableHead>
                    <TableHead className="hidden sm:table-cell">Staffing &amp; Rest</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((rule) => {
                    const activeDays = rule.operatingDays
                      .filter((d) => d.isOperating)
                      .map((d) => WEEKDAYS.find((w) => w.key === d.dayOfWeek)?.short ?? d.dayOfWeek);

                    return (
                      <TableRow key={rule.id}>
                        <TableCell className="pl-4">
                          <div className="flex flex-col">
                            <span className="font-medium text-slate-900">
                              {rule.brandName} — {rule.processName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {rule.name ? `${rule.name} · ` : ""}
                              {rule.effectiveFrom} → {rule.effectiveTo ?? "Ongoing"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className="font-mono font-medium text-slate-900">
                              {rule.workStartTime}–{rule.workEndTime}
                            </span>
                            {rule.crossesMidnight && (
                              <Badge
                                variant="outline"
                                className="border-indigo-200 bg-indigo-50 text-[10px] text-indigo-700"
                              >
                                <Moon className="mr-1 h-2.5 w-2.5" />
                                Overnight
                              </Badge>
                            )}
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {rule.dailyWorkingHours}h/day · {rule.timezone}
                          </span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          <div className="flex flex-col gap-0.5 text-xs">
                            <span className="text-slate-800">
                              {activeDays.join(", ")}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              Sun: {rule.operatesOnSundays ? "Open" : "Closed"} · Holidays:{" "}
                              {rule.operatesOnPublicHolidays ? "Open" : "Closed"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <div className="flex flex-col text-xs text-slate-700">
                            <span>
                              Staff: {rule.minStaffing}
                              {rule.maxStaffing ? `–${rule.maxStaffing}` : "+"}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              Max {rule.maxConsecutiveWorkDays}d streak ·{" "}
                              {rule.minRestHoursBetweenShift}h rest
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={rule.isActive ? "outline" : "secondary"}
                            className={
                              rule.isActive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "bg-slate-100 text-slate-600"
                            }
                          >
                            {rule.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="View rule details"
                              onClick={() => setDetailRule(rule)}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Edit rule"
                              onClick={() => openEditDialog(rule)}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label={rule.isActive ? "Deactivate rule" : "Activate rule"}
                              onClick={() =>
                                setConfirmState({ type: "toggle", rule })
                              }
                            >
                              <Power className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              aria-label="Delete rule"
                              onClick={() =>
                                setConfirmState({ type: "delete", rule })
                              }
                            >
                              <Trash2 className="h-4 w-4 text-red-600" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {data && (
                <PaginationControls
                  page={data.page}
                  totalPages={data.totalPages}
                  total={data.total}
                  pageSize={data.pageSize}
                  onPageChange={setPage}
                  disabled={loading}
                />
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Create / Edit Working Rule Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editingRule ? "Edit Working Rule" : "Add Working Rule"}
            </DialogTitle>
            <DialogDescription>
              Configure operating calendar and staffing constraints for a specific
              Brand + Process combination.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}

            {!editingRule && items.length > 0 && (
              <div className="rounded-lg border border-border bg-slate-50/70 p-3">
                <Label className="text-xs text-slate-700">
                  Optional: Prefill settings from an existing rule (for review before saving)
                </Label>
                <Select onValueChange={applyTemplateFromRule}>
                  <SelectTrigger className="mt-1.5 h-8 bg-white text-xs">
                    <SelectValue placeholder="Choose an existing rule to copy timings & constraints..." />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.brandName} — {r.processName} ({r.workStartTime}–{r.workEndTime}, {r.dailyWorkingHours}h)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Brand &amp; Process *</Label>
                <Select
                  value={form.brandProcessId}
                  onValueChange={(v) => setForm({ ...form, brandProcessId: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select Brand & Process" />
                  </SelectTrigger>
                  <SelectContent>
                    {brandProcesses.map((bp) => (
                      <SelectItem key={bp.id} value={bp.id}>
                        {bp.brandName} — {bp.processName} ({bp.staffingMode})
                        {!bp.isActive ? " [Inactive]" : bp.activeRuleCount === 0 ? " [Missing rule]" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.brandProcessId} />
              </div>

              <div>
                <Label htmlFor="wr-name">Rule Label</Label>
                <Input
                  id="wr-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Standard Weekday Shift"
                />
                <FieldErrorText message={fieldErrors.name} />
              </div>

              <div>
                <Label htmlFor="wr-from">Effective From *</Label>
                <Input
                  id="wr-from"
                  type="date"
                  value={form.effectiveFrom}
                  onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
                  required
                />
                <FieldErrorText message={fieldErrors.effectiveFrom} />
              </div>

              <div>
                <Label htmlFor="wr-to">Effective To</Label>
                <Input
                  id="wr-to"
                  type="date"
                  value={form.effectiveTo}
                  onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })}
                />
                <FieldErrorText message={fieldErrors.effectiveTo} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <Label htmlFor="wr-start">Start Time *</Label>
                <Input
                  id="wr-start"
                  type="time"
                  value={form.workStartTime}
                  onChange={(e) => setForm({ ...form, workStartTime: e.target.value })}
                  required
                />
                <FieldErrorText message={fieldErrors.workStartTime} />
              </div>

              <div>
                <Label htmlFor="wr-end">End Time *</Label>
                <Input
                  id="wr-end"
                  type="time"
                  value={form.workEndTime}
                  onChange={(e) => setForm({ ...form, workEndTime: e.target.value })}
                  required
                />
                <FieldErrorText message={fieldErrors.workEndTime} />
              </div>

              <div>
                <Label htmlFor="wr-hours">
                  Daily Hours *
                  {computedWindowHours !== null && (
                    <span className="ml-1.5 font-normal text-muted-foreground">
                      (Window: {computedWindowHours}h)
                    </span>
                  )}
                </Label>
                <Input
                  id="wr-hours"
                  type="number"
                  min={0.5}
                  max={24}
                  step="0.5"
                  value={form.dailyWorkingHours}
                  onChange={(e) =>
                    setForm({ ...form, dailyWorkingHours: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.dailyWorkingHours} />
              </div>

              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-800">
                  <input
                    type="checkbox"
                    checked={form.crossesMidnight}
                    onChange={(e) =>
                      setForm({ ...form, crossesMidnight: e.target.checked })
                    }
                  />
                  Overnight shift
                </label>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-4">
              <div>
                <Label htmlFor="wr-min">Min Staffing *</Label>
                <Input
                  id="wr-min"
                  type="number"
                  min={1}
                  value={form.minStaffing}
                  onChange={(e) => setForm({ ...form, minStaffing: e.target.value })}
                  required
                />
                <FieldErrorText message={fieldErrors.minStaffing} />
              </div>

              <div>
                <Label htmlFor="wr-max">Max Staffing</Label>
                <Input
                  id="wr-max"
                  type="number"
                  min={1}
                  value={form.maxStaffing}
                  onChange={(e) => setForm({ ...form, maxStaffing: e.target.value })}
                />
                <FieldErrorText message={fieldErrors.maxStaffing} />
              </div>

              <div>
                <Label htmlFor="wr-streak">Max Consecutive Days *</Label>
                <Input
                  id="wr-streak"
                  type="number"
                  min={1}
                  max={31}
                  value={form.maxConsecutiveWorkDays}
                  onChange={(e) =>
                    setForm({ ...form, maxConsecutiveWorkDays: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.maxConsecutiveWorkDays} />
              </div>

              <div>
                <Label htmlFor="wr-rest">Min Rest Hours *</Label>
                <Input
                  id="wr-rest"
                  type="number"
                  min={0}
                  max={48}
                  value={form.minRestHoursBetweenShift}
                  onChange={(e) =>
                    setForm({ ...form, minRestHoursBetweenShift: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.minRestHoursBetweenShift} />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 rounded-lg border border-border bg-slate-50/70 px-3.5 py-2.5 text-xs">
              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.operatesOnSundays}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      operatesOnSundays: checked,
                      operatingDays: prev.operatingDays.map((d) =>
                        d.dayOfWeek === DayOfWeek.SUNDAY
                          ? { ...d, isOperating: checked }
                          : d,
                      ),
                    }));
                  }}
                />
                Operates on Sundays
              </label>

              <label className="flex cursor-pointer items-center gap-2 font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={form.operatesOnPublicHolidays}
                  onChange={(e) =>
                    setForm({ ...form, operatesOnPublicHolidays: e.target.checked })
                  }
                />
                Operates on Public Holidays
              </label>
            </div>
            <FieldErrorText message={fieldErrors.operatesOnSundays} />

            <div className="space-y-2">
              <Label>Weekday Operating Calendar &amp; Overrides</Label>
              <FieldErrorText message={fieldErrors.operatingDays} />
              <div className="space-y-1.5 rounded-lg border border-border p-3">
                {WEEKDAYS.map((w) => {
                  const row = form.operatingDays.find((d) => d.dayOfWeek === w.key)!;
                  return (
                    <div
                      key={w.key}
                      className="grid grid-cols-1 items-center gap-2 border-b border-border/60 pb-1.5 text-xs last:border-b-0 last:pb-0 sm:grid-cols-12"
                    >
                      <label className="flex cursor-pointer items-center gap-2 font-medium sm:col-span-3">
                        <input
                          type="checkbox"
                          checked={row.isOperating}
                          onChange={(e) =>
                            updateOperatingDay(w.key, { isOperating: e.target.checked })
                          }
                        />
                        {w.label}
                      </label>
                      <div className="sm:col-span-3">
                        <Input
                          type="number"
                          min={1}
                          disabled={!row.isOperating}
                          value={row.minStaffingOverride}
                          onChange={(e) =>
                            updateOperatingDay(w.key, {
                              minStaffingOverride: e.target.value,
                            })
                          }
                          placeholder="Min staff override"
                          className="h-7 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          type="time"
                          disabled={!row.isOperating}
                          value={row.workStartTimeOverride}
                          onChange={(e) =>
                            updateOperatingDay(w.key, {
                              workStartTimeOverride: e.target.value,
                            })
                          }
                          aria-label={`${w.label} start override`}
                          className="h-7 text-xs"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <Input
                          type="time"
                          disabled={!row.isOperating}
                          value={row.workEndTimeOverride}
                          onChange={(e) =>
                            updateOperatingDay(w.key, {
                              workEndTimeOverride: e.target.value,
                            })
                          }
                          aria-label={`${w.label} end override`}
                          className="h-7 text-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <Label htmlFor="wr-notes">Notes</Label>
              <Textarea
                id="wr-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setFormOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={submitting}
                className="bg-cyan-600 text-white hover:bg-cyan-700"
              >
                {submitting
                  ? "Saving..."
                  : editingRule
                    ? "Save Changes"
                    : "Create Rule"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Rule Detail Dialog */}
      <Dialog
        open={Boolean(detailRule)}
        onOpenChange={(open) => !open && setDetailRule(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          {detailRule && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {detailRule.brandName} — {detailRule.processName}
                </DialogTitle>
                <DialogDescription>
                  {detailRule.name || "Operating Calendar Rule"} · {detailRule.effectiveFrom}{" "}
                  → {detailRule.effectiveTo ?? "Ongoing"}
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-3 rounded-lg border border-border bg-slate-50/70 p-3.5 text-xs sm:grid-cols-2">
                <div>
                  <span className="text-muted-foreground">Shift Window</span>
                  <p className="font-medium text-slate-900">
                    {detailRule.workStartTime}–{detailRule.workEndTime} (
                    {detailRule.dailyWorkingHours}h
                    {detailRule.crossesMidnight ? ", overnight" : ""})
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Staffing Bounds</span>
                  <p className="font-medium text-slate-900">
                    Min {detailRule.minStaffing}
                    {detailRule.maxStaffing ? ` / Max ${detailRule.maxStaffing}` : ""}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Sundays &amp; Holidays</span>
                  <p className="font-medium text-slate-900">
                    Sundays: {detailRule.operatesOnSundays ? "Open" : "Closed"} · Holidays:{" "}
                    {detailRule.operatesOnPublicHolidays ? "Open" : "Closed"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Fatigue Limits</span>
                  <p className="font-medium text-slate-900">
                    Max {detailRule.maxConsecutiveWorkDays} consecutive days ·{" "}
                    {detailRule.minRestHoursBetweenShift}h rest
                  </p>
                </div>
              </div>
              <div className="space-y-1.5">
                {detailRule.operatingDays.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded border border-border px-3 py-1.5 text-xs"
                  >
                    <span className="font-medium text-slate-900">{d.dayOfWeek}</span>
                    <span className="text-muted-foreground">
                      {d.isOperating
                        ? `Open${d.workStartTimeOverride ? ` (${d.workStartTimeOverride}–${d.workEndTimeOverride})` : ""}${d.minStaffingOverride ? ` · Min ${d.minStaffingOverride}` : ""}`
                        : "Closed"}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={
          confirmState?.type === "delete"
            ? "Delete Working Rule?"
            : confirmState?.rule.isActive
              ? "Deactivate Working Rule?"
              : "Activate Working Rule?"
        }
        description={
          confirmState
            ? confirmState.type === "delete"
              ? `Permanently delete this working rule for ${confirmState.rule.brandName} — ${confirmState.rule.processName}?`
              : confirmState.rule.isActive
                ? `Deactivate this working rule for ${confirmState.rule.brandName} — ${confirmState.rule.processName}?`
                : `Reactivate this working rule? Overlapping active rules for the same brand & process are blocked.`
            : ""
        }
        confirmLabel={
          confirmState?.type === "delete"
            ? "Delete"
            : confirmState?.rule.isActive
              ? "Deactivate"
              : "Activate"
        }
        destructive={
          confirmState?.type === "delete" || Boolean(confirmState?.rule.isActive)
        }
        pending={confirmPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
