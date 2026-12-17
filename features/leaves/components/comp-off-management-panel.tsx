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
import { CompOffStatus } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { CompOffDTO, CompOffListResponse } from "@/services/comp-off.service";

interface CompOffFormState {
  employeeId: string;
  earnedDate: string;
  availableFrom: string;
  expiresAt: string;
  earnedReason: string;
}

function today() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function emptyForm(employeeId = "", date = ""): CompOffFormState {
  return { employeeId, earnedDate: date, availableFrom: date, expiresAt: "", earnedReason: "" };
}

function statusLabel(status: CompOffStatus) {
  return status.split("_").map((word) => word.charAt(0) + word.slice(1).toLowerCase()).join(" ");
}

function statusVariant(status: CompOffStatus): "default" | "secondary" | "destructive" | "outline" {
  if (status === CompOffStatus.AVAILABLE) return "default";
  if (status === CompOffStatus.REJECTED || status === CompOffStatus.EXPIRED) return "destructive";
  if (status === CompOffStatus.USED) return "secondary";
  return "outline";
}

function requiresApprover(status: CompOffStatus) {
  return status === CompOffStatus.AVAILABLE || status === CompOffStatus.REJECTED;
}

export function CompOffManagementPanel() {
  const [data, setData] = React.useState<CompOffListResponse | null>(null);
  const [todayDate, setTodayDate] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [searchInput, setSearchInput] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [employeeFilter, setEmployeeFilter] = React.useState("all");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CompOffDTO | null>(null);
  const [form, setForm] = React.useState<CompOffFormState>(emptyForm());
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [transitionTarget, setTransitionTarget] = React.useState<CompOffDTO | null>(null);
  const [transitionStatus, setTransitionStatus] = React.useState<CompOffStatus>(CompOffStatus.AVAILABLE);
  const [approverId, setApproverId] = React.useState("");
  const [approvalNotes, setApprovalNotes] = React.useState("");
  const [usedDate, setUsedDate] = React.useState("");
  const [usedLeaveRequestId, setUsedLeaveRequestId] = React.useState("");
  const [transitionError, setTransitionError] = React.useState<string | null>(null);
  const [transitionErrors, setTransitionErrors] = React.useState<FieldErrors>({});
  const [transitionPending, setTransitionPending] = React.useState(false);
  const [confirmTarget, setConfirmTarget] = React.useState<CompOffDTO | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const query = React.useMemo(() => {
    const params = new URLSearchParams({ page: String(page), pageSize: "10" });
    if (search) params.set("search", search);
    if (employeeFilter !== "all") params.set("employeeId", employeeFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    return `/api/comp-offs?${params.toString()}`;
  }, [page, search, employeeFilter, statusFilter]);

  const fetchCompOffs = React.useCallback(() => apiRequest<CompOffListResponse>(query), [query]);
  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try { setData(await fetchCompOffs()); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load comp-off credits."); }
    finally { setLoading(false); }
  }, [fetchCompOffs]);

  React.useEffect(() => {
    React.startTransition(() => setTodayDate(today()));
  }, []);

  React.useEffect(() => {
    let active = true;
    fetchCompOffs().then((result) => {
      if (active) { setData(result); setError(null); }
    }).catch((err: unknown) => {
      if (active) setError(err instanceof Error ? err.message : "Could not load comp-off credits.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchCompOffs]);

  function openCreate() {
    setEditing(null);
    setForm(emptyForm(data?.employees.find((employee) => employee.isActive)?.id ?? "", today()));
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEdit(credit: CompOffDTO) {
    setEditing(credit);
    setForm({
      employeeId: credit.employeeId,
      earnedDate: credit.earnedDate,
      availableFrom: credit.availableFrom,
      expiresAt: credit.expiresAt ?? "",
      earnedReason: credit.earnedReason ?? "",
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
    const payload = { ...form, expiresAt: form.expiresAt || null, earnedReason: form.earnedReason || null };
    try {
      if (editing) {
        const result = await apiRequest<{ item: CompOffDTO }>(`/api/comp-offs/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
        setSuccess(`Updated comp-off credit for ${result.item.employeeName}.`);
      } else {
        const result = await apiRequest<{ item: CompOffDTO }>("/api/comp-offs", { method: "POST", body: JSON.stringify(payload) });
        setSuccess(`Created comp-off credit for ${result.item.employeeName}. It is awaiting approval.`);
      }
      setFormOpen(false);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError) { setFormError(err.message); setFieldErrors(err.fieldErrors ?? {}); }
      else setFormError("Unable to save this comp-off credit.");
    } finally { setSubmitting(false); }
  }

  function openTransition(credit: CompOffDTO, status: CompOffStatus) {
    setTransitionTarget(credit);
    setTransitionStatus(status);
    setApproverId(data?.employees.find((employee) => employee.isActive)?.id ?? "");
    setApprovalNotes("");
    setUsedDate(today());
    setUsedLeaveRequestId("");
    setTransitionError(null);
    setTransitionErrors({});
  }

  async function submitTransition(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transitionTarget) return;
    setTransitionPending(true);
    setTransitionError(null);
    setTransitionErrors({});
    try {
      await apiRequest(`/api/comp-offs/${transitionTarget.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "transition",
          status: transitionStatus,
          approvedById: requiresApprover(transitionStatus) ? approverId || null : null,
          approvalNotes: approvalNotes || null,
          usedDate: transitionStatus === CompOffStatus.USED ? usedDate || null : null,
          usedLeaveRequestId: transitionStatus === CompOffStatus.USED ? usedLeaveRequestId || null : null,
        }),
      });
      setSuccess(`${statusLabel(transitionStatus)} comp-off for ${transitionTarget.employeeName}.`);
      setTransitionTarget(null);
      await load();
    } catch (err) {
      if (err instanceof ClientApiError) { setTransitionError(err.message); setTransitionErrors(err.fieldErrors ?? {}); }
      else setTransitionError("Unable to update this comp-off credit.");
    } finally { setTransitionPending(false); }
  }

  async function confirmDelete() {
    if (!confirmTarget) return;
    setConfirmPending(true);
    setError(null);
    try {
      await apiRequest(`/api/comp-offs/${confirmTarget.id}`, { method: "DELETE" });
      setSuccess(`Deleted comp-off credit for ${confirmTarget.employeeName}.`);
      setConfirmTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete this comp-off credit.");
      setConfirmTarget(null);
    } finally { setConfirmPending(false); }
  }

  const selectedCreditLeaves = data?.eligibleLeaves.filter((leave) => leave.employeeId === transitionTarget?.employeeId) ?? [];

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
              <select aria-label="Filter by status" value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-8 rounded-lg border border-input bg-white px-2 text-sm"><option value="all">All statuses</option>{Object.values(CompOffStatus).map((status) => <option key={status} value={status}>{statusLabel(status)}</option>)}</select>
            </div>
          </div>
          <Button onClick={openCreate} disabled={!data?.employees.some((employee) => employee.isActive)}><Plus className="mr-1.5 h-4 w-4" />New credit</Button>
        </div>
      </CardContent></Card>

      {loading && !data ? <LoadingStateCard label="Loading comp-off credits..." /> : (
        <Card className="border-border bg-white shadow-xs"><CardContent className="p-0">
          {!data ? <EmptyStateBlock title="Unable to load comp-off credits" description={error ?? "The comp-off list could not be loaded."} action={<Button variant="outline" onClick={() => void load()}>Retry</Button>} /> : !data.items.length ? <EmptyStateBlock title="No comp-off credits found" description="Create a comp-off credit or adjust the search and filters." action={<Button onClick={openCreate} disabled={!data.employees.some((employee) => employee.isActive)}><Plus className="mr-1.5 h-4 w-4" />New credit</Button>} /> : (
            <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Employee</TableHead><TableHead>Earned</TableHead><TableHead>Availability</TableHead><TableHead>Status</TableHead><TableHead>Usage / approval</TableHead><TableHead className="w-40 text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
              {data.items.map((credit) => <TableRow key={credit.id}>
                <TableCell><div className="font-medium text-slate-900">{credit.employeeName}</div><div className="text-xs text-muted-foreground">{credit.employeeCode}</div></TableCell>
                <TableCell className="whitespace-nowrap"><div>{credit.earnedDate}</div><div className="max-w-44 truncate text-xs text-muted-foreground" title={credit.earnedReason ?? undefined}>{credit.earnedReason || "No reason provided"}</div></TableCell>
                <TableCell className="whitespace-nowrap text-xs text-muted-foreground"><div>From {credit.availableFrom}</div><div>{credit.expiresAt ? `Expires ${credit.expiresAt}` : "No expiry"}</div></TableCell>
                <TableCell><Badge variant={statusVariant(credit.status)}>{statusLabel(credit.status)}</Badge></TableCell>
                <TableCell className="text-xs text-muted-foreground">{credit.usedLeaveRequest ? <div>Leave {credit.usedLeaveRequest.startDate}{credit.usedLeaveRequest.endDate !== credit.usedLeaveRequest.startDate ? ` – ${credit.usedLeaveRequest.endDate}` : ""} · {credit.usedLeaveRequest.status.toLowerCase()}</div> : credit.approvedByName ? <div>Reviewed by {credit.approvedByName}</div> : credit.status === CompOffStatus.PENDING_APPROVAL ? "Awaiting review" : "—"}{credit.approvalNotes && <div className="max-w-48 truncate" title={credit.approvalNotes}>{credit.approvalNotes}</div>}</TableCell>
                <TableCell><div className="flex justify-end gap-1">
                  {credit.status === CompOffStatus.PENDING_APPROVAL && <>
                    <Button variant="ghost" size="icon" aria-label="Approve comp-off" title="Approve" onClick={() => openTransition(credit, CompOffStatus.AVAILABLE)}><Check className="h-4 w-4 text-emerald-700" /></Button>
                    <Button variant="ghost" size="icon" aria-label="Reject comp-off" title="Reject" onClick={() => openTransition(credit, CompOffStatus.REJECTED)}><X className="h-4 w-4 text-red-600" /></Button>
                    <Button variant="ghost" size="icon" aria-label="Edit comp-off" title="Edit" onClick={() => openEdit(credit)}><Pencil className="h-4 w-4" /></Button>
                  </>}
                  {credit.status === CompOffStatus.AVAILABLE && <Button variant="outline" size="sm" onClick={() => openTransition(credit, CompOffStatus.USED)}>Mark used</Button>}
                  {credit.status === CompOffStatus.AVAILABLE && credit.expiresAt && todayDate && credit.expiresAt <= todayDate && <Button variant="ghost" size="sm" onClick={() => openTransition(credit, CompOffStatus.EXPIRED)}>Expire</Button>}
                  {credit.canDelete && <Button variant="ghost" size="icon" aria-label="Delete comp-off credit" title="Delete" onClick={() => setConfirmTarget(credit)}><Trash2 className="h-4 w-4 text-red-600" /></Button>}
                </div></TableCell>
              </TableRow>)}
            </TableBody></Table></div>
          )}
        </CardContent>{data && <PaginationControls page={data.page} totalPages={data.totalPages} total={data.total} pageSize={data.pageSize} onPageChange={setPage} disabled={loading} />}</Card>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => !submitting && setFormOpen(open)}><DialogContent className="sm:max-w-xl"><form onSubmit={submitForm}>
        <DialogHeader><DialogTitle>{editing ? "Edit comp-off credit" : "Create comp-off credit"}</DialogTitle><DialogDescription>New credits start in Pending Approval. A credit cannot be used until an active reviewer approves it.</DialogDescription></DialogHeader>
        <div className="mt-5 space-y-4">{formError && <StatusBanner variant="error" message={formError} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="compoff-employee">Employee</Label><select id="compoff-employee" value={form.employeeId} onChange={(event) => setForm((current) => ({ ...current, employeeId: event.target.value }))} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select employee</option>{data?.employees.filter((employee) => employee.isActive || employee.id === editing?.employeeId).map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}{employee.isActive ? "" : " (inactive)"}</option>)}</select><FieldErrorText message={fieldErrors.employeeId} /></div>
            <div className="space-y-1.5"><Label htmlFor="compoff-earned">Earned date</Label><Input id="compoff-earned" type="date" value={form.earnedDate} onChange={(event) => setForm((current) => ({ ...current, earnedDate: event.target.value }))} required aria-invalid={Boolean(fieldErrors.earnedDate)} /><FieldErrorText message={fieldErrors.earnedDate} /></div>
            <div className="space-y-1.5"><Label htmlFor="compoff-available">Available from</Label><Input id="compoff-available" type="date" min={form.earnedDate} value={form.availableFrom} onChange={(event) => setForm((current) => ({ ...current, availableFrom: event.target.value }))} required aria-invalid={Boolean(fieldErrors.availableFrom)} /><FieldErrorText message={fieldErrors.availableFrom} /></div>
            <div className="space-y-1.5"><Label htmlFor="compoff-expires">Expires on</Label><Input id="compoff-expires" type="date" min={form.availableFrom} value={form.expiresAt} onChange={(event) => setForm((current) => ({ ...current, expiresAt: event.target.value }))} aria-invalid={Boolean(fieldErrors.expiresAt)} /><FieldErrorText message={fieldErrors.expiresAt} /></div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="compoff-reason">Reason</Label><Textarea id="compoff-reason" rows={3} maxLength={1000} value={form.earnedReason} onChange={(event) => setForm((current) => ({ ...current, earnedReason: event.target.value }))} aria-invalid={Boolean(fieldErrors.earnedReason)} /><FieldErrorText message={fieldErrors.earnedReason} /></div>
          </div>
        </div>
        <DialogFooter className="mt-5"><Button type="button" variant="outline" disabled={submitting} onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" disabled={submitting || !data?.employees.some((employee) => employee.isActive)}>{submitting ? "Saving..." : editing ? "Save changes" : "Create credit"}</Button></DialogFooter>
      </form></DialogContent></Dialog>

      <Dialog open={Boolean(transitionTarget)} onOpenChange={(open) => !transitionPending && !open && setTransitionTarget(null)}><DialogContent className="sm:max-w-lg"><form onSubmit={submitTransition}>
        <DialogHeader><DialogTitle>{statusLabel(transitionStatus)} comp-off</DialogTitle><DialogDescription>{transitionTarget?.employeeName} · earned {transitionTarget?.earnedDate}</DialogDescription></DialogHeader>
        <div className="mt-5 space-y-4">{transitionError && <StatusBanner variant="error" message={transitionError} />}
          {requiresApprover(transitionStatus) && <>
            <div className="space-y-1.5"><Label htmlFor="compoff-approver">Reviewed by</Label><select id="compoff-approver" value={approverId} onChange={(event) => setApproverId(event.target.value)} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm" required><option value="">Select active approver</option>{data?.employees.filter((employee) => employee.isActive).map((employee) => <option key={employee.id} value={employee.id}>{employee.employeeCode} — {employee.name}</option>)}</select><FieldErrorText message={transitionErrors.approvedById} /></div>
            <div className="space-y-1.5"><Label htmlFor="compoff-approval-notes">Approval notes</Label><Textarea id="compoff-approval-notes" rows={3} maxLength={1000} value={approvalNotes} onChange={(event) => setApprovalNotes(event.target.value)} /><FieldErrorText message={transitionErrors.approvalNotes} /></div>
          </>}
          {transitionStatus === CompOffStatus.USED && <>
            <div className="space-y-1.5"><Label htmlFor="compoff-use-date">Used date</Label><Input id="compoff-use-date" type="date" min={transitionTarget?.availableFrom} max={transitionTarget?.expiresAt ?? undefined} value={usedDate} onChange={(event) => setUsedDate(event.target.value)} aria-invalid={Boolean(transitionErrors.usedDate)} /><FieldErrorText message={transitionErrors.usedDate} /></div>
            <div className="space-y-1.5"><Label htmlFor="compoff-leave-link">Linked leave request (optional)</Label><select id="compoff-leave-link" value={usedLeaveRequestId} onChange={(event) => { const id = event.target.value; setUsedLeaveRequestId(id); const leave = selectedCreditLeaves.find((item) => item.id === id); if (leave) setUsedDate(leave.startDate); }} className="h-9 w-full rounded-lg border border-input bg-white px-2 text-sm"><option value="">Record use without a leave link</option>{selectedCreditLeaves.map((leave) => <option key={leave.id} value={leave.id}>{leave.startDate}{leave.endDate !== leave.startDate ? ` – ${leave.endDate}` : ""} · {leave.status.toLowerCase()}</option>)}</select><FieldErrorText message={transitionErrors.usedLeaveRequestId} /></div>
          </>}
          {transitionStatus === CompOffStatus.EXPIRED && <p className="text-sm text-muted-foreground">This credit expired on {transitionTarget?.expiresAt}. It will no longer be available for leave.</p>}
        </div>
        <DialogFooter className="mt-5"><Button type="button" variant="outline" disabled={transitionPending} onClick={() => setTransitionTarget(null)}>Cancel</Button><Button type="submit" disabled={transitionPending || (requiresApprover(transitionStatus) && !approverId)}>{transitionPending ? "Saving..." : statusLabel(transitionStatus)}</Button></DialogFooter>
      </form></DialogContent></Dialog>

      <ConfirmActionDialog open={Boolean(confirmTarget)} onOpenChange={(open) => !open && setConfirmTarget(null)} title="Delete comp-off credit?" description={`Delete the comp-off credit earned on ${confirmTarget?.earnedDate} for ${confirmTarget?.employeeName}?`} confirmLabel="Delete credit" destructive pending={confirmPending} onConfirm={confirmDelete} />
    </div>
  );
}
