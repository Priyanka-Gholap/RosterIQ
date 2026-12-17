import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import {
  AssignmentRole,
  AssignmentStatus,
  EmploymentType,
  PrismaClient,
  StaffingMode,
} from "../generated/prisma/client";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    "Missing database connection string. Set DIRECT_URL or DATABASE_URL in .env before running the seed.",
  );
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

interface SeedEmployee {
  employeeCode: string;
  name: string;
  email: string;
  designation: string;
  employmentType: EmploymentType;
  podCode: string;
  joiningDate: string;
  weeklyCapacityHours: number;
}

interface SeedPod {
  code: string;
  name: string;
  description: string;
  leadEmployeeCode: string;
}

interface SeedBrand {
  code: string;
  name: string;
  description: string;
  staffingMode: StaffingMode;
}

interface SeedProcess {
  code: string;
  name: string;
  description: string;
}

interface SeedBrandProcess {
  brandName: string;
  processName: string;
  staffingMode: StaffingMode;
  timezone: string;
  minHeadcount: number;
  maxHeadcount: number;
  notes: string;
}

interface SeedAssignment {
  id: string;
  employeeCode: string;
  brandName: string;
  processName: string;
  role: AssignmentRole;
  status: AssignmentStatus;
  allocationPercentage: number;
  effectiveFrom: string;
  effectiveTo?: string;
  notes: string;
}

const PROCESSES: SeedProcess[] = [
  {
    code: "PROC-CS",
    name: "Customer Support",
    description: "Omnichannel customer inquiries, escalations, and ticket resolution.",
  },
  {
    code: "PROC-CP",
    name: "Claims Processing",
    description: "End-to-end claim intake, verification, adjudication, and payout prep.",
  },
  {
    code: "PROC-SO",
    name: "Sales Operations",
    description: "Lead qualification, order desk verification, and account handoffs.",
  },
  {
    code: "PROC-QA",
    name: "Quality Assurance",
    description: "Interaction audits, SLA sampling, and calibration scoring.",
  },
  {
    code: "PROC-DE",
    name: "Data Entry",
    description: "Structured catalog updates, document digitization, and CRM hygiene.",
  },
  {
    code: "PROC-CM",
    name: "Compliance",
    description: "Regulatory checks, KYC reviews, and audit documentation.",
  },
  {
    code: "PROC-RP",
    name: "Reporting",
    description: "Daily SLA dashboards, variance digests, and operational reconciliations.",
  },
];

const BRANDS: SeedBrand[] = [
  // 8 Dedicated Brands (80%)
  {
    code: "BRD-AET",
    name: "Aether Retail",
    description: "Direct-to-consumer lifestyle and apparel storefront.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-COB",
    name: "Cobalt Health",
    description: "Outpatient wellness and diagnostic member services.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-DRF",
    name: "Drift Logistics",
    description: "Regional parcel tracking and freight dispatch operations.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-EMB",
    name: "Ember Travel",
    description: "Corporate itinerary booking and concierge support desk.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-FJD",
    name: "Fjord Fintech",
    description: "Consumer payments and digital wallet onboarding.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-HEL",
    name: "Helios Energy",
    description: "Commercial solar metering and utility billing operations.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-KST",
    name: "Kestrel Media",
    description: "Subscription publishing and ad-operations fulfillment.",
    staffingMode: StaffingMode.DEDICATED,
  },
  {
    code: "BRD-LMN",
    name: "Lumen Telecom",
    description: "Fiber broadband provisioning and subscriber care.",
    staffingMode: StaffingMode.DEDICATED,
  },
  // 2 Shared Brands (20%)
  {
    code: "BRD-MRD",
    name: "Meridian Banking",
    description: "Multi-queue retail banking support, claims, and compliance.",
    staffingMode: StaffingMode.SHARED,
  },
  {
    code: "BRD-VTX",
    name: "Vertex Commerce",
    description: "High-volume B2B marketplace support, sales ops, and reporting.",
    staffingMode: StaffingMode.SHARED,
  },
];

