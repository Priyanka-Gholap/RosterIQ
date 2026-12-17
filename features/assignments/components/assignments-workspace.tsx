"use client";

import * as React from "react";
import {
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Search,
  StopCircle,
  Trash2,
} from "lucide-react";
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
import { AssignmentRole, AssignmentStatus } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type {
  AssignmentDTO,
  AssignmentListResponse,
} from "@/services/assignment.service";

interface AssignmentFormState {
  employeeId: string;
  brandProcessId: string;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: string;
  effectiveFrom: string;
  effectiveTo: string;
  notes: string;
}

export function AssignmentsWorkspace() {
  const [data, setData] = React.useState<AssignmentListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [roleFilter, setRoleFilter] = React.useState("all");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [processFilter, setProcessFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AssignmentDTO | null>(null);
  const [form, setForm] = React.useState<AssignmentFormState>({
    employeeId: "",
    brandProcessId: "",
    role: AssignmentRole.PRIMARY,
    status: AssignmentStatus.ACTIVE,
    allocationPercentage: "50",
    effectiveFrom: "",
    effectiveTo: "",
    notes: "",
  });
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [confirmState, setConfirmState] = React.useState<{
    action: "pause" | "resume" | "end" | "delete";
    assignment: AssignmentDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const fetchAssignments = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (roleFilter !== "all") qs.set("role", roleFilter);
    if (brandFilter !== "all") qs.set("brandId", brandFilter);
    if (processFilter !== "all") qs.set("processId", processFilter);

    return apiRequest<AssignmentListResponse>(
      `/api/assignments?${qs.toString()}`,
    );
  }, [page, searchQuery, statusFilter, roleFilter, brandFilter, processFilter]);

  const loadAssignments = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchAssignments();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load assignments.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAssignments]);

  React.useEffect(() => {
    let cancelled = false;
    fetchAssignments()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load assignments.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAssignments]);

  function openCreateDialog() {
    const defaultEmp = data?.employees.find((e) => e.isActive)?.id ?? "";
    const defaultBp = data?.brandProcesses.find((bp) => bp.isActive)?.id ?? "";
    setEditing(null);
    setForm({
      employeeId: defaultEmp,
      brandProcessId: defaultBp,
      role: AssignmentRole.PRIMARY,
      status: AssignmentStatus.ACTIVE,
      allocationPercentage: "50",
      effectiveFrom: new Date().toISOString().slice(0, 10),
      effectiveTo: "",
      notes: "",
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(asgn: AssignmentDTO) {
    setEditing(asgn);
    setForm({
      employeeId: asgn.employeeId,
      brandProcessId: asgn.brandProcessId,
      role: asgn.role,
      status: asgn.status,
      allocationPercentage: String(asgn.allocationPercentage),
      effectiveFrom: asgn.effectiveFrom,
      effectiveTo: asgn.effectiveTo ?? "",
      notes: asgn.notes ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    const payload = {
      employeeId: form.employeeId,
      brandProcessId: form.brandProcessId,
      role: form.role,
      status: form.status,
      allocationPercentage: Number(form.allocationPercentage),
      effectiveFrom: form.effectiveFrom,
      effectiveTo: form.effectiveTo || null,
      notes: form.notes || null,
    };

    try {
      if (editing) {
        const res = await apiRequest<{ item: AssignmentDTO }>(
          `/api/assignments/${editing.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(
          `Updated assignment for ${res.item.employeeName} on ${res.item.brandName} — ${res.item.processName}.`,
        );
      } else {
        const res = await apiRequest<{ item: AssignmentDTO }>("/api/assignments", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(
          `Created ${res.item.role.toLowerCase()} assignment for ${res.item.employeeName}.`,
        );
      }
      setFormOpen(false);
      await loadAssignments();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save assignment.");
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
      const { action, assignment } = confirmState;
      if (action === "delete") {
        await apiRequest<{ deleted: boolean }>(
          `/api/assignments/${assignment.id}`,
          { method: "DELETE" },
        );
        setSuccessMessage(`Deleted assignment for ${assignment.employeeName}.`);
      } else {
        const targetStatus =
          action === "pause"
            ? AssignmentStatus.PAUSED
            : action === "resume"
              ? AssignmentStatus.ACTIVE
              : AssignmentStatus.ENDED;

        await apiRequest<{ item: AssignmentDTO }>(
          `/api/assignments/${assignment.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              action: "transitionStatus",
              status: targetStatus,
            }),
          },
        );
        setSuccessMessage(
          `Assignment for ${assignment.employeeName} (${assignment.brandName} — ${assignment.processName}) is now ${targetStatus}.`,
        );
      }
      setConfirmState(null);
      await loadAssignments();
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
  const employees = data?.employees ?? [];
  const brandProcesses = data?.brandProcesses ?? [];
  const brands = data?.brands ?? [];
  const processes = data?.processes ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Assignments
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage primary, secondary, and backup employee allocations across brands
            and processes.
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-fit bg-cyan-600 text-white hover:bg-cyan-700">
          <Plus className="mr-1.5 h-4 w-4" />
          New Assignment
        </Button>
      </div>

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
                  placeholder="Search employee, brand, or process..."
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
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
                  <SelectItem value={AssignmentStatus.ACTIVE}>Active</SelectItem>
                  <SelectItem value={AssignmentStatus.PAUSED}>Paused</SelectItem>
                  <SelectItem value={AssignmentStatus.ENDED}>Ended</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={roleFilter}
                onValueChange={(v) => {
                  setRoleFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Roles</SelectItem>
                  <SelectItem value={AssignmentRole.PRIMARY}>Primary</SelectItem>
                  <SelectItem value={AssignmentRole.SECONDARY}>Secondary</SelectItem>
                  <SelectItem value={AssignmentRole.BACKUP}>Backup</SelectItem>
                </SelectContent>
              </Select>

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
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading assignments..." />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No assignments found"
              description="Adjust filters or create a new employee assignment."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  New Assignment
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Employee</TableHead>
                    <TableHead>Brand &amp; Process</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Allocation</TableHead>
                    <TableHead className="hidden md:table-cell">Effective Dates</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((asgn) => (
                    <TableRow key={asgn.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900">
                            {asgn.employeeName}
                          </span>
                          <span className="font-mono text-xs text-cyan-700">
                            {asgn.employeeCode}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900">
                            {asgn.brandName}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {asgn.processName} · {asgn.staffingMode}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            asgn.role === AssignmentRole.PRIMARY
                              ? "border-cyan-200 bg-cyan-50 text-cyan-800"
                              : undefined
                          }
                        >
                          {asgn.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {asgn.allocationPercentage}%
                        </span>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="text-xs text-slate-700">
                          {asgn.effectiveFrom} → {asgn.effectiveTo ?? "Ongoing"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            asgn.status === AssignmentStatus.ACTIVE
                              ? "outline"
                              : "secondary"
                          }
                          className={
                            asgn.status === AssignmentStatus.ACTIVE
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : asgn.status === AssignmentStatus.PAUSED
                                ? "border-amber-200 bg-amber-50 text-amber-800"
                                : "bg-slate-100 text-slate-600"
                          }
                        >
                          {asgn.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit assignment for ${asgn.employeeName}`}
                            onClick={() => openEditDialog(asgn)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          {asgn.status === AssignmentStatus.ACTIVE && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Pause assignment"
                              aria-label={`Pause assignment for ${asgn.employeeName}`}
                              onClick={() =>
                                setConfirmState({ action: "pause", assignment: asgn })
                              }
                            >
                              <PauseCircle className="h-4 w-4 text-amber-600" />
                            </Button>
                          )}
                          {asgn.status === AssignmentStatus.PAUSED && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Resume assignment"
                              aria-label={`Resume assignment for ${asgn.employeeName}`}
                              onClick={() =>
                                setConfirmState({ action: "resume", assignment: asgn })
                              }
                            >
                              <PlayCircle className="h-4 w-4 text-emerald-600" />
                            </Button>
                          )}
                          {asgn.status !== AssignmentStatus.ENDED && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="End assignment"
                              aria-label={`End assignment for ${asgn.employeeName}`}
                              onClick={() =>
                                setConfirmState({ action: "end", assignment: asgn })
                              }
                            >
                              <StopCircle className="h-4 w-4 text-slate-600" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={!asgn.canDelete}
                            title={
                              asgn.canDelete
                                ? "Delete assignment"
                                : "Cannot delete assignment referenced by historical roster entries"
                            }
                            aria-label={`Delete assignment for ${asgn.employeeName}`}
                            onClick={() =>
                              setConfirmState({ action: "delete", assignment: asgn })
                            }
                          >
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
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

      {/* Create / Edit Assignment Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Assignment" : "New Employee Assignment"}
            </DialogTitle>
            <DialogDescription>
              Assign an employee to a Brand &amp; Process configuration. Active
              overlapping assignments cannot exceed 100% total allocation.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}

            <div>
              <Label>Employee *</Label>
              <Select
                value={form.employeeId}
                onValueChange={(v) => setForm({ ...form, employeeId: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select employee" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((emp) => (
                    <SelectItem
                      key={emp.id}
                      value={emp.id}
                      disabled={!emp.isActive && emp.id !== editing?.employeeId}
                    >
                      {emp.employeeCode} — {emp.name}
                      {!emp.isActive ? " (Inactive)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldErrorText message={fieldErrors.employeeId} />
            </div>

            <div>
              <Label>Brand &amp; Process *</Label>
              <Select
                value={form.brandProcessId}
                onValueChange={(v) => setForm({ ...form, brandProcessId: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select brand and process" />
                </SelectTrigger>
                <SelectContent>
                  {brandProcesses.map((bp) => (
                    <SelectItem
                      key={bp.id}
                      value={bp.id}
                      disabled={!bp.isActive && bp.id !== editing?.brandProcessId}
                    >
                      {bp.brandName} — {bp.processName} ({bp.staffingMode})
                      {!bp.isActive ? " [Inactive]" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldErrorText message={fieldErrors.brandProcessId} />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <Label>Role *</Label>
                <Select
                  value={form.role}
                  onValueChange={(v) =>
                    setForm({ ...form, role: v as AssignmentRole })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AssignmentRole.PRIMARY}>PRIMARY</SelectItem>
                    <SelectItem value={AssignmentRole.SECONDARY}>SECONDARY</SelectItem>
                    <SelectItem value={AssignmentRole.BACKUP}>BACKUP</SelectItem>
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.role} />
              </div>

              <div>
                <Label>Status *</Label>
                <Select
                  value={form.status}
                  onValueChange={(v) =>
                    setForm({ ...form, status: v as AssignmentStatus })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={AssignmentStatus.ACTIVE}>ACTIVE</SelectItem>
                    <SelectItem value={AssignmentStatus.PAUSED}>PAUSED</SelectItem>
                    <SelectItem value={AssignmentStatus.ENDED}>ENDED</SelectItem>
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.status} />
              </div>

              <div>
                <Label htmlFor="asgn-alloc">Allocation % *</Label>
                <Input
                  id="asgn-alloc"
                  type="number"
                  min={1}
                  max={100}
                  value={form.allocationPercentage}
                  onChange={(e) =>
                    setForm({ ...form, allocationPercentage: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.allocationPercentage} />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="asgn-from">Effective From *</Label>
                <Input
                  id="asgn-from"
                  type="date"
                  value={form.effectiveFrom}
                  onChange={(e) =>
                    setForm({ ...form, effectiveFrom: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.effectiveFrom} />
              </div>

              <div>
                <Label htmlFor="asgn-to">Effective To</Label>
                <Input
                  id="asgn-to"
                  type="date"
                  value={form.effectiveTo}
                  onChange={(e) =>
                    setForm({ ...form, effectiveTo: e.target.value })
                  }
                />
                <FieldErrorText message={fieldErrors.effectiveTo} />
              </div>
            </div>

            <div>
              <Label htmlFor="asgn-notes">Notes</Label>
              <Textarea
                id="asgn-notes"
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
                  : editing
                    ? "Save Changes"
                    : "Create Assignment"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={
          confirmState?.action === "delete"
            ? "Delete Assignment?"
            : confirmState?.action === "pause"
              ? "Pause Assignment?"
              : confirmState?.action === "resume"
                ? "Resume Assignment?"
                : "End Assignment?"
        }
        description={
          confirmState
            ? confirmState.action === "delete"
              ? `Permanently delete ${confirmState.assignment.employeeName}'s assignment on ${confirmState.assignment.brandName} — ${confirmState.assignment.processName}?`
              : confirmState.action === "end"
                ? `Mark ${confirmState.assignment.employeeName}'s assignment on ${confirmState.assignment.brandName} — ${confirmState.assignment.processName} as ENDED? Ended assignments remain in history and cannot be reopened.`
                : confirmState.action === "pause"
                  ? `Pause ${confirmState.assignment.employeeName}'s assignment on ${confirmState.assignment.brandName} — ${confirmState.assignment.processName}?`
                  : `Resume ${confirmState.assignment.employeeName}'s assignment (${confirmState.assignment.allocationPercentage}%)? Server checks will verify active capacity remains <= 100%.`
            : ""
        }
        confirmLabel={
          confirmState?.action === "delete"
            ? "Delete"
            : confirmState?.action === "pause"
              ? "Pause"
              : confirmState?.action === "resume"
                ? "Resume"
                : "End Assignment"
        }
        destructive={
          confirmState?.action === "delete" || confirmState?.action === "end"
        }
        pending={confirmPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
