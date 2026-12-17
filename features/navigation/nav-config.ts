import type { NavGroup, NavItem } from "@/types/navigation";

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    items: [
      {
        id: "dashboard",
        label: "Dashboard",
        href: "/",
        icon: "dashboard",
        description: "Live operational metrics, roster coverage, pending conflicts, and recent activity.",
        status: "active",
      },
    ],
  },
  {
    id: "organization",
    label: "Organization & Workforce",
    items: [
      {
        id: "employees",
        label: "Employees",
        href: "/employees",
        icon: "employees",
        description: "Employee directory, shift eligibility, skills, and capacity metadata.",
        status: "active",
      },
      {
        id: "brands",
        label: "Brands",
        href: "/brands",
        icon: "brands",
        description: "Brand entities, operating hours, and SLA coverage targets.",
        status: "active",
      },
      {
        id: "processes",
        label: "Processes",
        href: "/processes",
        icon: "processes",
        description: "Operational workflows mapped to brands and staffing demand.",
        status: "active",
      },
      {
        id: "pods",
        label: "Pods",
        href: "/pods",
        icon: "pods",
        description: "Cross-functional staffing pods and minimum headcount rules.",
        status: "active",
      },
      {
        id: "assignments",
        label: "Assignments",
        href: "/assignments",
        icon: "assignments",
        description: "Primary and secondary employee allocations across brands, processes, and pods.",
        status: "active",
      },
    ],
  },
  {
    id: "governance",
    label: "Rules & Availability",
    items: [
      {
        id: "working-rules",
        label: "Working Rules",
        href: "/working-rules",
        icon: "working-rules",
        description: "Deterministic constraints: rest windows, consecutive day caps, and shift rules.",
        status: "active",
      },
      {
        id: "weekly-offs",
        label: "Employee Weekly Offs",
        href: "/weekly-offs",
        icon: "weekly-offs",
        description: "Fixed, alternate, and rotational weekly-off patterns by employee.",
        status: "active",
      },
      {
        id: "leaves",
        label: "Leave & Comp-Off",
        href: "/leaves",
        icon: "leaves",
        description: "Leave requests, reviews, and earned comp-off balances.",
        status: "active",
      },
    ],
  },
  {
    id: "scheduling",
    label: "Scheduling & Intelligence",
    items: [
      {
        id: "rosters",
        label: "Monthly Rosters",
        href: "/rosters",
        icon: "rosters",
        description: "Deterministic monthly roster generation, versioning, and lock states.",
        status: "active",
      },
      {
        id: "conflicts",
        label: "Conflict Center",
        href: "/conflicts",
        icon: "conflicts",
        description: "Transparent rule violations, understaffing gaps, and overlap diagnostics.",
        status: "active",
      },
      {
        id: "simulator",
        label: "What-if Simulator",
        href: "/simulator",
        icon: "simulator",
        description: "Non-destructive scenario testing for leave spikes and demand shifts.",
        status: "active",
      },
      {
        id: "reports",
        label: "Reports",
        href: "/reports",
        icon: "reports",
        description: "Coverage audits, utilization breakdowns, and compliance exports.",
        status: "active",
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export function getNavItemByHref(href: string): NavItem | undefined {
  return ALL_NAV_ITEMS.find((item) => item.href === href);
}