const PODS: SeedPod[] = [
  {
    code: "POD-NC",
    name: "North Commerce Pod",
    description: "Handles retail, travel, and high-touch consumer storefronts.",
    leadEmployeeCode: "EMP-001",
  },
  {
    code: "POD-FC",
    name: "Financial & Claims Pod",
    description: "Manages banking, fintech, health claims, and compliance queues.",
    leadEmployeeCode: "EMP-002",
  },
  {
    code: "POD-OQ",
    name: "Operations & QA Pod",
    description: "Cross-brand quality assurance, data entry, and utility operations.",
    leadEmployeeCode: "EMP-003",
  },
  {
    code: "POD-EG",
    name: "Enterprise Growth Pod",
    description: "Supports B2B marketplace, telecom, media, and reporting lines.",
    leadEmployeeCode: "EMP-004",
  },
];

const EMPLOYEES: SeedEmployee[] = [
  // 4 Pod Leads
  { employeeCode: "EMP-001", name: "Aarav Mehta", email: "aarav.mehta@rosteriq.example", designation: "Pod Lead — North Commerce", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2023-03-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-002", name: "Nadia Rahman", email: "nadia.rahman@rosteriq.example", designation: "Pod Lead — Financial & Claims", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2023-04-15", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-003", name: "Lucas Meyer", email: "lucas.meyer@rosteriq.example", designation: "Pod Lead — Operations & QA", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2023-05-10", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-004", name: "Elena Novak", email: "elena.novak@rosteriq.example", designation: "Pod Lead — Enterprise Growth", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2023-06-01", weeklyCapacityHours: 40 },

  // Dedicated brand primaries (EMP-005 .. EMP-012)
  { employeeCode: "EMP-005", name: "Priya Nair", email: "priya.nair@rosteriq.example", designation: "Senior Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2023-08-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-006", name: "Daniel Okafor", email: "daniel.okafor@rosteriq.example", designation: "Senior Claims & QA Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2023-09-12", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-007", name: "Sofia Alvarez", email: "sofia.alvarez@rosteriq.example", designation: "Logistics Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2023-10-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-008", name: "Ethan Brooks", email: "ethan.brooks@rosteriq.example", designation: "Travel Desk Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2023-11-06", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-009", name: "Meera Krishnan", email: "meera.krishnan@rosteriq.example", designation: "Fintech Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-01-15", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-010", name: "Jonas Lindqvist", email: "jonas.lindqvist@rosteriq.example", designation: "Energy Compliance Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2024-02-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-011", name: "Hannah Kim", email: "hannah.kim@rosteriq.example", designation: "Media Sales Ops Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-02-19", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-012", name: "Omar Farooq", email: "omar.farooq@rosteriq.example", designation: "Telecom Support Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-03-04", weeklyCapacityHours: 40 },

  // Shared brand specialists (EMP-013 .. EMP-023)
  { employeeCode: "EMP-013", name: "Claire Dubois", email: "claire.dubois@rosteriq.example", designation: "Banking Support Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-03-18", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-014", name: "Rohan Kulkarni", email: "rohan.kulkarni@rosteriq.example", designation: "Banking Support Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-04-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-015", name: "Maya Chen", email: "maya.chen@rosteriq.example", designation: "Senior Support Escalation Lead", employmentType: EmploymentType.PART_TIME, podCode: "POD-FC", joiningDate: "2024-04-15", weeklyCapacityHours: 24 },
  { employeeCode: "EMP-016", name: "Victor Santos", email: "victor.santos@rosteriq.example", designation: "Claims Adjudication Analyst", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-05-06", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-017", name: "Ananya Verma", email: "ananya.verma@rosteriq.example", designation: "Claims Processing Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-05-20", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-018", name: "David Kowalski", email: "david.kowalski@rosteriq.example", designation: "Compliance & Audit Analyst", employmentType: EmploymentType.FULL_TIME, podCode: "POD-FC", joiningDate: "2024-06-03", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-019", name: "Sana Siddiqui", email: "sana.siddiqui@rosteriq.example", designation: "Commerce Support Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-06-17", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-020", name: "Liam Gallagher", email: "liam.gallagher@rosteriq.example", designation: "Commerce Support Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-07-01", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-021", name: "Tessa Van Berg", email: "tessa.vanberg@rosteriq.example", designation: "Sales Operations Analyst", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-07-15", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-022", name: "Kabir Malhotra", email: "kabir.malhotra@rosteriq.example", designation: "Sales Operations Coordinator", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-08-05", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-023", name: "Grace Mensah", email: "grace.mensah@rosteriq.example", designation: "Operational Reporting Analyst", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2024-08-19", weeklyCapacityHours: 40 },

  // Cross-brand secondary, backup, and reserve specialists (EMP-024 .. EMP-036)
  { employeeCode: "EMP-024", name: "Nikhil Joshi", email: "nikhil.joshi@rosteriq.example", designation: "Quality Assurance Analyst", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2024-09-02", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-025", name: "Rachel Foster", email: "rachel.foster@rosteriq.example", designation: "Reporting & BI Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2024-09-16", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-026", name: "Tariq Al-Mansoor", email: "tariq.almansoor@rosteriq.example", designation: "Customer Support Specialist", employmentType: EmploymentType.PART_TIME, podCode: "POD-NC", joiningDate: "2024-10-01", weeklyCapacityHours: 24 },
  { employeeCode: "EMP-027", name: "Zoe Papadopoulos", email: "zoe.papadopoulos@rosteriq.example", designation: "Regulatory Compliance Officer", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2024-10-14", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-028", name: "Arjun Deshmukh", email: "arjun.deshmukh@rosteriq.example", designation: "Data Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-OQ", joiningDate: "2024-11-04", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-029", name: "Camila Rojas", email: "camila.rojas@rosteriq.example", designation: "Cross-Queue Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2024-11-18", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-030", name: "Benjamin Cole", email: "benjamin.cole@rosteriq.example", designation: "Revenue Operations Specialist", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2025-01-06", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-031", name: "Ishita Chatterjee", email: "ishita.chatterjee@rosteriq.example", designation: "Customer Care Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2025-01-20", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-032", name: "Mateo Silva", email: "mateo.silva@rosteriq.example", designation: "Data Entry Associate", employmentType: EmploymentType.CONTRACT, podCode: "POD-OQ", joiningDate: "2025-02-03", weeklyCapacityHours: 35 },
  { employeeCode: "EMP-033", name: "Fatima Zahra", email: "fatima.zahra@rosteriq.example", designation: "Claims Backup Specialist", employmentType: EmploymentType.PART_TIME, podCode: "POD-FC", joiningDate: "2025-02-17", weeklyCapacityHours: 20 },
  { employeeCode: "EMP-034", name: "Samuel Adeyemi", email: "samuel.adeyemi@rosteriq.example", designation: "Compliance Backup Analyst", employmentType: EmploymentType.CONTRACT, podCode: "POD-OQ", joiningDate: "2025-03-03", weeklyCapacityHours: 30 },
  { employeeCode: "EMP-035", name: "Chloe Bennett", email: "chloe.bennett@rosteriq.example", designation: "Operations Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-NC", joiningDate: "2025-03-17", weeklyCapacityHours: 40 },
  { employeeCode: "EMP-036", name: "Karan Gill", email: "karan.gill@rosteriq.example", designation: "Operations Associate", employmentType: EmploymentType.FULL_TIME, podCode: "POD-EG", joiningDate: "2025-04-01", weeklyCapacityHours: 40 },
];

const BRAND_PROCESSES: SeedBrandProcess[] = [
  // 8 Dedicated Brands (80% — 2 processes each, single dedicated resource per brand)
  { brandName: "Aether Retail", processName: "Customer Support", staffingMode: StaffingMode.DEDICATED, timezone: "America/New_York", minHeadcount: 1, maxHeadcount: 1, notes: "Primary storefront care managed by dedicated resource." },
  { brandName: "Aether Retail", processName: "Quality Assurance", staffingMode: StaffingMode.DEDICATED, timezone: "America/New_York", minHeadcount: 1, maxHeadcount: 1, notes: "Ticket QA sampling owned by the same dedicated brand resource." },

  { brandName: "Cobalt Health", processName: "Claims Processing", staffingMode: StaffingMode.DEDICATED, timezone: "America/Chicago", minHeadcount: 1, maxHeadcount: 1, notes: "Outpatient claims adjudication." },
  { brandName: "Cobalt Health", processName: "Quality Assurance", staffingMode: StaffingMode.DEDICATED, timezone: "America/Chicago", minHeadcount: 1, maxHeadcount: 1, notes: "HIPAA-aligned quality audit pass." },

  { brandName: "Drift Logistics", processName: "Data Entry", staffingMode: StaffingMode.DEDICATED, timezone: "UTC", minHeadcount: 1, maxHeadcount: 1, notes: "Manifest digitization and carrier updates." },
  { brandName: "Drift Logistics", processName: "Reporting", staffingMode: StaffingMode.DEDICATED, timezone: "UTC", minHeadcount: 1, maxHeadcount: 1, notes: "Daily transit SLA summary." },

  { brandName: "Ember Travel", processName: "Customer Support", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/London", minHeadcount: 1, maxHeadcount: 1, notes: "Traveler rebooking and itinerary desk." },
  { brandName: "Ember Travel", processName: "Sales Operations", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/London", minHeadcount: 1, maxHeadcount: 1, notes: "Corporate account quote pipeline." },

  { brandName: "Fjord Fintech", processName: "Customer Support", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/Stockholm", minHeadcount: 1, maxHeadcount: 1, notes: "Wallet and cardholder support." },
  { brandName: "Fjord Fintech", processName: "Compliance", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/Stockholm", minHeadcount: 1, maxHeadcount: 1, notes: "KYC verification and AML checks." },

  { brandName: "Helios Energy", processName: "Data Entry", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/Berlin", minHeadcount: 1, maxHeadcount: 1, notes: "Smart meter ledger synchronization." },
  { brandName: "Helios Energy", processName: "Compliance", staffingMode: StaffingMode.DEDICATED, timezone: "Europe/Berlin", minHeadcount: 1, maxHeadcount: 1, notes: "Regulatory tariff compliance filings." },

  { brandName: "Kestrel Media", processName: "Sales Operations", staffingMode: StaffingMode.DEDICATED, timezone: "America/Los_Angeles", minHeadcount: 1, maxHeadcount: 1, notes: "Ad insertion order management." },
  { brandName: "Kestrel Media", processName: "Data Entry", staffingMode: StaffingMode.DEDICATED, timezone: "America/Los_Angeles", minHeadcount: 1, maxHeadcount: 1, notes: "Subscriber CRM metadata maintenance." },

  { brandName: "Lumen Telecom", processName: "Customer Support", staffingMode: StaffingMode.DEDICATED, timezone: "Asia/Singapore", minHeadcount: 1, maxHeadcount: 1, notes: "Broadband activation and outage triage." },
  { brandName: "Lumen Telecom", processName: "Data Entry", staffingMode: StaffingMode.DEDICATED, timezone: "Asia/Singapore", minHeadcount: 1, maxHeadcount: 1, notes: "Provisioning order entry." },

  // 2 Shared Brands (20% — 3 processes each, including multi-employee processes)
  { brandName: "Meridian Banking", processName: "Customer Support", staffingMode: StaffingMode.SHARED, timezone: "America/New_York", minHeadcount: 2, maxHeadcount: 3, notes: "High-volume retail banking queue requiring >=2 active specialists." },
  { brandName: "Meridian Banking", processName: "Claims Processing", staffingMode: StaffingMode.SHARED, timezone: "America/New_York", minHeadcount: 2, maxHeadcount: 3, notes: "Chargeback & dispute claims requiring >=2 active specialists." },
  { brandName: "Meridian Banking", processName: "Compliance", staffingMode: StaffingMode.SHARED, timezone: "America/New_York", minHeadcount: 1, maxHeadcount: 2, notes: "Daily regulatory screening and escalations." },

  { brandName: "Vertex Commerce", processName: "Customer Support", staffingMode: StaffingMode.SHARED, timezone: "UTC", minHeadcount: 2, maxHeadcount: 3, notes: "B2B merchant queue requiring >=2 active specialists." },
  { brandName: "Vertex Commerce", processName: "Sales Operations", staffingMode: StaffingMode.SHARED, timezone: "UTC", minHeadcount: 2, maxHeadcount: 3, notes: "Enterprise order desk requiring >=2 active specialists." },
  { brandName: "Vertex Commerce", processName: "Reporting", staffingMode: StaffingMode.SHARED, timezone: "UTC", minHeadcount: 1, maxHeadcount: 2, notes: "Executive marketplace SLA reporting." },
];

const ASSIGNMENTS: SeedAssignment[] = [
  // 8 Dedicated Brands: one consistent PRIMARY employee handles all assigned processes for each brand
  { id: "seed-asgn-001", employeeCode: "EMP-005", brandName: "Aether Retail", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Aether Retail support." },
  { id: "seed-asgn-002", employeeCode: "EMP-005", brandName: "Aether Retail", processName: "Quality Assurance", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Aether Retail QA." },

  { id: "seed-asgn-003", employeeCode: "EMP-006", brandName: "Cobalt Health", processName: "Claims Processing", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Cobalt Health claims." },
  { id: "seed-asgn-004", employeeCode: "EMP-006", brandName: "Cobalt Health", processName: "Quality Assurance", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Cobalt Health QA." },

  { id: "seed-asgn-005", employeeCode: "EMP-007", brandName: "Drift Logistics", processName: "Data Entry", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 60, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Drift Logistics data entry." },
  { id: "seed-asgn-006", employeeCode: "EMP-007", brandName: "Drift Logistics", processName: "Reporting", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 40, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Drift Logistics reporting." },

  { id: "seed-asgn-007", employeeCode: "EMP-008", brandName: "Ember Travel", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Ember Travel support." },
  { id: "seed-asgn-008", employeeCode: "EMP-008", brandName: "Ember Travel", processName: "Sales Operations", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Ember Travel sales ops." },

  { id: "seed-asgn-009", employeeCode: "EMP-009", brandName: "Fjord Fintech", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Fjord Fintech support." },
  { id: "seed-asgn-010", employeeCode: "EMP-009", brandName: "Fjord Fintech", processName: "Compliance", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Fjord Fintech compliance." },

  { id: "seed-asgn-011", employeeCode: "EMP-010", brandName: "Helios Energy", processName: "Data Entry", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 60, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Helios Energy data entry." },
  { id: "seed-asgn-012", employeeCode: "EMP-010", brandName: "Helios Energy", processName: "Compliance", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 40, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Helios Energy compliance." },

  { id: "seed-asgn-013", employeeCode: "EMP-011", brandName: "Kestrel Media", processName: "Sales Operations", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Kestrel Media sales ops." },
  { id: "seed-asgn-014", employeeCode: "EMP-011", brandName: "Kestrel Media", processName: "Data Entry", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Kestrel Media data entry." },

  { id: "seed-asgn-015", employeeCode: "EMP-012", brandName: "Lumen Telecom", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Lumen Telecom support." },
  { id: "seed-asgn-016", employeeCode: "EMP-012", brandName: "Lumen Telecom", processName: "Data Entry", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Dedicated primary owner for Lumen Telecom data entry." },

  // Shared Brand 1: Meridian Banking (3 active employees: EMP-013, EMP-014, EMP-015)
  { id: "seed-asgn-017", employeeCode: "EMP-013", brandName: "Meridian Banking", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 75, effectiveFrom: "2025-01-01", notes: "Lead Meridian customer support specialist." },
  { id: "seed-asgn-018", employeeCode: "EMP-014", brandName: "Meridian Banking", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Co-primary Meridian customer support specialist." },
  { id: "seed-asgn-019", employeeCode: "EMP-014", brandName: "Meridian Banking", processName: "Claims Processing", role: AssignmentRole.SECONDARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-02-01", notes: "Overlapping secondary claims coverage." },
  { id: "seed-asgn-020", employeeCode: "EMP-015", brandName: "Meridian Banking", processName: "Claims Processing", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Primary dispute & claims specialist." },
  { id: "seed-asgn-021", employeeCode: "EMP-013", brandName: "Meridian Banking", processName: "Compliance", role: AssignmentRole.SECONDARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 25, effectiveFrom: "2025-02-01", notes: "Secondary compliance review capacity." },
  { id: "seed-asgn-022", employeeCode: "EMP-015", brandName: "Meridian Banking", processName: "Compliance", role: AssignmentRole.BACKUP, status: AssignmentStatus.ACTIVE, allocationPercentage: 25, effectiveFrom: "2025-02-01", notes: "Compliance escalation backup." },

  // Shared Brand 2: Vertex Commerce (3 active employees: EMP-015, EMP-016, EMP-017; EMP-015 spans both shared brands)
  { id: "seed-asgn-023", employeeCode: "EMP-016", brandName: "Vertex Commerce", processName: "Customer Support", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 75, effectiveFrom: "2025-01-01", notes: "Primary B2B merchant support specialist." },
  { id: "seed-asgn-024", employeeCode: "EMP-017", brandName: "Vertex Commerce", processName: "Customer Support", role: AssignmentRole.SECONDARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-02-01", notes: "Secondary merchant support specialist." },
  { id: "seed-asgn-025", employeeCode: "EMP-017", brandName: "Vertex Commerce", processName: "Sales Operations", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 50, effectiveFrom: "2025-01-01", notes: "Primary enterprise sales ops specialist." },
  { id: "seed-asgn-026", employeeCode: "EMP-016", brandName: "Vertex Commerce", processName: "Sales Operations", role: AssignmentRole.BACKUP, status: AssignmentStatus.ACTIVE, allocationPercentage: 25, effectiveFrom: "2025-02-01", notes: "Backup enterprise sales ops coverage." },
  { id: "seed-asgn-027", employeeCode: "EMP-015", brandName: "Vertex Commerce", processName: "Reporting", role: AssignmentRole.PRIMARY, status: AssignmentStatus.ACTIVE, allocationPercentage: 25, effectiveFrom: "2025-02-01", notes: "Cross-brand reporting lead (25% Vertex + 75% Meridian = 100%)." },

  // Historical ended & paused examples on shared brands (do not inflate active headcount)
  { id: "seed-asgn-028", employeeCode: "EMP-018", brandName: "Vertex Commerce", processName: "Reporting", role: AssignmentRole.SECONDARY, status: AssignmentStatus.ENDED, allocationPercentage: 50, effectiveFrom: "2024-10-01", effectiveTo: "2024-12-31", notes: "Completed Q4 marketplace reporting transition." },
  { id: "seed-asgn-029", employeeCode: "EMP-019", brandName: "Meridian Banking", processName: "Compliance", role: AssignmentRole.BACKUP, status: AssignmentStatus.PAUSED, allocationPercentage: 25, effectiveFrom: "2025-02-15", notes: "Paused reserve compliance backup." },
];

function toUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

async function main() {
  console.log("Seeding RosterIQ reference data...");

  // 1. Processes (7)
  const processMap = new Map<string, string>();
  for (const proc of PROCESSES) {
    const record = await prisma.process.upsert({
      where: { name: proc.name },
      update: {
        code: proc.code,
        description: proc.description,
        isActive: true,
      },
      create: {
        code: proc.code,
        name: proc.name,
        description: proc.description,
        isActive: true,
      },
    });
    processMap.set(proc.name, record.id);
  }

  // 2. Brands (10: 8 dedicated, 2 shared)
  const brandMap = new Map<string, string>();
  for (const brand of BRANDS) {
    const record = await prisma.brand.upsert({
      where: { name: brand.name },
      update: {
        code: brand.code,
        description: brand.description,
        isActive: true,
      },
      create: {
        code: brand.code,
        name: brand.name,
        description: brand.description,
        isActive: true,
      },
    });
    brandMap.set(brand.name, record.id);
  }

  // 3. Pods without leads first (to avoid circular FK dependency before employees exist)
  const podMap = new Map<string, string>();
  for (const pod of PODS) {
    const record = await prisma.pod.upsert({
      where: { name: pod.name },
      update: {
        code: pod.code,
        description: pod.description,
        isActive: true,
      },
      create: {
        code: pod.code,
        name: pod.name,
        description: pod.description,
        isActive: true,
      },
    });
    podMap.set(pod.code, record.id);
  }

  // 4. Employees (36) assigned to their respective Pods
  const employeeMap = new Map<string, string>();
  for (const emp of EMPLOYEES) {
    const podId = podMap.get(emp.podCode);
    if (!podId) {
      throw new Error(`Missing pod ${emp.podCode} for employee ${emp.employeeCode}`);
    }

    const record = await prisma.employee.upsert({
      where: { employeeCode: emp.employeeCode },
      update: {
        name: emp.name,
        email: emp.email,
        designation: emp.designation,
        employmentType: emp.employmentType,
        joiningDate: toUtcDate(emp.joiningDate),
        weeklyCapacityHours: emp.weeklyCapacityHours,
        isActive: true,
        podId,
      },
      create: {
        employeeCode: emp.employeeCode,
        name: emp.name,
        email: emp.email,
        designation: emp.designation,
        employmentType: emp.employmentType,
        joiningDate: toUtcDate(emp.joiningDate),
        weeklyCapacityHours: emp.weeklyCapacityHours,
        isActive: true,
        podId,
      },
    });
    employeeMap.set(emp.employeeCode, record.id);
  }

  // 5. Link each Pod to its Pod Lead
  for (const pod of PODS) {
    const leadId = employeeMap.get(pod.leadEmployeeCode);
    if (!leadId) {
      throw new Error(`Missing lead ${pod.leadEmployeeCode} for pod ${pod.name}`);
    }

    await prisma.pod.update({
      where: { name: pod.name },
      data: { leadId },
    });
  }

  // 6. BrandProcess configurations (22)
  const brandProcessMap = new Map<string, string>();
  for (const bp of BRAND_PROCESSES) {
    const brandId = brandMap.get(bp.brandName);
    const processId = processMap.get(bp.processName);
    if (!brandId || !processId) {
      throw new Error(`Invalid BrandProcess mapping: ${bp.brandName} / ${bp.processName}`);
    }

    const record = await prisma.brandProcess.upsert({
      where: {
        brandId_processId: { brandId, processId },
      },
      update: {
        staffingMode: bp.staffingMode,
        timezone: bp.timezone,
        minHeadcount: bp.minHeadcount,
        maxHeadcount: bp.maxHeadcount,
        notes: bp.notes,
        isActive: true,
      },
      create: {
        brandId,
        processId,
        staffingMode: bp.staffingMode,
        timezone: bp.timezone,
        minHeadcount: bp.minHeadcount,
        maxHeadcount: bp.maxHeadcount,
        notes: bp.notes,
        isActive: true,
      },
    });
    brandProcessMap.set(`${bp.brandName}::${bp.processName}`, record.id);
  }

  // 7. EmployeeAssignments using deterministic IDs.
  // First, safely remove any obsolete seeded assignments (`seed-asgn-*`) that are no longer
  // in the corrected seed set (never touching user-created CUID records or historical roster entries).
  const currentSeedIds = ASSIGNMENTS.map((a) => a.id);
  await prisma.employeeAssignment.deleteMany({
    where: {
      id: {
        startsWith: "seed-asgn-",
        notIn: currentSeedIds,
      },
      rosterEntries: { none: {} },
    },
  });

  for (const asgn of ASSIGNMENTS) {
    const employeeId = employeeMap.get(asgn.employeeCode);
    const brandProcessId = brandProcessMap.get(`${asgn.brandName}::${asgn.processName}`);

    if (!employeeId || !brandProcessId) {
      throw new Error(
        `Invalid assignment ${asgn.id}: ${asgn.employeeCode} -> ${asgn.brandName} / ${asgn.processName}`,
      );
    }

    await prisma.employeeAssignment.upsert({
      where: { id: asgn.id },
      update: {
        employeeId,
        brandProcessId,
        role: asgn.role,
        status: asgn.status,
        allocationPercentage: asgn.allocationPercentage,
        effectiveFrom: toUtcDate(asgn.effectiveFrom),
        effectiveTo: asgn.effectiveTo ? toUtcDate(asgn.effectiveTo) : null,
        notes: asgn.notes,
      },
      create: {
        id: asgn.id,
        employeeId,
        brandProcessId,
        role: asgn.role,
        status: asgn.status,
        allocationPercentage: asgn.allocationPercentage,
        effectiveFrom: toUtcDate(asgn.effectiveFrom),
        effectiveTo: asgn.effectiveTo ? toUtcDate(asgn.effectiveTo) : null,
        notes: asgn.notes,
      },
    });
  }

  console.log(
    `Seed complete: ${PROCESSES.length} processes, ${BRANDS.length} brands, ${PODS.length} pods, ${EMPLOYEES.length} employees, ${BRAND_PROCESSES.length} brand-processes, ${ASSIGNMENTS.length} assignments.`,
  );
}

main()
  .catch((error) => {
    console.error("Failed to seed RosterIQ database:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
