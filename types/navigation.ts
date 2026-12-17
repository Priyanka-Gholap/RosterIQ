export type NavIconKey =
  | "dashboard"
  | "employees"
  | "brands"
  | "processes"
  | "pods"
  | "assignments"
  | "working-rules"
  | "weekly-offs"
  | "leaves"
  | "rosters"
  | "conflicts"
  | "simulator"
  | "reports";

export type ModuleImplementationState = "foundation" | "active" | "planned";

export interface NavItem {
  id: string;
  label: string;
  href: string;
  icon: NavIconKey;
  description: string;
  status: ModuleImplementationState;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}
