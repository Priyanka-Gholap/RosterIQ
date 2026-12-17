import {
  AlertTriangle,
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  CalendarOff,
  FlaskConical,
  GitBranch,
  Layers,
  LayoutDashboard,
  Scale,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavIconKey } from "@/types/navigation";

const ICON_MAP: Record<NavIconKey, LucideIcon> = {
  dashboard: LayoutDashboard,
  employees: Users,
  brands: Building2,
  processes: GitBranch,
  pods: Layers,
  assignments: Briefcase,
  "working-rules": Scale,
  "weekly-offs": CalendarDays,
  leaves: CalendarOff,
  rosters: CalendarDays,
  conflicts: AlertTriangle,
  simulator: FlaskConical,
  reports: BarChart3,
};

interface NavIconProps {
  name: NavIconKey;
  className?: string;
}

export function NavIcon({ name, className }: NavIconProps) {
  const Icon = ICON_MAP[name];
  return <Icon className={className} aria-hidden="true" />;
}
