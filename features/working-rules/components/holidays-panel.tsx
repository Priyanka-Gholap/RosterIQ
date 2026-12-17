"use client";

import * as React from "react";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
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
import { HolidayScope } from "@/generated/prisma/browser";
import { apiRequest, ClientApiError } from "@/lib/api-client";
import type { FieldErrors } from "@/lib/errors";
import type { HolidayDTO, HolidayListResponse } from "@/services/holiday.service";

interface HolidayFormState {
  name: string;
  date: string;
  scope: HolidayScope;
  brandId: string;
  brandProcessId: string;
  isMandatoryOff: boolean;
  description: string;
}

const SCOPE_LABEL: Record<HolidayScope, string> = {
  COMPANY_WIDE: "Company-Wide",
  BRAND: "Brand",
  BRAND_PROCESS: "Brand + Process",
};

export function HolidaysPanel() {
  const [data, setData] = React.useState<HolidayListResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const [searchInput, setSearchInput] = React.useState("");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [scopeFilter, setScopeFilter] = React.useState("all");
  const [mandatoryFilter, setMandatoryFilter] = React.useState("all");
  const [brandFilter, setBrandFilter] = React.useState("all");
  const [page, setPage] = React.useState(1);

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<HolidayDTO | null>(null);
  const [form, setForm] = React.useState<HolidayFormState>({
    name: "",
    date: "",
    scope: HolidayScope.COMPANY_WIDE,
    brandId: "",
    brandProcessId: "",
    isMandatoryOff: true,
    description: "",
  });
  const [fieldErrors, setFieldErrors] = React.useState<FieldErrors>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const [deleteTarget, setDeleteTarget] = React.useState<HolidayDTO | null>(null);
  const [deletePending, setDeletePending] = React.useState(false);

  const fetchHolidays = React.useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "10",
    });
    if (searchQuery) qs.set("search", searchQuery);
    if (scopeFilter !== "all") qs.set("scope", scopeFilter);
    if (mandatoryFilter !== "all") qs.set("mandatory", mandatoryFilter);
    if (brandFilter !== "all") qs.set("brandId", brandFilter);

    return apiRequest<HolidayListResponse>(`/api/holidays?${qs.toString()}`);
  }, [page, searchQuery, scopeFilter, mandatoryFilter, brandFilter]);

  const loadHolidays = React.useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await fetchHolidays();
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to load holidays.",
      );
    } finally {
      setLoading(false);
    }
  }, [fetchHolidays]);

  React.useEffect(() => {
    let cancelled = false;
    fetchHolidays()
      .then((res) => {
        if (!cancelled) {
          setData(res);
          setErrorMessage(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMessage(
            err instanceof Error ? err.message : "Failed to load holidays.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchHolidays]);

  function openCreateDialog() {
    setEditing(null);
    setForm({
      name: "",
      date: "",
      scope: HolidayScope.COMPANY_WIDE,
      brandId: data?.brands[0]?.id ?? "",
      brandProcessId: data?.brandProcesses[0]?.id ?? "",
      isMandatoryOff: true,
      description: "",
    });
    setFieldErrors({});
    setFormError(null);
    setFormOpen(true);
  }

  function openEditDialog(holiday: HolidayDTO) {
    setEditing(holiday);
    setForm({
      name: holiday.name,
      date: holiday.date,
      scope: holiday.scope,
      brandId: holiday.brandId ?? data?.brands[0]?.id ?? "",
      brandProcessId: holiday.brandProcessId ?? data?.brandProcesses[0]?.id ?? "",
      isMandatoryOff: holiday.isMandatoryOff,
      description: holiday.description ?? "",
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
      name: form.name,
      date: form.date,
      scope: form.scope,
      brandId: form.scope === HolidayScope.BRAND ? form.brandId : null,
      brandProcessId:
        form.scope === HolidayScope.BRAND_PROCESS ? form.brandProcessId : null,
      isMandatoryOff: form.isMandatoryOff,
      description: form.description || null,
    };

    try {
      if (editing) {
        const res = await apiRequest<{ item: HolidayDTO }>(
          `/api/holidays/${editing.id}`,
          { method: "PATCH", body: JSON.stringify(payload) },
        );
        setSuccessMessage(`Updated holiday ${res.item.name} (${res.item.date}).`);
      } else {
        const res = await apiRequest<{ item: HolidayDTO }>("/api/holidays", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMessage(`Created holiday ${res.item.name} (${res.item.date}).`);
      }
      setFormOpen(false);
      await loadHolidays();
    } catch (err) {
      if (err instanceof ClientApiError) {
        setFormError(err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setFormError("Unable to save holiday.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeletePending(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await apiRequest<{ deleted: boolean }>(`/api/holidays/${deleteTarget.id}`, {
        method: "DELETE",
      });
      setSuccessMessage(`Deleted holiday ${deleteTarget.name}.`);
      setDeleteTarget(null);
      await loadHolidays();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to delete holiday.",
      );
      setDeleteTarget(null);
    } finally {
      setDeletePending(false);
    }
  }

  const items = data?.items ?? [];
  const brands = data?.brands ?? [];
  const brandProcesses = data?.brandProcesses ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Holidays Calendar
          </h3>
          <p className="text-xs text-muted-foreground">
            Manage company-wide, brand-specific, and brand-process holidays with
            mandatory-off vs. optional operating flags.
          </p>
        </div>
        <Button
          onClick={openCreateDialog}
          className="w-fit bg-cyan-600 text-white hover:bg-cyan-700"
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Add Holiday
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
                  placeholder="Search holiday, brand, or process..."
                  className="pl-8"
                />
              </div>
              <Button type="submit" variant="outline">
                Search
              </Button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={scopeFilter}
                onValueChange={(v) => {
                  setScopeFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Scopes</SelectItem>
                  <SelectItem value={HolidayScope.COMPANY_WIDE}>Company-Wide</SelectItem>
                  <SelectItem value={HolidayScope.BRAND}>Brand</SelectItem>
                  <SelectItem value={HolidayScope.BRAND_PROCESS}>Brand + Process</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={mandatoryFilter}
                onValueChange={(v) => {
                  setMandatoryFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="mandatory">Mandatory Off</SelectItem>
                  <SelectItem value="optional">Optional Operating</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={brandFilter}
                onValueChange={(v) => {
                  setBrandFilter(v);
                  setPage(1);
                }}
              >
                <SelectTrigger className="w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Brands</SelectItem>
                  {data?.brands.map((brand) => (
                    <SelectItem key={brand.id} value={brand.id}>
                      {brand.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <LoadingStateCard label="Loading holidays..." />
          ) : !data ? (
            <EmptyStateBlock
              title="Unable to load holidays"
              description={errorMessage ?? "The holiday list could not be loaded."}
              action={<Button variant="outline" size="sm" onClick={() => void loadHolidays()}>Retry</Button>}
            />
          ) : items.length === 0 ? (
            <EmptyStateBlock
              title="No holidays found"
              description="Add company-wide, brand-level, or brand-process holidays."
              action={
                <Button variant="outline" size="sm" onClick={openCreateDialog}>
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add Holiday
                </Button>
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/80">
                    <TableHead className="pl-4">Date</TableHead>
                    <TableHead>Holiday</TableHead>
                    <TableHead>Scope &amp; Target</TableHead>
                    <TableHead>Operating Policy</TableHead>
                    <TableHead className="pr-4 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="pl-4 font-mono text-xs font-semibold text-cyan-700">
                        {h.date}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col">
                          <span className="font-medium text-slate-900">{h.name}</span>
                          {h.description && (
                            <span className="max-w-xs truncate text-xs text-muted-foreground">
                              {h.description}
                            </span>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-col gap-0.5 text-xs">
                          <Badge variant="outline" className="w-fit">
                            {SCOPE_LABEL[h.scope]}
                          </Badge>
                          <span className="text-muted-foreground">
                            {h.scope === HolidayScope.COMPANY_WIDE
                              ? "All brands & processes"
                              : h.scope === HolidayScope.BRAND
                                ? h.brandName
                                : h.brandProcessLabel}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            h.isMandatoryOff
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-amber-200 bg-amber-50 text-amber-800"
                          }
                        >
                          {h.isMandatoryOff ? "Mandatory Off" : "Optional Operating"}
                        </Badge>
                      </TableCell>
                      <TableCell className="pr-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${h.name}`}
                            onClick={() => openEditDialog(h)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${h.name}`}
                            onClick={() => setDeleteTarget(h)}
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Holiday" : "Add Holiday"}</DialogTitle>
            <DialogDescription>
              Duplicate holidays for the same date, scope, and target are blocked.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleFormSubmit} className="space-y-4">
            {formError && <StatusBanner variant="error" message={formError} />}

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="hol-name">Holiday Name *</Label>
                <Input
                  id="hol-name"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Republic Day"
                  required
                />
                <FieldErrorText message={fieldErrors.name} />
              </div>
              <div>
                <Label htmlFor="hol-date">Date *</Label>
                <Input
                  id="hol-date"
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  required
                />
                <FieldErrorText message={fieldErrors.date} />
              </div>
            </div>

            <div>
              <Label>Scope *</Label>
              <Select
                value={form.scope}
                onValueChange={(v) =>
                  setForm({ ...form, scope: v as HolidayScope })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={HolidayScope.COMPANY_WIDE}>Company-Wide</SelectItem>
                  <SelectItem value={HolidayScope.BRAND}>Brand-Specific</SelectItem>
                  <SelectItem value={HolidayScope.BRAND_PROCESS}>
                    Brand + Process-Specific
                  </SelectItem>
                </SelectContent>
              </Select>
              <FieldErrorText message={fieldErrors.scope} />
            </div>

            {form.scope === HolidayScope.BRAND && (
              <div>
                <Label>Brand *</Label>
                <Select
                  value={form.brandId}
                  onValueChange={(v) => setForm({ ...form, brandId: v })}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select brand" />
                  </SelectTrigger>
                  <SelectContent>
                    {brands.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.brandId} />
              </div>
            )}

            {form.scope === HolidayScope.BRAND_PROCESS && (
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
                        {bp.brandName} — {bp.processName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldErrorText message={fieldErrors.brandProcessId} />
              </div>
            )}

            <div>
              <Label>Holiday Policy</Label>
              <Select
                value={form.isMandatoryOff ? "mandatory" : "optional"}
                onValueChange={(v) =>
                  setForm({ ...form, isMandatoryOff: v === "mandatory" })
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mandatory">
                    Mandatory Off (no scheduled shifts)
                  </SelectItem>
                  <SelectItem value="optional">
                    Optional Operating Holiday (eligible if rule allows)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="hol-desc">Description</Label>
              <Textarea
                id="hol-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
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
                {submitting ? "Saving..." : editing ? "Save Changes" : "Create Holiday"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? "Holiday"}?`}
        description={`Remove ${deleteTarget?.name} (${deleteTarget?.date}) from the holiday calendar?`}
        confirmLabel="Delete"
        destructive
        pending={deletePending}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
