import Link from "next/link";
import { ArrowLeft, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { NavIcon } from "@/components/layout/nav-icon";
import type { NavItem } from "@/types/navigation";

interface ModulePlaceholderProps {
  item: NavItem;
  plannedCapabilities: string[];
}

export function ModulePlaceholder({
  item,
  plannedCapabilities,
}: ModulePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-200 bg-cyan-50 text-cyan-700">
            <NavIcon name={item.icon} className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                {item.label}
              </h2>
              <Badge
                variant="outline"
                className="border-cyan-200 bg-cyan-50 text-cyan-800"
              >
                <Clock className="mr-1 h-3 w-3" />
                Coming Soon
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {item.description}
            </p>
          </div>
        </div>

        <Button asChild variant="outline" size="sm" className="w-fit">
          <Link href="/">
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
            Back to Dashboard
          </Link>
        </Button>
      </div>

      <Card className="border-border bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-slate-900">
            Module Scaffold Ready
          </CardTitle>
          <CardDescription>
            This route is intentionally unimplemented in Phase 1. No mock data,
            synthetic rosters, or placeholder rule outcomes are generated here.
          </CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-5">
          <h3 className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
            Planned Scope for Upcoming Phases
          </h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {plannedCapabilities.map((capability) => (
              <li
                key={capability}
                className="flex items-start gap-2.5 rounded-lg border border-border bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700"
              >
                <span
                  aria-hidden="true"
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-500"
                />
                <span>{capability}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
