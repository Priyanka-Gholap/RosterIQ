"use client";

import * as React from "react";
import { Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { DayOfWeek, WeeklyOffPatternType } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type {
  WeeklyOffListResponse,
  WeeklyOffPatternDTO,
} from "@/services/weekly-off.service";

const DAYS: Array<{ value: DayOfWeek; label: string; short: string }> = [
  { value: DayOfWeek.MONDAY, label: "Monday", short: "Mon" },
  { value: DayOfWeek.TUESDAY, label: "Tuesday", short: "Tue" },
  { value: DayOfWeek.WEDNESDAY, label: "Wednesday", short: "Wed" },
  { value: DayOfWeek.THURSDAY, label: "Thursday", short: "Thu" },
  { value: DayOfWeek.FRIDAY, label: "Friday", short: "Fri" },
  { value: DayOfWeek.SATURDAY, label: "Saturday", short: "Sat" },
  { value: DayOfWeek.SUNDAY, label: "Sunday", short: "Sun" },
];

interface FormState {
  employeeId: string;
  patternName: string;
  patternType: WeeklyOffPatternType;
  cycleWeeks: string;
  effectiveFrom: string;
  effectiveTo: string;
  isActive: boolean;
  notes: string;
  offDays: Array<{
    weekNumberInCycle: number;
    dayOfWeek: DayOfWeek;
    isFullDay: boolean;
  }>;
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function emptyForm(employeeId = "", effectiveFrom = ""): FormState {
  return {
    employeeId,
    patternName: "",
    patternType: WeeklyOffPatternType.FIXED,
    cycleWeeks: "1",
    effectiveFrom,
    effectiveTo: "",
    isActive: true,
    notes: "",
    offDays: [],
  };
}

function patternLabel(type: WeeklyOffPatternType) {
  return type.charAt(0) + type.slice(1).toLowerCase();
}

function dateRange(from: string, to: string | null) {
  return to ? `${from} – ${to}` : `From ${from}`;
}

export function WeeklyOffPatternsPanel() {
  const [data, setData] = React.useState<WeeklyOffListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<WeeklyOffPatternDTO | null>(null);
  const [form, setForm] = React.useState<FormState>(emptyForm());
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<{
    type: "delete" | "toggle";
    pattern: WeeklyOffPatternDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const query = React.useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (search) params.set("search", search);
    if (employeeFilter !== "all") params.set("employeeId", employeeFilter);
    if (typeFilter !== "all") params.set("patternType", typeFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    return `/api/weekly-offs?${params.toString()}`;
  }, [page, search, employeeFilter, typeFilter, statusFilter]);

  const fetchPatterns = React.useCallback(() => apiRequest<WeeklyOffListResponse>(query), [query]);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchPatterns());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load weekly-off patterns.");
    } finally {
      setLoading(false);
    }
  }, [fetchPatterns]);

  React.useEffect(() => {
    let active = true;
    fetchPatterns()
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load weekly-off patterns.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPatterns]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm(data?.employees.find((employee) => employee.isActive)?.id ?? "", today()));
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(pattern: WeeklyOffPatternDTO) {
    setEditing(pattern);
    setForm({
      employeeId: pattern.employeeId,
      patternName: pattern.patternName ?? "",
      patternType: pattern.patternType,
      cycleWeeks: String(pattern.cycleWeeks),
      effectiveFrom: pattern.effectiveFrom,
      effectiveTo: pattern.effectiveTo ?? "",
      isActive: pattern.isActive,
      notes: pattern.notes ?? "",
      offDays: pattern.offDays.map((day) => ({
        weekNumberInCycle: day.weekNumberInCycle,
        dayOfWeek: day.dayOfWeek,
        isFullDay: day.isFullDay,
      })),
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function changePatternType(patternType: WeeklyOffPatternType) {
    const cycleWeeks = patternType === WeeklyOffPatternType.FIXED ? 1 : patternType === WeeklyOffPatternType.ALTERNATE ? 2 : 3;
    setForm((current) => ({
      ...current,
      patternType,
      cycleWeeks: String(cycleWeeks),
      offDays: current.offDays.filter((day) => day.weekNumberInCycle <= cycleWeeks),
    }));
  }

  function changeCycleWeeks(value: string) {
    const cycleWeeks = Math.max(1, Math.min(12, Number(value) || 1));
    setForm((current) => ({
      ...current,
      cycleWeeks: String(cycleWeeks),
      offDays: current.offDays.filter((day) => day.weekNumberInCycle <= cycleWeeks),
    }));
  }

  function toggleOffDay(weekNumberInCycle: number, dayOfWeek: DayOfWeek, checked: boolean) {
    setForm((current) => {
      const exists = current.offDays.some(
        (day) => day.weekNumberInCycle === weekNumberInCycle && day.dayOfWeek === dayOfWeek,
      );
      if (checked && !exists) {
        return { ...current, offDays: [...current.offDays, { weekNumberInCycle, dayOfWeek, isFullDay: true }] };
      }
      if (!checked && exists) {
        return {
          ...current,
          offDays: current.offDays.filter(
            (day) => !(day.weekNumberInCycle === weekNumberInCycle && day.dayOfWeek === dayOfWeek),
          ),
        };
      }
      return current;
    });
  }

  async function submitForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    const payload = {
      ...form,
      cycleWeeks: Number(form.cycleWeeks),
      effectiveTo: form.effectiveTo || null,
      patternName: form.patternName || null,
      notes: form.notes || null,
    };
    try {
      if (editing) {
        const result = await apiRequest<{ item: WeeklyOffPatternDTO }>(`/api/weekly-offs/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccess(`Updated weekly-off pattern for ${result.item.employeeName}.`);
      } else {
        const result = await apiRequest<{ item: WeeklyOffPatternDTO }>("/api/weekly-offs", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccess(`Created weekly-off pattern for ${result.item.employeeName}.`);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save this weekly-off pattern.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmAction() {
    if (!confirmTarget) return;
    setConfirmPending(true);
    setError(null);
    try {
      if (confirmTarget.type === "delete") {
        await apiRequest(`/api/weekly-offs/${confirmTarget.pattern.id}`, { method: "DELETE" });
        setSuccess(`Deleted pattern for ${confirmTarget.pattern.employeeName}.`);
      } else {
        const isActive = !confirmTarget.pattern.isActive;
        await apiRequest(`/api/weekly-offs/${confirmTarget.pattern.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "toggleStatus", isActive }),
        });
        setSuccess(`${isActive ? "Activated" : "Deactivated"} pattern for ${confirmTarget.pattern.employeeName}.`);
      }
      setConfirmTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update this pattern.");
      setConfirmTarget(null);
    } finally {
      setConfirmPending(false);
    }
  }

  const cycleCount = Math.max(1, Number(form.cycleWeeks) || 1);

  return (
    <div className="space-y-4">
      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && <StatusBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />}

      <Card className="border-border bg-white shadow-xs">
        <CardContent className="space-y-4 py-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
              <form
                className="flex min-w-64 flex-1 gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  setPage(1);
                  setSearch(searchInput.trim());
                }}
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                  <Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search employee or pattern..." className="pl-8" />
                </div>
                <Button type="submit" variant="outline">Search</Button>
              </form>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                <select aria-label="Filter by employee" value={employeeFilter} onChange={(event) => { setEmployeeFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm">
                  <option value="all">All employees</option>
                  {data?.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}</option>)}
                </select>
                <select aria-label="Filter by pattern type" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm">
                  <option value="all">All patterns</option>
                  {Object.values(WeeklyOffPatternType).map((type) => <option key={type} value={type}>{patternLabel(type)}</option>)}
                </select>
                <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm">
                  <option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <Button onClick={openCreate} disabled={!data?.employees.some((employee) => employee.isActive)}>
              <Plus className="mr-1.5 h-4 w-4" /> New pattern
            </Button>
          </div>
        </CardContent>
      </Card>

      {loading && !data ? <LoadingStateCard label="Loading weekly-off patterns..." /> : (
        <Card className="border-border bg-white shadow-xs">
          <CardContent className="p-0">
            {!data ? (
              <EmptyStateBlock title="Unable to load weekly-off patterns" description={error ?? "The weekly-off list could not be loaded."} action={<Button variant="outline" onClick={() => void load()}>Retry</Button>} />
            ) : !data.items.length ? (
              <EmptyStateBlock title="No weekly-off patterns found" description="Create an employee pattern or adjust the search and filters." action={<Button onClick={openCreate} disabled={!data?.employees.some((employee) => employee.isActive)}><Plus className="mr-1.5 h-4 w-4" />New pattern</Button>} />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow>
                    <TableHead>Employee</TableHead><TableHead>Pattern</TableHead><TableHead>Off days</TableHead><TableHead>Effective dates</TableHead><TableHead>Status</TableHead><TableHead className="w-32 text-right">Actions</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {data.items.map((pattern) => (
                      <TableRow key={pattern.id}>
                        <TableCell><div className="font-medium text-slate-900">{pattern.employeeName}</div><div className="text-xs text-muted-foreground">{pattern.employeeCode}</div></TableCell>
                        <TableCell><div className="font-medium">{pattern.patternName || patternLabel(pattern.patternType)}</div><div className="text-xs text-muted-foreground">{patternLabel(pattern.patternType)} · {pattern.cycleWeeks}-week cycle</div></TableCell>
                        <TableCell><div className="flex max-w-60 flex-wrap gap-1">{pattern.offDays.map((day) => <Badge variant="outline" key={`${day.weekNumberInCycle}-${day.dayOfWeek}`}>W{day.weekNumberInCycle} {DAYS.find((item) => item.value === day.dayOfWeek)?.short}{day.isFullDay ? "" : " ½"}</Badge>)}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">{dateRange(pattern.effectiveFrom, pattern.effectiveTo)}</TableCell>
                        <TableCell><Badge variant={pattern.isActive ? "default" : "secondary"}>{pattern.isActive ? "Active" : "Inactive"}</Badge></TableCell>
                        <TableCell><div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" aria-label="Edit weekly-off pattern" onClick={() => openEdit(pattern)}><Pencil className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label={pattern.isActive ? "Deactivate weekly-off pattern" : "Activate weekly-off pattern"} onClick={() => setConfirmTarget({ type: "toggle", pattern })}><Power className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="icon" aria-label="Delete weekly-off pattern" onClick={() => setConfirmTarget({ type: "delete", pattern })}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                        </div></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
          {data && <PaginationControls page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} disabled={loading} />}
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !submitting && setFormOpen(open)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <form onSubmit={submitForm}>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit weekly-off pattern" : "Create weekly-off pattern"}</DialogTitle>
              <DialogDescription>Employee rest days follow this cycle from the effective start date. Brand operating days remain separate.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 space-y-4">
              {formError && <StatusBanner variant="error" message={formError} />}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 lg:col-span-2"><Label htmlFor="weekly-employee">Employee</Label><select id="weekly-employee" value={form.employeeId} onChange={(event) => setForm((current) => ({ ...current, employeeId: event.target.value }))} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select employee</option>{data?.employees.filter((employee) => employee.isActive || employee.id === editing?.employeeId).map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}{employee.isActive ? "" : " (inactive)"}</option>)}</select><FieldErrorText message={fieldErrors.employeeId} /></div>
                <div className="space-y-1.5"><Label htmlFor="weekly-name">Pattern name</Label><Input id="weekly-name" value={form.patternName} onChange={(event) => setForm((current) => ({ ...current, patternName: event.target.value }))} placeholder="Optional" aria-invalid={Boolean(fieldErrors.patternName)} /><FieldErrorText message={fieldErrors.patternName} /></div>
                <div className="space-y-1.5"><Label htmlFor="weekly-type">Pattern type</Label><select id="weekly-type" value={form.patternType} onChange={(event) => changePatternType(event.target.value as WeeklyOffPatternType)} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm">{Object.values(WeeklyOffPatternType).map((type) => <option key={type} value={type}>{patternLabel(type)}</option>)}</select><FieldErrorText message={fieldErrors.patternType} /></div>
                <div className="space-y-1.5"><Label htmlFor="weekly-cycle">Cycle length (weeks)</Label><Input id="weekly-cycle" type="number" min={form.patternType === WeeklyOffPatternType.FIXED ? 1 : 2} max={12} disabled={form.patternType === WeeklyOffPatternType.FIXED} value={form.cycleWeeks} onChange={(event) => changeCycleWeeks(event.target.value)} aria-invalid={Boolean(fieldErrors.cycleWeeks)} /><FieldErrorText message={fieldErrors.cycleWeeks} /></div>
                <div className="space-y-1.5"><Label htmlFor="weekly-from">Effective from</Label><Input id="weekly-from" type="date" value={form.effectiveFrom} onChange={(event) => setForm((current) => ({ ...current, effectiveFrom: event.target.value }))} required aria-invalid={Boolean(fieldErrors.effectiveFrom)} /><FieldErrorText message={fieldErrors.effectiveFrom} /></div>
                <div className="space-y-1.5"><Label htmlFor="weekly-to">Effective to</Label><Input id="weekly-to" type="date" value={form.effectiveTo} onChange={(event) => setForm((current) => ({ ...current, effectiveTo: event.target.value }))} aria-invalid={Boolean(fieldErrors.effectiveTo)} /><FieldErrorText message={fieldErrors.effectiveTo} /></div>
                <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => setForm((current) => ({ ...current, isActive: event.target.checked }))} />Active pattern</label>
              </div>
              <div className="space-y-2">
                <div><p className="text-sm font-medium">Days off in each cycle week</p><p className="text-xs text-muted-foreground">Select at least one day. Unchecked days remain working days.</p><FieldErrorText message={fieldErrors.offDays} /></div>
                <div className="space-y-3">
                  {Array.from({ length: cycleCount }, (_, index) => index + 1).map((week) => (
                    <div key={week} className="rounded-lg border border-border p-3">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Week {week}</p>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        {DAYS.map((day) => {
                          const entry = form.offDays.find((item) => item.weekNumberInCycle === week && item.dayOfWeek === day.value);
                          return <div key={day.value} className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-2.5 py-2">
                            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(entry)} onChange={(event) => toggleOffDay(week, day.value, event.target.checked)} />{day.label}</label>
                            {entry && <select aria-label={`${day.label}, week ${week} duration`} value={entry.isFullDay ? "full" : "half"} onChange={(event) => setForm((current) => ({ ...current, offDays: current.offDays.map((item) => item.weekNumberInCycle === week && item.dayOfWeek === day.value ? { ...item, isFullDay: event.target.value === "full" } : item) }))} className="h-7 rounded-md border border-input bg-white px-1.5 text-xs"><option value="full">Full day</option><option value="half">Half day</option></select>}
                          </div>;
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5"><Label htmlFor="weekly-notes">Notes</Label><Textarea id="weekly-notes" rows={2} value={form.notes} onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))} aria-invalid={Boolean(fieldErrors.notes)} /><FieldErrorText message={fieldErrors.notes} /></div>
            </div>
            <DialogFooter className="mt-5">
              <Button type="button" variant="outline" disabled={submitting} onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting || !data?.employees.length}>{submitting ? "Saving..." : editing ? "Save changes" : "Create pattern"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
        title={confirmTarget?.type === "delete" ? "Delete weekly-off pattern?" : `${confirmTarget?.pattern.isActive ? "Deactivate" : "Activate"} weekly-off pattern?`}
        description={confirmTarget?.type === "delete" ? `This removes the pattern for ${confirmTarget.pattern.employeeName}. This action cannot be undone.` : `This changes the active status for ${confirmTarget?.pattern.employeeName}'s pattern.`}
        confirmLabel={confirmTarget?.type === "delete" ? "Delete pattern" : confirmTarget?.pattern.isActive ? "Deactivate" : "Activate"}
        destructive={confirmTarget?.type === "delete"}
        pending={confirmPending}
        onConfirm={confirmAction}
      />
    </div>
  );
}
