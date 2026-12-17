import { OperationalDashboard } from "@/features/dashboard/components/operational-dashboard";
import { getSystemReadiness } from "@/services/system.service";

export default function DashboardPage() {
  const readiness = getSystemReadiness();
  return <OperationalDashboard readiness={readiness} />;
}
