"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarDays,
  Eye,
  Pencil,
  Plus,
  Power,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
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
import { Textarea } from "@/components/ui/textarea";
import {
  ConfirmActionDialog,
  EmptyStateBlock,
  FieldErrorText,
  LoadingStateCard,
  PaginationControls,
  StatusBanner,
} from "@/components/shared/management-feedback";
import { EmploymentType } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { EmployeeDTO, EmployeeListResponse } from "@/services/employee.service";

interface EmployeeFormState {
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  employmentType: EmploymentType;
  podId: string;
  weeklyCapacityHours: string;
  joiningDate: string;
  exitDate: string;
  timezone: string;
  isActive: boolean;
  notes: string;
}

const EMPTY_FORM: EmployeeFormState = {
  employeeCode: "",
  name: "",
  email: "",
  designation: "",
  employmentType: EmploymentType.FULL_TIME,
  podId: "none",
  weeklyCapacityHours: "40",
  joiningDate: "",
  exitDate: "",
  timezone: "UTC",
  isActive: true,
  notes: "",
};

const EMPLOYMENT_LABEL: Record<EmploymentType, string> = {
  FULL_TIME: "Full-time",
  PART_TIME: "Part-time",
  CONTRACT: "Contract",
};

export function EmployeesWorkspace() {
  const [data, setData] = React.useState<EmployeeListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [podFilter, setPodFilter] = React.useState("all");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingEmployee, setEditingEmployee] = React.useState<EmployeeDTO | null>(null);
  const [form, setForm] = React.useState<EmployeeFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [detailEmployee, setDetailEmployee] = React.useState<EmployeeDTO | null>(null);

  const [confirmState, setConfirmState] = React.useState<{
    type: "toggle" | "delete";
    employee: EmployeeDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const fetchEmployees = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (podFilter !== "all") qs.set("podId", podFilter);
    if (typeFilter !== "all") qs.set("employmentType", typeFilter);

    return apiRequest<EmployeeListResponse>(`/api/employees?${qs.toString()}`);
  }, [page, searchQuery, statusFilter, podFilter, typeFilter]);

  const loadEmployees = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchEmployees();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load employees.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchEmployees]);

  React.useEffect(() => {
    let cancelled = false;
    fetchEmployees()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load employees.",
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
  }, [fetchEmployees]);

  function openCreateDialog() {
    setEditingEmployee(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(emp: EmployeeDTO) {
    setEditingEmployee(emp);
    setForm({
      employeeCode: emp.employeeCode,
      name: emp.name,
      email: emp.email,
      designation: emp.designation,
      employmentType: emp.employmentType,
      podId: emp.pod?.id ?? "none",
      weeklyCapacityHours: String(emp.weeklyCapacityHours),
      joiningDate: emp.joiningDate ?? "",
      exitDate: emp.exitDate ?? "",
      timezone: emp.timezone,
      isActive: emp.isActive,
      notes: emp.notes ?? "",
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
      employeeCode: form.employeeCode,
      name: form.name,
      email: form.email,
      designation: form.designation,
      employmentType: form.employmentType,
      podId: form.podId === "none" ? null : form.podId,
      weeklyCapacityHours: Number(form.weeklyCapacityHours),
      joiningDate: form.joiningDate || null,
      exitDate: form.exitDate || null,
      timezone: form.timezone || "UTC",
      isActive: form.isActive,
      notes: form.notes || null,
    };

    try {
      if (editingEmployee) {
        const res = await apiRequest<{ item: EmployeeDTO }>(
          `/api/employees/${editingEmployee.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(`Updated employee ${res.item.name} (${res.item.employeeCode}).`);
      } else {
        const res = await apiRequest<{ item: EmployeeDTO }>("/api/employees", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created employee ${res.item.name} (${res.item.employeeCode}).`);
      }
      setFormOpen(false);
      await loadEmployees();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save employee record.");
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
      const { type, employee } = confirmState;
      if (type === "toggle") {
        const nextActive = !employee.isActive;
        await apiRequest<{ item: EmployeeDTO }>(`/api/employees/${employee.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "toggleStatus", isActive: nextActive }),
        });
        setSuccessMessage(
          `${employee.name} has been ${nextActive ? "reactivated" : "deactivated"}.`,
        );
      } else {
        await apiRequest<{ deleted: boolean }>(`/api/employees/${employee.id}`, {
          method: "DELETE",
        });
        setSuccessMessage(`Deleted employee ${employee.name}.`);
      }
      setConfirmState(null);
      await loadEmployees();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Action could not be completed.",
      );
      setConfirmState(null);
    } finally {
      setConfirmPending(false);
    }
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setSearchQuery(searchInput.trim());
  }

  const pods = data?.pods ?? [];
  const items = data?.items ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Employees
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage workforce directory, pod membership, capacity, and active status.
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-fit bg-cyan-600 text-white hover:bg-cyan-700">
          <Plus className="mr-1.5 h-4 w-4" />
          Add Employee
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
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form onSubmit={handleSearchSubmit} className="flex w-full max-w-md gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search ID, name, email, or designation..."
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
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={podFilter}
                onValueChange={(v) => {
                  setPodFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44">
                  <SelectValue placeholder="Pod" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Pods</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {pods.map((pod) => (
                    <SelectItem key={pod.id} value={pod.id}>
                      {pod.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={typeFilter}
                onValueChange={(v) => {
                  setTypeFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-36">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value={EmploymentType.FULL_TIME}>Full-time</SelectItem>
                  <SelectItem value={EmploymentType.PART_TIME}>Part-time</SelectItem>
                  <SelectItem value={EmploymentType.CONTRACT}>Contract</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading employee directory..." />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No employees found"
              description="Adjust your filters or add a new employee to the directory."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Employee
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Employee</TableHead>
                    <TableHead className="hidden md:table-cell">Designation</TableHead>
                    <TableHead className="hidden sm:table-cell">Pod</TableHead>
                    <TableHead className="hidden lg:table-cell">Type</TableHead>
                    <TableHead>Assignments</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((emp) => (
                    <TableRow key={emp.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-cyan-700">
                              {emp.employeeCode}
                            </span>
                            <span className="font-medium text-slate-900">
                              {emp.name}
                            </span>
                          </div>
                          <span className="text-xs text-muted-foreground">
                            {emp.email}
                          </span>
                          <span className="mt-0.5 text-xs text-slate-600 md:hidden">
                            {emp.designation}
                            {emp.pod ? ` · ${emp.pod.name}` : ""}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-slate-700 md:table-cell">
                        {emp.designation}
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {emp.pod ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-700">{emp.pod.name}</span>
                            {emp.ledPods.length > 0 && (
                              <Badge
                                variant="outline"
                                className="border-cyan-200 bg-cyan-50 text-[10px] text-cyan-800"
                              >
                                Lead
                              </Badge>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell">
                        <span className="text-xs text-slate-700">
                          {EMPLOYMENT_LABEL[emp.employmentType]} · {emp.weeklyCapacityHours}h
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="text-xs font-medium text-slate-900">
                            {emp.assignments.filter((a) => a.status === "ACTIVE").length} active
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {emp.activeAllocationPercentage}% allocated
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={emp.isActive ? "outline" : "secondary"}
                          className={
                            emp.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }
                        >
                          {emp.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            asChild
                            title={`View ${emp.name} schedule`}
                          >
                            <Link href={`/rosters?view=employee&employeeId=${emp.id}`} aria-label={`View schedule for ${emp.name}`}>
                              <CalendarDays className="h-4 w-4 text-cyan-700" />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View ${emp.name}`}
                            onClick={() => setDetailEmployee(emp)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${emp.name}`}
                            onClick={() => openEditDialog(emp)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={
                              emp.isActive
                                ? `Deactivate ${emp.name}`
                                : `Reactivate ${emp.name}`
                            }
                            onClick={() =>
                              setConfirmState({ type: "toggle", employee: emp })
                            }
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={!emp.canDelete}
                            title={
                              emp.canDelete
                                ? `Delete ${emp.name}`
                                : "Cannot delete employee with existing assignments or historical records"
                            }
                            aria-label={`Delete ${emp.name}`}
                            onClick={() =>
                              setConfirmState({ type: "delete", employee: emp })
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

      {/* Add / Edit Employee Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingEmployee ? `Edit ${editingEmployee.name}` : "Add Employee"}
            </DialogTitle>
            <DialogDescription>
              Employee ID and email must be unique across the organization.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="emp-code">Employee ID *</Label>
                <Input
                  id="emp-code"
                  value={form.employeeCode}
                  onChange={(e) => setForm({ ...form, employeeCode: e.target.value })}
                  placeholder="EMP-037"
                  required
                />
                <FieldErrorText message={fieldErrors.employeeCode} />
              </div>

              <div>
                <Label htmlFor="emp-name">Full Name *</Label>
                <Input
                  id="emp-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Jordan Rivera"
                  required
                />
                <FieldErrorText message={fieldErrors.name} />
              </div>

              <div>
                <Label htmlFor="emp-email">Email *</Label>
                <Input
                  id="emp-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="jordan.rivera@rosteriq.example"
                  required
                />
                <FieldErrorText message={fieldErrors.email} />
              </div>

              <div>
                <Label htmlFor="emp-designation">Designation *</Label>
                <Input
                  id="emp-designation"
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="Operations Specialist"
                  required
                />
                <FieldErrorText message={fieldErrors.designation} />
              </div>

              <div>
                <Label>Employment Type</Label>
                <Select
                  value={form.employmentType}
                  onValueChange={(v) =>
                    setForm({ ...form, employmentType: v as EmploymentType })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={EmploymentType.FULL_TIME}>Full-time</SelectItem>
                    <SelectItem value={EmploymentType.PART_TIME}>Part-time</SelectItem>
                    <SelectItem value={EmploymentType.CONTRACT}>Contract</SelectItem>
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.employmentType} />
              </div>

              <div>
                <Label>Pod</Label>
                <Select
                  value={form.podId}
                  onValueChange={(v) => setForm({ ...form, podId: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {pods.map((pod) => (
                      <SelectItem key={pod.id} value={pod.id}>
                        {pod.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.podId} />
              </div>

              <div>
                <Label htmlFor="emp-hours">Weekly Capacity Hours *</Label>
                <Input
                  id="emp-hours"
                  type="number"
                  min={1}
                  max={168}
                  step="0.5"
                  value={form.weeklyCapacityHours}
                  onChange={(e) =>
                    setForm({ ...form, weeklyCapacityHours: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={fieldErrors.weeklyCapacityHours} />
              </div>

              <div>
                <Label htmlFor="emp-tz">Timezone</Label>
                <Input
                  id="emp-tz"
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  placeholder="UTC"
                />
                <FieldErrorText message={fieldErrors.timezone} />
              </div>

              <div>
                <Label htmlFor="emp-join">Joining Date</Label>
                <Input
                  id="emp-join"
                  type="date"
                  value={form.joiningDate}
                  onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
                />
                <FieldErrorText message={fieldErrors.joiningDate} />
              </div>

              <div>
                <Label htmlFor="emp-exit">Exit Date</Label>
                <Input
                  id="emp-exit"
                  type="date"
                  value={form.exitDate}
                  onChange={(e) => setForm({ ...form, exitDate: e.target.value })}
                />
                <FieldErrorText message={fieldErrors.exitDate} />
              </div>
            </div>

            <div>
              <Label htmlFor="emp-notes">Notes</Label>
              <Textarea
                id="emp-notes"
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                placeholder="Optional operational notes..."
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
                  : editingEmployee
                    ? "Save Changes"
                    : "Create Employee"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Employee Detail Dialog */}
      <Dialog
        open={Boolean(detailEmployee)}
        onOpenChange={(open) => !open && setDetailEmployee(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detailEmployee && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-cyan-600" />
                  <DialogTitle>
                    {detailEmployee.name} ({detailEmployee.employeeCode})
                  </DialogTitle>
                </div>
                <DialogDescription>
                  {detailEmployee.designation} · {detailEmployee.email}
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 rounded-lg border border-border bg-slate-50/70 p-3.5 text-xs sm:grid-cols-3">
                <div>
                  <span className="text-muted-foreground">Status</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {detailEmployee.isActive ? "Active" : "Inactive"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Employment</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {EMPLOYMENT_LABEL[detailEmployee.employmentType]} (
                    {detailEmployee.weeklyCapacityHours}h/wk)
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Pod</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {detailEmployee.pod?.name ?? "Unassigned"}
                    {detailEmployee.ledPods.length > 0 ? " (Pod Lead)" : ""}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Active Allocation</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {detailEmployee.activeAllocationPercentage}%
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Joining Date</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {detailEmployee.joiningDate ?? "Not specified"}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">Dependencies</span>
                  <p className="mt-0.5 font-medium text-slate-900">
                    {detailEmployee.dependencyCount} linked record(s)
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Brand &amp; Process Assignments ({detailEmployee.assignments.length})
                </h4>
                {detailEmployee.assignments.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No assignments recorded for this employee yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailEmployee.assignments.map((asgn) => (
                      <div
                        key={asgn.id}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {asgn.brandName} — {asgn.processName}
                          </p>
                          <p className="text-muted-foreground">
                            Effective {asgn.effectiveFrom}
                            {asgn.effectiveTo ? ` to ${asgn.effectiveTo}` : " (Ongoing)"}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">{asgn.role}</Badge>
                          <Badge variant="secondary">{asgn.allocationPercentage}%</Badge>
                          <Badge
                            variant={asgn.status === "ACTIVE" ? "outline" : "secondary"}
                            className={
                              asgn.status === "ACTIVE"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : undefined
                            }
                          >
                            {asgn.status}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog */}
      <ConfirmActionDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={
          confirmState?.type === "delete"
            ? `Delete ${confirmState.employee.name}?`
            : confirmState?.employee.isActive
              ? `Deactivate ${confirmState?.employee.name}?`
              : `Reactivate ${confirmState?.employee.name}?`
        }
        description={
          confirmState?.type === "delete"
            ? "This permanently removes the employee record. Only employees with zero historical or assignment dependencies can be deleted."
            : confirmState?.employee.isActive
              ? "Deactivating prevents new active assignments while preserving historical roster and assignment records."
              : "Reactivating restores this employee for active assignments and pod lead eligibility."
        }
        confirmLabel={
          confirmState?.type === "delete"
            ? "Delete"
            : confirmState?.employee.isActive
              ? "Deactivate"
              : "Reactivate"
        }
        destructive={
          confirmState?.type === "delete" || Boolean(confirmState?.employee.isActive)
        }
        pending={confirmPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
