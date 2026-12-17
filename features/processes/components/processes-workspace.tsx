"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarDays, Eye, GitBranch, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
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
import type { PaginatedResult } from "@/lib/pagination";
import type { ProcessDTO } from "@/services/process.service";

interface ProcessFormState {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

const EMPTY_FORM: ProcessFormState = {
  code: "",
  name: "",
  description: "",
  isActive: true,
};

export function ProcessesWorkspace() {
  const [data, setData] = React.useState<PaginatedResult<ProcessDTO> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingProcess, setEditingProcess] = React.useState<ProcessDTO | null>(null);
  const [form, setForm] = React.useState<ProcessFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [detailProcess, setDetailProcess] = React.useState<ProcessDTO | null>(null);

  const [confirmState, setConfirmState] = React.useState<{
    type: "toggle" | "delete";
    process: ProcessDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const fetchProcesses = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (statusFilter !== "all") qs.set("status", statusFilter);

    return apiRequest<PaginatedResult<ProcessDTO>>(
      `/api/processes?${qs.toString()}`,
    );
  }, [page, searchQuery, statusFilter]);

  const loadProcesses = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchProcesses();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load processes.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchProcesses]);

  React.useEffect(() => {
    let cancelled = false;
    fetchProcesses()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load processes.",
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
  }, [fetchProcesses]);

  function openCreateDialog() {
    setEditingProcess(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(proc: ProcessDTO) {
    setEditingProcess(proc);
    setForm({
      code: proc.code ?? "",
      name: proc.name,
      description: proc.description ?? "",
      isActive: proc.isActive,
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
      code: form.code || null,
      name: form.name,
      description: form.description || null,
      isActive: form.isActive,
    };

    try {
      if (editingProcess) {
        const res = await apiRequest<{ item: ProcessDTO }>(
          `/api/processes/${editingProcess.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(`Updated process ${res.item.name}.`);
      } else {
        const res = await apiRequest<{ item: ProcessDTO }>("/api/processes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created process ${res.item.name}.`);
      }
      setFormOpen(false);
      await loadProcesses();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save process.");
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
      const { type, process } = confirmState;
      if (type === "toggle") {
        const nextActive = !process.isActive;
        await apiRequest<{ item: ProcessDTO }>(`/api/processes/${process.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "toggleStatus", isActive: nextActive }),
        });
        setSuccessMessage(
          `${process.name} has been ${nextActive ? "activated" : "deactivated"}.`,
        );
      } else {
        await apiRequest<{ deleted: boolean }>(`/api/processes/${process.id}`, {
          method: "DELETE",
        });
        setSuccessMessage(`Deleted process ${process.name}.`);
      }
      setConfirmState(null);
      await loadProcesses();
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

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Processes
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage operational workflow lines, associated brands, and headcount targets.
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-fit bg-cyan-600 text-white hover:bg-cyan-700">
          <Plus className="mr-1.5 h-4 w-4" />
          Add Process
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
                  placeholder="Search process name, code, or description..."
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
            <LoadingStateCard label="Loading processes..." />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No processes found"
              description="Adjust filters or create a new business process."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Process
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Process</TableHead>
                    <TableHead>Brands</TableHead>
                    <TableHead className="hidden sm:table-cell">
                      Staffing Demand
                    </TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((proc) => (
                    <TableRow key={proc.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            {proc.code && (
                              <span className="font-mono text-xs font-semibold text-cyan-700">
                                {proc.code}
                              </span>
                            )}
                            <span className="font-medium text-slate-900">
                              {proc.name}
                            </span>
                          </div>
                          {proc.description && (
                            <span className="max-w-md truncate text-xs text-muted-foreground">
                              {proc.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-xs font-medium text-slate-800">
                          {proc.brandCount} brand(s)
                        </span>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <span className="text-xs text-slate-700">
                          {proc.totalActiveAssigned} active / {proc.totalMinHeadcount} min required
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={proc.isActive ? "outline" : "secondary"}
                          className={
                            proc.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }
                        >
                          {proc.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            asChild
                            title={`View ${proc.name} roster`}
                          >
                            <Link href={`/rosters?view=process&processId=${proc.id}`} aria-label={`View roster for ${proc.name}`}>
                              <CalendarDays className="h-4 w-4 text-cyan-700" />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View ${proc.name}`}
                            onClick={() => setDetailProcess(proc)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${proc.name}`}
                            onClick={() => openEditDialog(proc)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={
                              proc.isActive
                                ? `Deactivate ${proc.name}`
                                : `Activate ${proc.name}`
                            }
                            onClick={() =>
                              setConfirmState({ type: "toggle", process: proc })
                            }
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={!proc.canDelete}
                            title={
                              proc.canDelete
                                ? `Delete ${proc.name}`
                                : "Cannot delete process linked to brands or roster history"
                            }
                            aria-label={`Delete ${proc.name}`}
                            onClick={() =>
                              setConfirmState({ type: "delete", process: proc })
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

      {/* Add / Edit Process */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProcess ? `Edit ${editingProcess.name}` : "Add Process"}
            </DialogTitle>
            <DialogDescription>
              Process names must be unique across the catalog.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}
            <div>
              <Label htmlFor="proc-name">Process Name *</Label>
              <Input
                id="proc-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Incident Escalations"
                required
              />
              <FieldErrorText message={fieldErrors.name} />
            </div>
            <div>
              <Label htmlFor="proc-code">Process Code</Label>
              <Input
                id="proc-code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="PROC-IE"
              />
              <FieldErrorText message={fieldErrors.code} />
            </div>
            <div>
              <Label htmlFor="proc-desc">Description</Label>
              <Textarea
                id="proc-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <FieldErrorText message={fieldErrors.description} />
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
                  : editingProcess
                    ? "Save Changes"
                    : "Create Process"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Process Detail Dialog */}
      <Dialog
        open={Boolean(detailProcess)}
        onOpenChange={(open) => !open && setDetailProcess(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detailProcess && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-cyan-600" />
                  <DialogTitle>{detailProcess.name}</DialogTitle>
                </div>
                <DialogDescription>
                  {detailProcess.description || "No description provided."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Associated Brands &amp; Staffing Requirements ({detailProcess.brandLinks.length})
                </h4>
                {detailProcess.brandLinks.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    Not linked to any brand yet. Configure brand links from the Brands page.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailProcess.brandLinks.map((link) => (
                      <div
                        key={link.brandProcessId}
                        className="flex flex-col justify-between gap-2 rounded-lg border border-border bg-slate-50/70 p-3 text-xs sm:flex-row sm:items-center"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {link.brandName}
                            {link.brandCode ? ` (${link.brandCode})` : ""}
                          </p>
                          <p className="text-muted-foreground">
                            Timezone: {link.timezone} · Min headcount: {link.minHeadcount}
                            {link.maxHeadcount ? ` · Max: ${link.maxHeadcount}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline">{link.staffingMode}</Badge>
                          <Badge
                            variant={
                              link.activeAssignedCount >= link.minHeadcount
                                ? "outline"
                                : "secondary"
                            }
                            className={
                              link.activeAssignedCount >= link.minHeadcount
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }
                          >
                            {link.activeAssignedCount} / {link.minHeadcount} staffed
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

      <ConfirmActionDialog
        open={Boolean(confirmState)}
        onOpenChange={(open) => !open && setConfirmState(null)}
        title={
          confirmState?.type === "delete"
            ? `Delete ${confirmState.process.name}?`
            : confirmState?.process.isActive
              ? `Deactivate ${confirmState?.process.name}?`
              : `Activate ${confirmState?.process.name}?`
        }
        description={
          confirmState?.type === "delete"
            ? "This permanently deletes the process. Processes referenced by brands or historical rosters cannot be deleted."
            : confirmState?.process.isActive
              ? "Deactivating prevents new active assignments on this process while retaining history."
              : "Activating enables this process for brand configurations and assignments."
        }
        confirmLabel={
          confirmState?.type === "delete"
            ? "Delete"
            : confirmState?.process.isActive
              ? "Deactivate"
              : "Activate"
        }
        destructive={
          confirmState?.type === "delete" || Boolean(confirmState?.process.isActive)
        }
        pending={confirmPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
