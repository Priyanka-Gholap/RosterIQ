"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays, Eye, Layers, Pencil, Plus, Search, UserCheck } from "lucide-react";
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
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { PodDTO, PodListResponse } from "@/services/pod.service";

interface PodFormState {
  code: string;
  name: string;
  description: string;
  leadId: string;
  memberIds: string[];
  isActive: boolean;
}

const EMPTY_FORM: PodFormState = {
  code: "",
  name: "",
  description: "",
  leadId: "none",
  memberIds: [],
  isActive: true,
};

export function PodsWorkspace() {
  const [data, setData] = React.useState<PodListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingPod, setEditingPod] = React.useState<PodDTO | null>(null);
  const [form, setForm] = React.useState<PodFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [detailPod, setDetailPod] = React.useState<PodDTO | null>(null);

  const [leadDialogPod, setLeadDialogPod] = React.useState<PodDTO | null>(null);
  const [selectedLeadId, setSelectedLeadId] = React.useState("none");
  const [leadConfirmOpen, setLeadConfirmOpen] = React.useState(false);
  const [leadPending, setLeadPending] = React.useState(false);

  const fetchPods = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (statusFilter !== "all") qs.set("status", statusFilter);

    return apiRequest<PodListResponse>(`/api/pods?${qs.toString()}`);
  }, [page, searchQuery, statusFilter]);

  const loadPods = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchPods();
      setData(res);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Failed to load pods.");
    } finally {
      setLoading(false);
    }
  }, [fetchPods]);

  React.useEffect(() => {
    let cancelled = false;
    fetchPods()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load pods.",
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
  }, [fetchPods]);

  function openCreateDialog() {
    setEditingPod(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(pod: PodDTO) {
    setEditingPod(pod);
    setForm({
      code: pod.code ?? "",
      name: pod.name,
      description: pod.description ?? "",
      leadId: pod.lead?.id ?? "none",
      memberIds: pod.members.map((m) => m.id),
      isActive: pod.isActive,
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function toggleMember(empId: string) {
    setForm((prev) => {
      const exists = prev.memberIds.includes(empId);
      const nextMembers = exists
        ? prev.memberIds.filter((id) => id !== empId)
        : [...prev.memberIds, empId];
      return { ...prev, memberIds: nextMembers };
    });
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    const leadId = form.leadId === "none" ? null : form.leadId;
    const payload = {
      code: form.code || null,
      name: form.name,
      description: form.description || null,
      leadId,
      memberIds: editingPod ? form.memberIds : undefined,
      isActive: form.isActive,
    };

    try {
      if (editingPod) {
        const res = await apiRequest<{ item: PodDTO }>(`/api/pods/${editingPod.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Updated pod ${res.item.name}.`);
      } else {
        const res = await apiRequest<{ item: PodDTO }>("/api/pods", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created pod ${res.item.name}.`);
      }
      setFormOpen(false);
      await loadPods();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save pod.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignLeadConfirm() {
    if (!leadDialogPod) return;
    setLeadPending(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const res = await apiRequest<{ item: PodDTO }>(
        `/api/pods/${leadDialogPod.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            action: "assignLead",
            leadId: selectedLeadId === "none" ? null : selectedLeadId,
          }),
        },
      );
      setSuccessMessage(
        res.item.lead
          ? `Assigned ${res.item.lead.name} as pod lead for ${res.item.name}.`
          : `Cleared pod lead for ${res.item.name}.`,
      );
      setLeadConfirmOpen(false);
      setLeadDialogPod(null);
      await loadPods();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to update pod lead.",
      );
      setLeadConfirmOpen(false);
    } finally {
      setLeadPending(false);
    }
  }

  const items = data?.items ?? [];
  const employees = data?.employees ?? [];
  const activeEmployees = employees.filter((e) => e.isActive);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Pods
          </h2>
          <p className="text-sm text-muted-foreground">
            Organize cross-functional employee pods, leads, and membership rosters.
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-fit bg-cyan-600 text-white hover:bg-cyan-700">
          <Plus className="mr-1.5 h-4 w-4" />
          Add Pod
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
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
                  placeholder="Search pod name, code, or description..."
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>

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
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading pods..." />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No pods found"
              description="Adjust filters or create a new operational pod."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Pod
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Pod</TableHead>
                    <TableHead>Pod Lead</TableHead>
                    <TableHead>Members</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((pod) => (
                    <TableRow key={pod.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            {pod.code && (
                              <span className="font-mono text-xs font-semibold text-cyan-700">
                                {pod.code}
                              </span>
                            )}
                            <span className="font-medium text-slate-900">
                              {pod.name}
                            </span>
                          </div>
                          {pod.description && (
                            <span className="max-w-md truncate text-xs text-muted-foreground">
                              {pod.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        {pod.lead ? (
                          <div className="flex flex-col">
                            <span className="text-xs font-medium text-slate-900">
                              {pod.lead.name}
                            </span>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {pod.lead.employeeCode}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            No lead assigned
                          </span>
                        )}
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-medium text-slate-800">
                          {pod.memberCount} member(s)
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={pod.isActive ? "outline" : "secondary"}
                          className={
                            pod.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }
                        >
                          {pod.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            asChild
                            title={`View ${pod.name} roster`}
                          >
                            <Link href={`/rosters?view=pod&podId=${pod.id}`} aria-label={`View roster for ${pod.name}`}>
                              <CalendarDays className="h-4 w-4 text-cyan-700" />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View ${pod.name}`}
                            onClick={() => setDetailPod(pod)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Assign lead for ${pod.name}`}
                            title="Assign / change pod lead"
                            onClick={() => {
                              setLeadDialogPod(pod);
                              setSelectedLeadId(pod.lead?.id ?? "none");
                            }}
                          >
                            <UserCheck className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${pod.name}`}
                            onClick={() => openEditDialog(pod)}
                          >
                            <Pencil className="h-4 w-4" />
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

      {/* Add / Edit Pod Dialog */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editingPod ? `Edit ${editingPod.name}` : "Add Pod"}
            </DialogTitle>
            <DialogDescription>
              Pod leads must be active employees and automatically remain pod members.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="pod-name">Pod Name *</Label>
                <Input
                  id="pod-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="APAC Support Pod"
                  required
                />
                <FieldErrorText message={fieldErrors.name} />
              </div>
              <div>
                <Label htmlFor="pod-code">Pod Code</Label>
                <Input
                  id="pod-code"
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  placeholder="POD-APAC"
                />
                <FieldErrorText message={fieldErrors.code} />
              </div>
            </div>

            <div>
              <Label>Pod Lead</Label>
              <Select
                value={form.leadId}
                onValueChange={(v) => {
                  setForm((prev) => ({
                    ...prev,
                    leadId: v,
                    memberIds:
                      v !== "none" && !prev.memberIds.includes(v)
                        ? [...prev.memberIds, v]
                        : prev.memberIds,
                  }));
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No lead assigned</SelectItem>
                  {activeEmployees.map((emp) => {
                    const leadsOther =
                      emp.leadsPodId && emp.leadsPodId !== editingPod?.id;
                    return (
                      <SelectItem
                        key={emp.id}
                        value={emp.id}
                        disabled={Boolean(leadsOther)}
                      >
                        {emp.employeeCode} — {emp.name}
                        {leadsOther ? ` (Leads ${emp.leadsPodName})` : ""}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <FieldErrorText message={fieldErrors.leadId} />
            </div>

            <div>
              <Label htmlFor="pod-desc">Description</Label>
              <Textarea
                id="pod-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            {editingPod && (
              <div>
                <Label>Pod Status</Label>
                <Select
                  value={form.isActive ? "active" : "inactive"}
                  onValueChange={(v) => setForm({ ...form, isActive: v === "active" })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {editingPod && (
              <div>
                <Label>Pod Members ({form.memberIds.length} selected)</Label>
                <div className="mt-1.5 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2.5">
                  {employees.map((emp) => {
                    const checked = form.memberIds.includes(emp.id);
                    const isCurrentLead = form.leadId === emp.id;
                    const leadsOther =
                      emp.leadsPodId && emp.leadsPodId !== editingPod.id;

                    return (
                      <label
                        key={emp.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={isCurrentLead || Boolean(leadsOther)}
                            onChange={() => toggleMember(emp.id)}
                          />
                          <span className="font-mono text-cyan-700">
                            {emp.employeeCode}
                          </span>
                          <span className="font-medium text-slate-900">
                            {emp.name}
                          </span>
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {isCurrentLead
                            ? "Pod Lead"
                            : leadsOther
                              ? `Leads ${emp.leadsPodName}`
                              : emp.podName ?? "Unassigned"}
                        </span>
                      </label>
                    );
                  })}
                </div>
                <FieldErrorText message={fieldErrors.memberIds} />
              </div>
            )}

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
                {submitting ? "Saving..." : editingPod ? "Save Changes" : "Create Pod"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Change Pod Lead Dialog */}
      <Dialog
        open={Boolean(leadDialogPod)}
        onOpenChange={(open) => !open && setLeadDialogPod(null)}
      >
        <DialogContent className="sm:max-w-md">
          {leadDialogPod && (
            <>
              <DialogHeader>
                <DialogTitle>Assign Pod Lead — {leadDialogPod.name}</DialogTitle>
                <DialogDescription>
                  Select an active employee to lead this pod. They will also be
                  assigned as a member of the pod inside a transaction.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <Label>Pod Lead</Label>
                <Select value={selectedLeadId} onValueChange={setSelectedLeadId}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No lead assigned</SelectItem>
                    {activeEmployees.map((emp) => {
                      const leadsOther =
                        emp.leadsPodId && emp.leadsPodId !== leadDialogPod.id;
                      return (
                        <SelectItem
                          key={emp.id}
                          value={emp.id}
                          disabled={Boolean(leadsOther)}
                        >
                          {emp.employeeCode} — {emp.name}
                          {leadsOther ? ` (Leads ${emp.leadsPodName})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <Button
                  variant="outline"
                  onClick={() => setLeadDialogPod(null)}
                >
                  Cancel
                </Button>
                <Button
                  className="bg-cyan-600 text-white hover:bg-cyan-700"
                  onClick={() => setLeadConfirmOpen(true)}
                >
                  Update Pod Lead
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={leadConfirmOpen}
        onOpenChange={setLeadConfirmOpen}
        title={`Confirm Pod Lead Change`}
        description={`Update the pod lead for ${leadDialogPod?.name ?? "this pod"}?`}
        confirmLabel="Confirm Update"
        pending={leadPending}
        onConfirm={handleAssignLeadConfirm}
      />

      {/* Pod Detail Dialog */}
      <Dialog
        open={Boolean(detailPod)}
        onOpenChange={(open) => !open && setDetailPod(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detailPod && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-cyan-600" />
                  <DialogTitle>{detailPod.name}</DialogTitle>
                </div>
                <DialogDescription>
                  {detailPod.description || "No description recorded."}
                </DialogDescription>
              </DialogHeader>

              <div className="rounded-lg border border-border bg-slate-50/70 p-3.5 text-xs">
                <span className="text-muted-foreground">Pod Lead</span>
                <p className="mt-0.5 text-sm font-semibold text-slate-900">
                  {detailPod.lead
                    ? `${detailPod.lead.name} (${detailPod.lead.employeeCode}) — ${detailPod.lead.designation}`
                    : "Unassigned"}
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Members ({detailPod.members.length})
                </h4>
                {detailPod.members.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No employees assigned to this pod yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailPod.members.map((member) => (
                      <div
                        key={member.id}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-border p-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-cyan-700">
                              {member.employeeCode}
                            </span>
                            <span className="font-medium text-slate-900">
                              {member.name}
                            </span>
                            {member.isLead && (
                              <Badge
                                variant="outline"
                                className="border-cyan-200 bg-cyan-50 text-[10px] text-cyan-800"
                              >
                                Pod Lead
                              </Badge>
                            )}
                          </div>
                          <p className="text-muted-foreground">
                            {member.designation} · {member.email}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="secondary">
                            {member.activeAssignmentCount} active assignment(s)
                          </Badge>
                          <Badge
                            variant={member.isActive ? "outline" : "secondary"}
                            className={
                              member.isActive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : undefined
                            }
                          >
                            {member.isActive ? "Active" : "Inactive"}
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
    </div>
  );
}
