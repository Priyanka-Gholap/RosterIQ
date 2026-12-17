"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { NAV_GROUPS } from "@/features/navigation/nav-config";
import { NavIcon } from "@/components/layout/nav-icon";

interface SidebarNavProps {
  onNavigate?: () => void;
}

export function SidebarNav({ onNavigate }: SidebarNavProps) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-16 items-center gap-3 border-b border-sidebar-border px-5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 ring-1 ring-cyan-400/35">
          <span className="font-mono text-sm font-semibold tracking-tight text-cyan-300">
            RQ
          </span>
        </div>
        <div className="flex flex-col">
          <span className="text-sm font-semibold tracking-tight text-white">
            RosterIQ
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            Workforce Scheduling
          </span>
        </div>
      </div>

      <nav
        aria-label="Primary navigation"
        className="flex-1 space-y-6 overflow-y-auto px-3 py-5"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.id} className="space-y-1.5">
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-slate-400/80 uppercase">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "group relative flex items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                        isActive
                          ? "bg-sidebar-accent text-white ring-1 ring-cyan-400/25"
                          : "text-slate-300 hover:bg-sidebar-accent/70 hover:text-white",
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-r bg-cyan-400"
                        />
                      )}
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon
                          name={item.icon}
                          className={cn(
                            "h-4 w-4 shrink-0 transition-colors",
                            isActive
                              ? "text-cyan-400"
                              : "text-slate-400 group-hover:text-cyan-300",
                          )}
                        />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {item.status === "planned" && (
                        <span className="shrink-0 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-400 ring-1 ring-slate-700/80">
                          Soon
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-sidebar-border px-4 py-3.5">
        <div className="rounded-lg bg-sidebar-accent/70 px-3 py-2.5 ring-1 ring-sidebar-border">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-300">
              RosterIQ Engine
            </span>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
              Active
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Deterministic scheduling, conflict diagnostics &amp; operational reporting.
          </p>
        </div>
      </div>
    </div>
  );
}
