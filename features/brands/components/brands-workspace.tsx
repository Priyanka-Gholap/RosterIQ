"use client";

import * as React from "react";
import Link from "next/link";
import {
  Building2,
  CalendarDays,
  Eye,
  Link2,
  Pencil,
  Plus,
  Power,
  Search,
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
import { StaffingMode } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { BrandDTO, BrandListResponse } from "@/services/brand.service";

interface BrandFormState {
  code: string;
  name: string;
  description: string;
  isActive: boolean;
}

interface LinkProcessFormState {
  processId: string;
  staffingMode: StaffingMode;
  timezone: string;
  minHeadcount: string;
  maxHeadcount: string;
  notes: string;
}

const EMPTY_BRAND_FORM: BrandFormState = {
  code: "",
  name: "",
  description: "",
  isActive: true,
};

export function BrandsWorkspace() {
  const [data, setData] = React.useState<BrandListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("all");
  const [modeFilter, setModeFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editingBrand, setEditingBrand] = React.useState<BrandDTO | null>(null);
  const [form, setForm] = React.useState<BrandFormState>(EMPTY_BRAND_FORM);
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [detailBrand, setDetailBrand] = React.useState<BrandDTO | null>(null);

  const [linkModalBrand, setLinkModalBrand] = React.useState<BrandDTO | null>(null);
  const [linkForm, setLinkForm] = React.useState<LinkProcessFormState>({
    processId: "",
    staffingMode: StaffingMode.DEDICATED,
    timezone: "UTC",
    minHeadcount: "1",
    maxHeadcount: "2",
    notes: "",
  });
  const [linkErrors, setLinkErrors] = React.useState<FieldErrors>({});
  const [linkErrorMsg, setLinkErrorMsg] = React.useState<string | null>(null);
  const [linking, setLinking] = React.useState(false);

  const [confirmState, setConfirmState] = React.useState<{
    type: "toggle" | "delete";
    brand: BrandDTO;
  } | null>(null);
  const [confirmPending, setConfirmPending] = React.useState(false);

  const fetchBrands = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (statusFilter !== "all") qs.set("status", statusFilter);
    if (modeFilter !== "all") qs.set("staffingMode", modeFilter);

    return apiRequest<BrandListResponse>(`/api/brands?${qs.toString()}`);
  }, [page, searchQuery, statusFilter, modeFilter]);

  const loadBrands = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchBrands();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load brands.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchBrands]);

  React.useEffect(() => {
    let cancelled = false;
    fetchBrands()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load brands.",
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
  }, [fetchBrands]);

  function openCreateDialog() {
    setEditingBrand(null);
    setForm(EMPTY_BRAND_FORM);
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(brand: BrandDTO) {
    setEditingBrand(brand);
    setForm({
      code: brand.code ?? "",
      name: brand.name,
      description: brand.description ?? "",
      isActive: brand.isActive,
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openLinkProcessDialog(brand: BrandDTO) {
    const firstProcess = data?.processes[0]?.id ?? "";
    setLinkModalBrand(brand);
    setLinkForm({
      processId: firstProcess,
      staffingMode:
        brand.overallStaffingMode === "SHARED"
          ? StaffingMode.SHARED
          : StaffingMode.DEDICATED,
      timezone: "UTC",
      minHeadcount: "1",
      maxHeadcount: "2",
      notes: "",
    });
    setLinkErrors({});
    setLinkErrorMsg(null);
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
      if (editingBrand) {
        const res = await apiRequest<{ item: BrandDTO }>(
          `/api/brands/${editingBrand.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(`Updated brand ${res.item.name}.`);
      } else {
        const res = await apiRequest<{ item: BrandDTO }>("/api/brands", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created brand ${res.item.name}.`);
      }
      setFormOpen(false);
      await loadBrands();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save brand.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLinkProcessSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!linkModalBrand) return;
    setLinking(true);
    setLinkErrors({});
    setLinkErrorMsg(null);

    try {
      const res = await apiRequest<{ item: BrandDTO }>(
        `/api/brands/${linkModalBrand.id}/processes`,
        {
          method: "POST",
          body: JSON.stringify({
            processId: linkForm.processId,
            staffingMode: linkForm.staffingMode,
            timezone: linkForm.timezone || "UTC",
            minHeadcount: Number(linkForm.minHeadcount),
            maxHeadcount: linkForm.maxHeadcount ? Number(linkForm.maxHeadcount) : null,
            notes: linkForm.notes || null,
            isActive: true,
          }),
        },
      );
      setSuccessMessage(`Saved process configuration for ${res.item.name}.`);
      setLinkModalBrand(null);
      if (detailBrand?.id === res.item.id) {
        setDetailBrand(res.item);
      }
      await loadBrands();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setLinkErrorMsg(err.message);
        setLinkErrors(err.fieldErrors ?? {});
      } else {
        setLinkErrorMsg("Unable to configure process for this brand.");
      }
    } finally {
      setLinking(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmState) return;
    setConfirmPending(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const { type, brand } = confirmState;
      if (type === "toggle") {
        const nextActive = !brand.isActive;
        await apiRequest<{ item: BrandDTO }>(`/api/brands/${brand.id}`, {
          method: "PATCH",
          body: JSON.stringify({ action: "toggleStatus", isActive: nextActive }),
        });
        setSuccessMessage(
          `${brand.name} has been ${nextActive ? "activated" : "deactivated"}.`,
        );
      } else {
        await apiRequest<{ deleted: boolean }>(`/api/brands/${brand.id}`, {
          method: "DELETE",
        });
        setSuccessMessage(`Deleted brand ${brand.name}.`);
      }
      setConfirmState(null);
      await loadBrands();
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
  const processes = data?.processes ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Brands
          </h2>
          <p className="text-sm text-muted-foreground">
            Manage dedicated and shared brands, process links, and assigned staff.
          </p>
        </div>
        <Button onClick={openCreateDialog} className="w-fit bg-cyan-600 text-white hover:bg-cyan-700">
          <Plus className="mr-1.5 h-4 w-4" />
          Add Brand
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
                  placeholder="Search brand name, code, or description..."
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
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={modeFilter}
                onValueChange={(v) => {
                  setModeFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Modes</SelectItem>
                  <SelectItem value={StaffingMode.DEDICATED}>Dedicated</SelectItem>
                  <SelectItem value={StaffingMode.SHARED}>Shared</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading brands..." />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No brands found"
              description="Adjust filters or create a new brand entity."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Brand
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Brand</TableHead>
                    <TableHead>Staffing Mode</TableHead>
                    <TableHead className="hidden md:table-cell">Processes</TableHead>
                    <TableHead className="hidden sm:table-cell">Assigned Staff</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((brand) => (
                    <TableRow key={brand.id}>
                      <TableCell className="pl-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            {brand.code && (
                              <span className="font-mono text-xs font-semibold text-cyan-700">
                                {brand.code}
                              </span>
                            )}
                            <span className="font-medium text-slate-900">
                              {brand.name}
                            </span>
                          </div>
                          {brand.description && (
                            <span className="max-w-xs truncate text-xs text-muted-foreground">
                              {brand.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            brand.overallStaffingMode === "SHARED"
                              ? "border-cyan-200 bg-cyan-50 text-cyan-800"
                              : brand.overallStaffingMode === "DEDICATED"
                                ? "border-slate-200 bg-slate-50 text-slate-700"
                                : "border-dashed text-muted-foreground"
                          }
                        >
                          {brand.overallStaffingMode === "SHARED"
                            ? "Shared"
                            : brand.overallStaffingMode === "DEDICATED"
                              ? "Dedicated"
                              : "Unconfigured"}
                        </Badge>
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        <span className="text-xs font-medium text-slate-800">
                          {brand.processCount} linked
                        </span>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <span className="text-xs text-slate-700">
                          {brand.activeEmployeeCount} active employee(s)
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={brand.isActive ? "outline" : "secondary"}
                          className={
                            brand.isActive
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-600"
                          }
                        >
                          {brand.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            asChild
                            title={`View ${brand.name} roster`}
                          >
                            <Link href={`/rosters?view=brand&brandId=${brand.id}`} aria-label={`View roster for ${brand.name}`}>
                              <CalendarDays className="h-4 w-4 text-cyan-700" />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`View ${brand.name}`}
                            onClick={() => setDetailBrand(brand)}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Configure processes for ${brand.name}`}
                            title="Link / configure process"
                            onClick={() => openLinkProcessDialog(brand)}
                          >
                            <Link2 className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${brand.name}`}
                            onClick={() => openEditDialog(brand)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={
                              brand.isActive
                                ? `Deactivate ${brand.name}`
                                : `Activate ${brand.name}`
                            }
                            onClick={() =>
                              setConfirmState({ type: "toggle", brand })
                            }
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={!brand.canDelete}
                            title={
                              brand.canDelete
                                ? `Delete ${brand.name}`
                                : "Cannot delete brand with process configurations or historical records"
                            }
                            aria-label={`Delete ${brand.name}`}
                            onClick={() =>
                              setConfirmState({ type: "delete", brand })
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

      {/* Add / Edit Brand */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingBrand ? `Edit ${editingBrand.name}` : "Add Brand"}
            </DialogTitle>
            <DialogDescription>
              Brand names must be unique. Configure process links after saving.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}
            <div>
              <Label htmlFor="brand-name">Brand Name *</Label>
              <Input
                id="brand-name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nova Commerce"
                required
              />
              <FieldErrorText message={fieldErrors.name} />
            </div>
            <div>
              <Label htmlFor="brand-code">Brand Code</Label>
              <Input
                id="brand-code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value })}
                placeholder="BRD-NOV"
              />
              <FieldErrorText message={fieldErrors.code} />
            </div>
            <div>
              <Label htmlFor="brand-desc">Description</Label>
              <Textarea
                id="brand-desc"
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Operational summary for this brand..."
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
                {submitting ? "Saving..." : editingBrand ? "Save Changes" : "Create Brand"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Link / Configure BrandProcess */}
      <Dialog
        open={Boolean(linkModalBrand)}
        onOpenChange={(open) => !open && setLinkModalBrand(null)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              Configure Process — {linkModalBrand?.name}
            </DialogTitle>
            <DialogDescription>
              Connect a business process and set its staffing mode and headcount bounds.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleLinkProcessSubmit} className="space-y-4">
            {linkErrorMsg && <StatusBanner variant="error" message={linkErrorMsg} />}
            <div>
              <Label>Process *</Label>
              <Select
                value={linkForm.processId}
                onValueChange={(v) => setLinkForm({ ...linkForm, processId: v })}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a process" />
                </SelectTrigger>
                <SelectContent>
                  {processes.map((proc) => (
                    <SelectItem key={proc.id} value={proc.id}>
                      {proc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldErrorText message={linkErrors.processId} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Staffing Mode</Label>
                <Select
                  value={linkForm.staffingMode}
                  onValueChange={(v) =>
                    setLinkForm({ ...linkForm, staffingMode: v as StaffingMode })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={StaffingMode.DEDICATED}>Dedicated</SelectItem>
                    <SelectItem value={StaffingMode.SHARED}>Shared</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="bp-tz">Timezone</Label>
                <Input
                  id="bp-tz"
                  value={linkForm.timezone}
                  onChange={(e) => setLinkForm({ ...linkForm, timezone: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="bp-min">Min Headcount *</Label>
                <Input
                  id="bp-min"
                  type="number"
                  min={1}
                  value={linkForm.minHeadcount}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, minHeadcount: e.target.value })
                  }
                  required
                />
                <FieldErrorText message={linkErrors.minHeadcount} />
              </div>
              <div>
                <Label htmlFor="bp-max">Max Headcount</Label>
                <Input
                  id="bp-max"
                  type="number"
                  min={1}
                  value={linkForm.maxHeadcount}
                  onChange={(e) =>
                    setLinkForm({ ...linkForm, maxHeadcount: e.target.value })
                  }
                />
                <FieldErrorText message={linkErrors.maxHeadcount} />
              </div>
            </div>

            <div>
              <Label htmlFor="bp-notes">Configuration Notes</Label>
              <Textarea
                id="bp-notes"
                rows={2}
                value={linkForm.notes}
                onChange={(e) => setLinkForm({ ...linkForm, notes: e.target.value })}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setLinkModalBrand(null)}
                disabled={linking}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={linking || !linkForm.processId}
                className="bg-cyan-600 text-white hover:bg-cyan-700"
              >
                {linking ? "Saving..." : "Save Configuration"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Brand Detail Dialog */}
      <Dialog
        open={Boolean(detailBrand)}
        onOpenChange={(open) => !open && setDetailBrand(null)}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detailBrand && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-2 pr-6">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-cyan-600" />
                    <DialogTitle>{detailBrand.name}</DialogTitle>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => openLinkProcessDialog(detailBrand)}
                  >
                    <Link2 className="mr-1.5 h-3.5 w-3.5" />
                    Configure Process
                  </Button>
                </div>
                <DialogDescription>
                  {detailBrand.description || "No description recorded."}
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <h4 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
                  Associated Processes &amp; Assigned Employees ({detailBrand.brandProcesses.length})
                </h4>
                {detailBrand.brandProcesses.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                    No processes linked to this brand yet.
                  </p>
                ) : (
                  detailBrand.brandProcesses.map((bp) => (
                    <div
                      key={bp.id}
                      className="space-y-2 rounded-lg border border-border bg-slate-50/60 p-3.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-semibold text-slate-900">
                            {bp.processName}
                          </span>
                          <span className="ml-2 text-muted-foreground">
                            ({bp.timezone} · Min {bp.minHeadcount}
                            {bp.maxHeadcount ? ` / Max ${bp.maxHeadcount}` : ""})
                          </span>
                        </div>
                        <Badge variant="outline">{bp.staffingMode}</Badge>
                      </div>

                      {bp.assignedEmployees.length === 0 ? (
                        <p className="text-muted-foreground">
                          No active or paused employees assigned to this process.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {bp.assignedEmployees.map((emp) => (
                            <Badge
                              key={emp.assignmentId}
                              variant="secondary"
                              className="bg-white font-normal text-slate-800 ring-1 ring-border"
                            >
                              {emp.employeeCode} {emp.employeeName} · {emp.role} (
                              {emp.allocationPercentage}%)
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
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
            ? `Delete ${confirmState.brand.name}?`
            : confirmState?.brand.isActive
              ? `Deactivate ${confirmState?.brand.name}?`
              : `Activate ${confirmState?.brand.name}?`
        }
        description={
          confirmState?.type === "delete"
            ? "This permanently deletes the brand. Brands linked to processes, holidays, or rosters cannot be deleted."
            : confirmState?.brand.isActive
              ? "Deactivating a brand prevents new active assignments while keeping existing records intact."
              : "Activating enables this brand for process configurations and assignments."
        }
        confirmLabel={
          confirmState?.type === "delete"
            ? "Delete"
            : confirmState?.brand.isActive
              ? "Deactivate"
              : "Activate"
        }
        destructive={
          confirmState?.type === "delete" || Boolean(confirmState?.brand.isActive)
        }
        pending={confirmPending}
        onConfirm={handleConfirmAction}
      />
    </div>
  );
}
