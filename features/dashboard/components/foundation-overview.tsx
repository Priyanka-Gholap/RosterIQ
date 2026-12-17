import Link from "next/link";
import { ArrowRight, CheckCircle2, CircleDashed, FolderTree, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { NavIcon } from "@/components/layout/nav-icon";
import { ALL_NAV_ITEMS } from "@/features/navigation/nav-config";
import type { ArchitectureLayerSummary, SystemReadinessSummary } from "@/types/domain";

const ARCHITECTURE_LAYERS: ArchitectureLayerSummary[] = [
  {
    id: "app",
    directory: "app/",
    responsibility: "Next.js App Router layouts, route entrypoints, and API handlers.",
  },
  {
    id: "components",
    directory: "components/",
    responsibility: "Shared UI primitives (shadcn/ui) and application shell layout.",
  },
  {
    id: "features",
    directory: "features/",
    responsibility: "Domain-focused UI modules, navigation registry, and feature workflows.",
  },
  {
    id: "lib",
    directory: "lib/",
    responsibility: "Infrastructure utilities, environment checks, and Prisma singleton.",
  },
  {
    id: "services",
    directory: "services/",
    responsibility: "Application services and deterministic scheduling engine orchestration.",
  },
  {
    id: "types",
    directory: "types/",
    responsibility: "Shared TypeScript contracts for domain entities, rules, and conflicts.",
  },
  {
    id: "prisma",
    directory: "prisma/",
    responsibility: "Prisma 7 schema and migrations configured for Supabase PostgreSQL.",
  },
];

interface FoundationOverviewProps {
  readiness: SystemReadinessSummary;
}

export function FoundationOverview({ readiness }: FoundationOverviewProps) {
  const upcomingModules = ALL_NAV_ITEMS.filter((item) => item.status === "planned");

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-white p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="border-cyan-200 bg-cyan-50 text-cyan-800"
              >
                <ShieldCheck className="mr-1 h-3 w-3" />
                Deterministic Scheduling Platform
              </Badge>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              RosterIQ Foundation Workspace
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-600">
              RosterIQ combines workforce management, governance, and a deterministic
              monthly scheduling workflow backed by the existing Prisma and Supabase stack.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Database Configuration
            </CardDescription>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              {readiness.databaseConfigured ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Supabase Env Detected</span>
                </>
              ) : (
                <>
                  <CircleDashed className="h-4 w-4 text-amber-600" />
                  <span>Awaiting Supabase Credentials</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            Pooled URL (`DATABASE_URL`):{" "}
            <span className="font-medium text-slate-900">
              {readiness.pooledConnectionPresent ? "Configured" : "Not set"}
            </span>
            <br />
            Direct URL (`DIRECT_URL`):{" "}
            <span className="font-medium text-slate-900">
              {readiness.directConnectionPresent ? "Configured" : "Not set"}
            </span>
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Prisma &amp; Schema State
            </CardDescription>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-cyan-600" />
              <span>Prisma 7 Initialized</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            Configured with <code className="font-mono text-slate-800">prisma7.config.ts</code>{" "}
            and <code className="font-mono text-slate-800">@prisma/adapter-pg</code>.
            Uses the existing domain schema and adapter-backed PostgreSQL client.
          </CardContent>
        </Card>

        <Card className="border-border bg-white shadow-xs">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Scheduling Engine
            </CardDescription>
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <span>Generation &amp; Review Ready</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs leading-relaxed text-slate-600">
            Monthly drafts use active assignments, Working Rules, holidays, leaves,
            weekly offs, employee capacity, and existing roster commitments.
          </CardContent>
        </Card>
      </div>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader>
          <div className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-cyan-600" />
            <CardTitle className="text-base font-semibold text-slate-900">
              Application Architecture
            </CardTitle>
          </div>
          <CardDescription>
            Separation of concerns across routing, UI primitives, domain features,
            services, types, and persistence.
          </CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ARCHITECTURE_LAYERS.map((layer) => (
              <div
                key={layer.id}
                className="rounded-lg border border-border bg-slate-50/70 p-3.5"
              >
                <div className="font-mono text-xs font-semibold text-cyan-700">
                  {layer.directory}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {layer.responsibility}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-white shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold text-slate-900">
            Module Roadmap
          </CardTitle>
          <CardDescription>
            Planned modules remain listed here; roster generation and conflict review are available in the active navigation.
          </CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {upcomingModules.map((item) => (
              <Link
                key={item.id}
                href={item.href}
                className="group flex flex-col justify-between rounded-lg border border-border bg-white p-4 transition-colors hover:border-cyan-300 hover:bg-cyan-50/30"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <NavIcon
                        name={item.icon}
                        className="h-4 w-4 text-slate-500 transition-colors group-hover:text-cyan-600"
                      />
                      <span className="text-sm font-semibold text-slate-900">
                        {item.label}
                      </span>
                    </div>
                    <Badge
                      variant="secondary"
                      className="bg-slate-100 text-[11px] font-medium text-slate-600"
                    >
                      Planned
                    </Badge>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                </div>
                <div className="mt-3 flex items-center text-xs font-medium text-cyan-700 opacity-85 transition-opacity group-hover:opacity-100">
                  <span>View planned module</span>
                  <ArrowRight className="ml-1 h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
