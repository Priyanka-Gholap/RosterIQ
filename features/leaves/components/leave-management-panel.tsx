"use client";

import * as React from "react";
import { Check, Pencil, Plus, Search, Trash2, X } from "lucide-react";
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
import { LeaveType, RequestStatus } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { LeaveListResponse, LeaveRequestDTO } from "@/services/leave.service";

interface LeaveFormState {
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  isHalfDay: boolean;
  reason: string;
  compOffId: string;
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function emptyForm(employeeId = "", date = ""): LeaveFormState {
  return {
    employeeId,
    leaveType: LeaveType.CASUAL,
    startDate: date,
    endDate: date,
    isHalfDay: false,
    reason: "",
    compOffId: "",
  };
}

function labelEnum(value: string) {
  return value.split("_").map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
}

function statusVariant(status: RequestStatus): "default" | "secondary" | "destructive" | "outline" {
  if (status === RequestStatus.APPROVED) return "default";
  if (status === RequestStatus.REJECTED) return "destructive";
  if (status === RequestStatus.CANCELLED) return "secondary";
  return "outline";
}

export function LeaveManagementPanel() {
  const [data, setData] = React.useState<LeaveListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [typeFilter, setTypeFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LeaveRequestDTO | null>(null);
  const [form, setForm] = React.useState<LeaveFormState>(emptyForm());
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [reviewTarget, setReviewTarget] = React.useState<LeaveRequestDTO | null>(null);
  const [reviewStatus, setReviewStatus] = React.useState<RequestStatus>(RequestStatus.APPROVED);
  const [reviewerId, setReviewerId] = React.useState("");
  const [reviewNotes, setReviewNotes] = React.useState("");
  const [reviewError, setReviewError] = React.useState<string | null>(null);
  const [reviewFieldErrors, setReviewFieldErrors] = React.useState<FieldErrors>({});
  const [reviewPending, setReviewPending] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<{
    type: "delete" | "cancel";
    leave: LeaveRequestDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const query = React.useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (search) params.set("search", search);
    if (employeeFilter !== "all") params.set("employeeId", employeeFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (typeFilter !== "all") params.set("leaveType", typeFilter);
    return `/api/leaves?${params.toString()}`;
  }, [page, search, employeeFilter, statusFilter, typeFilter]);

  const fetchLeaves = React.useCallback(() => apiRequest<LeaveListResponse>(query), [query]);
  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchLeaves());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load leave requests.");
    } finally {
      setLoading(false);
    }
  }, [fetchLeaves]);

  React.useEffect(() => {
    let active = true;
    fetchLeaves()
      .then((result) => {
        if (active) {
          setData(result);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load leave requests.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [fetchLeaves]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm(data?.employees.find((employee) => employee.isActive)?.id ?? "", today()));
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(leave: LeaveRequestDTO) {
    setEditing(leave);
    setForm({
      employeeId: leave.employeeId,
      leaveType: leave.leaveType,
      startDate: leave.startDate,
      endDate: leave.endDate,
      isHalfDay: leave.isHalfDay,
      reason: leave.reason,
      compOffId: leave.linkedCompOff?.id ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  async function submitForm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    const payload = {
      ...form,
      endDate: form.isHalfDay || form.leaveType === LeaveType.COMP_OFF ? form.startDate : form.endDate,
      compOffId: form.leaveType === LeaveType.COMP_OFF ? form.compOffId || null : null,
    };
    try {
      if (editing) {
        const result = await apiRequest<{ item: LeaveRequestDTO }>(`/api/leaves/${editing.id}`, {
          method: "PATCH", body: JSON.stringify(payload),
        });
        setSuccess(`Updated leave request for ${result.item.employeeName}.`);
      } else {
        const result = await apiRequest<{ item: LeaveRequestDTO }>("/api/leaves", {
          method: "POST", body: JSON.stringify(payload),
        });
        setSuccess(`Created leave request for ${result.item.employeeName}.`);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else setFormError("Unable to save this leave request.");
    } finally {
      setSubmitting(false);
    }
  }

  function openReview(leave: LeaveRequestDTO, status: RequestStatus) {
    setReviewTarget(leave);
    setReviewStatus(status);
    setReviewerId(data?.employees.find((employee) => employee.isActive)?.id ?? "");
    setReviewNotes("");
    setReviewError(null);
    setReviewFieldErrors({});
  }

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewTarget) return;
    setReviewPending(true);
    setReviewError(null);
    setReviewFieldErrors({});
    try {
      await apiRequest(`/api/leaves/${reviewTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "review",
          status: reviewStatus,
          reviewedById: reviewerId || null,
          reviewNotes: reviewNotes || null,
        }),
      });
      setSuccess(`${labelEnum(reviewStatus)} leave request for ${reviewTarget.employeeName}.`);
      setReviewTarget(null);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setReviewError(err.message);
        setReviewFieldErrors(err.fieldErrors ?? {});
      } else setReviewError("Unable to update the leave request.");
    } finally {
      setReviewPending(false);
    }
  }

  async function confirmAction() {
    if (!confirmTarget) return;
    setConfirmPending(true);
    setError(null);
    try {
      if (confirmTarget.type === "delete") {
        await apiRequest(`/api/leaves/${confirmTarget.leave.id}`, { method: "DELETE" });
        setSuccess(`Deleted leave request for ${confirmTarget.leave.employeeName}.`);
      } else {
        await apiRequest(`/api/leaves/${confirmTarget.leave.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "review", status: RequestStatus.CANCELLED, reviewNotes: "Cancelled from leave management." }),
        });
        setSuccess(`Cancelled leave request for ${confirmTarget.leave.employeeName}.`);
      }
      setConfirmTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update the leave request.");
      setConfirmTarget(null);
    } finally {
      setConfirmPending(false);
    }
  }

  const selectedEmployeeCompOffs = data?.availableCompOffs.filter((credit) =>
    credit.employeeId === form.employeeId &&
    credit.availableFrom <= form.startDate &&
    (!credit.expiresAt || credit.expiresAt >= (form.isHalfDay || form.leaveType === LeaveType.COMP_OFF ? form.startDate : form.endDate)),
  ) ?? [];
  const currentLinkedCredit = editing?.linkedCompOff && form.compOffId === editing.linkedCompOff.id
    ? { id: editing.linkedCompOff.id, earnedDate: editing.linkedCompOff.earnedDate, availableFrom: editing.linkedCompOff.availableFrom, expiresAt: editing.linkedCompOff.expiresAt }
    : null;
  const creditOptions = [...selectedEmployeeCompOffs, ...(currentLinkedCredit && !selectedEmployeeCompOffs.some((credit) => credit.id === currentLinkedCredit.id) ? [currentLinkedCredit] : [])];

  return (
    <div className="space-y-4">
      {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}
      {success && <StatusBanner variant="success" message={success} onDismiss={() => setSuccess(null)} />}

      <Card className="border-border bg-white shadow-xs"><CardContent className="space-y-4 py-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-end">
            <form className="flex min-w-64 flex-1 gap-2" onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }}>
              <div className="relative flex-1"><Search className="pointer-events-none absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" /><Input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Search employee or reason..." className="pl-8" /></div><Button type="submit" variant="outline">Search</Button>
            </form>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <select aria-label="Filter by employee" value={employeeFilter} onChange={(event) => { setEmployeeFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm"><option value="all">All employees</option>{data?.employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}</option>)}</select>
              <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm"><option value="all">All statuses</option>{Object.values(RequestStatus).map((status) => <option key={status} value={status}>{labelEnum(status)}</option>)}</select>
              <select aria-label="Filter by leave type" value={typeFilter} onChange={(event) => { setTypeFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm"><option value="all">All leave types</option>{Object.values(LeaveType).map((type) => <option key={type} value={type}>{labelEnum(type)}</option>)}</select>
            </div>
          </div>
          <Button onClick={openCreate} disabled={!data?.employees.some((employee) => employee.isActive)}><Plus className="mr-1.5 h-4 w-4" />New leave</Button>
        </div>
      </CardContent></Card>

      {loading && !data ? <LoadingStateCard label="Loading leave requests..." /> : (
        <Card className="border-border bg-white shadow-xs"><CardContent className="p-0">
          {!data ? <EmptyStateBlock title="Unable to load leave requests" description={error ?? "The leave request list could not be loaded."} action={<Button variant="outline" onClick={() => void load()}>Retry</Button>} /> : !data.items.length ? <EmptyStateBlock title="No leave requests found" description="Create a leave request or change the search and filters." action={<Button onClick={openCreate} disabled={!data.employees.some((employee) => employee.isActive)}><Plus className="mr-1.5 h-4 w-4" />New leave</Button>} /> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Type</TableHead><TableHead>Dates</TableHead><TableHead>Reason</TableHead><TableHead>Status</TableHead><TableHead className="w-40 text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
              {data.items.map((leave) => <TableRow key={leave.id}>
                <TableCell><div className="font-medium text-slate-900">{leave.employeeName}</div><div className="text-xs text-muted-foreground">{leave.employeeCode}</div></TableCell>
                <TableCell><div className="font-medium">{labelEnum(leave.leaveType)}</div>{leave.linkedCompOff && <div className="text-xs text-muted-foreground">Credit earned {leave.linkedCompOff.earnedDate}</div>}</TableCell>
                <TableCell className="whitespace-nowrap"><div>{leave.startDate}{leave.endDate !== leave.startDate && ` – ${leave.endDate}`}</div><div className="text-xs text-muted-foreground">{leave.isHalfDay ? "Half day" : `${leave.totalDays} ${leave.totalDays === 1 ? "day" : "days"}`}</div></TableCell>
                <TableCell className="max-w-52 truncate" title={leave.reason}>{leave.reason}</TableCell>
                <TableCell><Badge variant={statusVariant(leave.status)}>{labelEnum(leave.status)}</Badge></TableCell>
                <TableCell><div className="flex justify-end gap-1">
                  {leave.status === RequestStatus.PENDING && <>
                    <Button variant="ghost" size="icon" aria-label="Approve leave" title="Approve" onClick={() => openReview(leave, RequestStatus.APPROVED)}><Check className="h-4 w-4 text-emerald-700" /></Button>
                    <Button variant="ghost" size="icon" aria-label="Reject leave" title="Reject" onClick={() => openReview(leave, RequestStatus.REJECTED)}><X className="h-4 w-4 text-red-600" /></Button>
                    <Button variant="ghost" size="icon" aria-label="Edit leave" title="Edit" onClick={() => openEdit(leave)}><Pencil className="h-4 w-4" /></Button>
                  </>}
                  {leave.status === RequestStatus.APPROVED && <Button variant="ghost" size="icon" aria-label="Cancel approved leave" title="Cancel" onClick={() => setConfirmTarget({ type: "cancel", leave })}><X className="h-4 w-4 text-amber-700" /></Button>}
                  {leave.status !== RequestStatus.APPROVED && <Button variant="ghost" size="icon" aria-label="Delete leave request" title="Delete" onClick={() => setConfirmTarget({ type: "delete", leave })}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                </div></TableCell>
              </TableRow>)}
            </TableBody></Table></div>
          )}
        </CardContent>{data && <PaginationControls page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} disabled={loading} />}</Card>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !submitting && setFormOpen(open)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl"><form onSubmit={submitForm}>
          <DialogHeader><DialogTitle>{editing ? "Edit leave request" : "New leave request"}</DialogTitle><DialogDescription>Leave requests are checked against existing pending and approved requests for the employee.</DialogDescription></DialogHeader>
          <div className="mt-5 space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="leave-employee">Employee</Label><select id="leave-employee" value={form.employeeId} onChange={(event) => setForm((current) => ({ ...current, employeeId: event.target.value, compOffId: "" }))} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select employee</option>{data?.employees.filter((employee) => employee.isActive || employee.id === editing?.employeeId).map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}{employee.isActive ? "" : " (inactive)"}</option>)}</select><FieldErrorText message={fieldErrors.employeeId} /></div>
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="leave-type">Leave type</Label><select id="leave-type" value={form.leaveType} onChange={(event) => setForm((current) => ({ ...current, leaveType: event.target.value as LeaveType, compOffId: event.target.value === LeaveType.COMP_OFF ? current.compOffId : "", isHalfDay: event.target.value === LeaveType.COMP_OFF ? false : current.isHalfDay, endDate: event.target.value === LeaveType.COMP_OFF ? current.startDate : current.endDate }))} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm">{Object.values(LeaveType).map((type) => <option key={type} value={type}>{labelEnum(type)}</option>)}</select><FieldErrorText message={fieldErrors.leaveType} /></div>
              <div className="space-y-1.5"><Label htmlFor="leave-start">Start date</Label><Input id="leave-start" type="date" value={form.startDate} onChange={(event) => setForm((current) => ({ ...current, startDate: event.target.value, endDate: current.isHalfDay || current.leaveType === LeaveType.COMP_OFF ? event.target.value : current.endDate }))} required aria-invalid={Boolean(fieldErrors.startDate)} /><FieldErrorText message={fieldErrors.startDate} /></div>
              <div className="space-y-1.5"><Label htmlFor="leave-end">End date</Label><Input id="leave-end" type="date" min={form.startDate} disabled={form.isHalfDay || form.leaveType === LeaveType.COMP_OFF} value={form.isHalfDay || form.leaveType === LeaveType.COMP_OFF ? form.startDate : form.endDate} onChange={(event) => setForm((current) => ({ ...current, endDate: event.target.value }))} required aria-invalid={Boolean(fieldErrors.endDate)} /><FieldErrorText message={fieldErrors.endDate} /></div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.isHalfDay} disabled={form.leaveType === LeaveType.COMP_OFF} onChange={(event) => setForm((current) => ({ ...current, isHalfDay: event.target.checked, endDate: event.target.checked ? current.startDate : current.endDate }))} />Half-day leave (0.5 day)</label>
              {form.leaveType === LeaveType.COMP_OFF && <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="leave-credit">Available comp-off credit</Label><select id="leave-credit" value={form.compOffId} onChange={(event) => setForm((current) => ({ ...current, compOffId: event.target.value }))} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select credit</option>{creditOptions.map((credit) => <option key={credit.id} value={credit.id}>Earned {credit.earnedDate}{"expiresAt" in credit && credit.expiresAt ? ` · expires ${credit.expiresAt}` : ""}</option>)}</select>{!creditOptions.length && <p className="text-xs text-muted-foreground">No available comp-off credit for this employee.</p>}<FieldErrorText message={fieldErrors.compOffId} /></div>}
              <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="leave-reason">Reason</Label><Textarea id="leave-reason" rows={3} value={form.reason} onChange={(event) => setForm((current) => ({ ...current, reason: event.target.value }))} required maxLength={1000} aria-invalid={Boolean(fieldErrors.reason)} /><FieldErrorText message={fieldErrors.reason} /></div>
            </div>
          </div>
          <DialogFooter className="mt-5"><Button type="button" variant="outline" disabled={submitting} onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" disabled={submitting || !data?.employees.length}>{submitting ? "Saving..." : editing ? "Save changes" : "Submit request"}</Button></DialogFooter>
        </form></DialogContent>
      </Dialog>

      <Dialog open={Boolean(reviewTarget)} onOpenChange={(open) => !reviewPending && !open && setReviewTarget(null)}>
        <DialogContent className="sm:max-w-lg"><form onSubmit={submitReview}>
          <DialogHeader><DialogTitle>{labelEnum(reviewStatus)} leave request</DialogTitle><DialogDescription>{reviewTarget?.employeeName} · {reviewTarget?.startDate}{reviewTarget?.endDate !== reviewTarget?.startDate && ` – ${reviewTarget?.endDate}`}</DialogDescription></DialogHeader>
          <div className="mt-5 space-y-4">
            {reviewError && <StatusBanner variant="error" message={reviewError} />}
            <div className="space-y-1.5"><Label htmlFor="leave-reviewer">Reviewed by</Label><select id="leave-reviewer" value={reviewerId} onChange={(event) => setReviewerId(event.target.value)} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select active reviewer</option>{data?.employees.filter((employee) => employee.isActive).map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}</option>)}</select><FieldErrorText message={reviewFieldErrors.reviewedById} /></div>
            <div className="space-y-1.5"><Label htmlFor="leave-review-notes">Review notes</Label><Textarea id="leave-review-notes" rows={3} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} maxLength={1000} /><FieldErrorText message={reviewFieldErrors.reviewNotes} /></div>
          </div>
          <DialogFooter className="mt-5"><Button type="button" variant="outline" disabled={reviewPending} onClick={() => setReviewTarget(null)}>Cancel</Button><Button type="submit" disabled={reviewPending || !reviewerId}>{reviewPending ? "Saving..." : labelEnum(reviewStatus)}</Button></DialogFooter>
        </form></DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
        title={confirmTarget?.type === "delete" ? "Delete leave request?" : "Cancel approved leave?"}
        description={confirmTarget?.type === "delete" ? `Delete the ${labelEnum(confirmTarget.leave.leaveType)} request for ${confirmTarget.leave.employeeName}?` : `Cancel the approved leave for ${confirmTarget?.leave.employeeName}? Any linked comp-off credit will be returned if it has not expired.`}
        confirmLabel={confirmTarget?.type === "delete" ? "Delete request" : "Cancel leave"}
        destructive
        pending={confirmPending}
        onConfirm={confirmAction}
      />
    </div>
  );
}
