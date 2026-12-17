"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RosterEntryStatus, RosterStatus } from "@/generated/prisma/browser";
import type { RosterConflictSeverity } from "@/lib/roster-engine";
import type { PeriodOption } from "@/services/roster-analytics.service";

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function rosterStatusBadgeClass(status: RosterStatus | "NOT_GENERATED"): string {
  switch (status) {
    case RosterStatus.PUBLISHED:
      return "border-emerald-200 bg-emerald-50 text-emerald-800";
    case RosterStatus.UNDER_REVIEW:
      return "border-blue-200 bg-blue-50 text-blue-800";
    case RosterStatus.ARCHIVED:
      return "border-slate-200 bg-slate-100 text-slate-600";
    case RosterStatus.DRAFT:
      return "border-amber-200 bg-amber-50 text-amber-800";
    default:
      return "border-slate-200 bg-slate-50 text-slate-600";
  }
}

export function rosterStatusLabel(status: RosterStatus | "NOT_GENERATED"): string {
  if (status === "NOT_GENERATED") return "Not generated";
  return status.replaceAll("_", " ");
}

export function conflictSeverityClass(severity: RosterConflictSeverity): string {
  if (severity === "CRITICAL") return "border-red-200 bg-red-50 text-red-800";
  if (severity === "WARNING") return "border-amber-200 bg-amber-50 text-amber-800";
  return "border-slate-200 bg-slate-100 text-slate-700";
}

export function entryStatusBadgeClass(status: RosterEntryStatus): string {
  switch (status) {
    case RosterEntryStatus.SCHEDULED:
      return "border-cyan-200 bg-cyan-50 text-cyan-800";
    case RosterEntryStatus.WEEKLY_OFF:
      return "border-slate-200 bg-slate-100 text-slate-700";
    case RosterEntryStatus.HOLIDAY:
      return "border-amber-200 bg-amber-50 text-amber-800";
    case RosterEntryStatus.LEAVE:
      return "border-violet-200 bg-violet-50 text-violet-800";
    case RosterEntryStatus.COMP_OFF:
      return "border-indigo-200 bg-indigo-50 text-indigo-800";
    case RosterEntryStatus.CANCELLED:
      return "border-slate-200 bg-slate-50 text-slate-500";
  }
}

export function entryStatusLabel(status: RosterEntryStatus): string {
  switch (status) {
    case RosterEntryStatus.SCHEDULED:
      return "Scheduled";
    case RosterEntryStatus.WEEKLY_OFF:
      return "Weekly Off";
    case RosterEntryStatus.HOLIDAY:
      return "Holiday";
    case RosterEntryStatus.LEAVE:
      return "Leave";
    case RosterEntryStatus.COMP_OFF:
      return "Comp-Off";
    case RosterEntryStatus.CANCELLED:
      return "Cancelled";
  }
}

export function formatTimeInZone(value: string, timeZone: string | null | undefined): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timeZone || "UTC",
    }).format(new Date(value));
  } catch {
    return new Date(value).toISOString().slice(11, 16);
  }
}

export function RosterMetricCard({
  label,
  value,
  sublabel,
  icon,
  critical = false,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  icon: React.ReactNode;
  critical?: boolean;
}) {
  return (
    <Card className={`border-border bg-white shadow-xs ${critical ? "border-red-200" : ""}`}>
      <CardContent className="flex items-center justify-between gap-2 p-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className={`mt-1 text-xl font-semibold ${critical ? "text-red-700" : "text-slate-900"}`}>
            {value}
          </p>
          {sublabel && (
            <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{sublabel}</p>
          )}
        </div>
        <span
          className={`shrink-0 rounded-lg p-2 ${
            critical ? "bg-red-50 text-red-700" : "bg-cyan-50 text-cyan-700"
          }`}
        >
          {icon}
        </span>
      </CardContent>
    </Card>
  );
}

export function PeriodControls({
  year,
  month,
  availablePeriods,
  onChange,
}: {
  year: number;
  month: number;
  availablePeriods?: PeriodOption[];
  onChange: (year: number, month: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2.5">
      <div className="w-36 space-y-1">
        <Label htmlFor="period-month" className="text-xs text-muted-foreground">
          Month
        </Label>
        <Select
          value={String(month)}
          onValueChange={(val) => onChange(year, Number(val))}
        >
          <SelectTrigger id="period-month" className="h-9 bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((name, idx) => (
              <SelectItem key={name} value={String(idx + 1)}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="w-24 space-y-1">
        <Label htmlFor="period-year" className="text-xs text-muted-foreground">
          Year
        </Label>
        <Input
          id="period-year"
          type="number"
          min={1900}
          max={2200}
          value={year}
          onChange={(e) => {
            const next = Number(e.target.value);
            if (Number.isInteger(next) && next >= 1900 && next <= 2200) {
              onChange(next, month);
            }
          }}
          className="h-9 bg-white"
        />
      </div>
      {availablePeriods && availablePeriods.some((p) => p.rosterCount > 0) && (
        <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
          {availablePeriods
            .filter((p) => p.rosterCount > 0)
            .slice(0, 3)
            .map((p) => {
              const active = p.year === year && p.month === month;
              return (
                <button
                  key={`${p.year}-${p.month}`}
                  type="button"
                  onClick={() => onChange(p.year, p.month)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "border-cyan-300 bg-cyan-50 text-cyan-800"
                      : "border-border bg-white text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {p.label}{" "}
                  <Badge variant="secondary" className="ml-1 bg-slate-100 px-1 py-0 text-[10px]">
                    {p.rosterCount}
                  </Badge>
                </button>
              );
            })}
        </div>
      )}
    </div>
  );
}
