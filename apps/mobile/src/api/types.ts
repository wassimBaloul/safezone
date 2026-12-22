export type RoleKey = 'WORKER' | 'SUPERVISOR' | 'SAFETY_MANAGER' | 'ADMIN';
export type Severity = 'LOW' | 'HIGH' | 'CRITICAL';
export type IncidentStatus = 'SUBMITTED' | 'ACKNOWLEDGED' | 'UNDER_INVESTIGATION' | 'ACTION_IN_PROGRESS' | 'RESOLVED' | 'REJECTED';
export type IncidentCategory = 'FIRE_SMOKE' | 'GAS_LEAK' | 'ELECTRICAL' | 'MACHINE_MALFUNCTION' | 'WATER_LEAKAGE' | 'CHEMICAL_SPILL' | 'WORKPLACE_INJURY' | 'STRUCTURAL_DAMAGE' | 'PHYSICAL_HAZARD' | 'NEAR_MISS' | 'OTHER';

export interface User {
  id: string; organizationId: string; employeeCode: string; email: string; fullName: string;
  role: RoleKey; allBuildings: boolean; locale: string; permissions: string[];
  buildingIds: string[]; buildings: { id: string; name: string; code: string }[];
  department: { id: string; name: string; floorName: string; buildingName: string } | null;
  organization: { id: string; name: string; emergencyOfflineProcedure: string | null };
}
export interface Tokens { accessToken: string; refreshToken: string; expiresIn: string }

export interface IncidentListItem {
  id: string; reference: string; category: IncidentCategory; categoryLabel: string; severity: Severity; suggestedSeverity: Severity;
  status: IncidentStatus; description: string | null; createdAt: string;
  reporter: { id: string; fullName: string; employeeCode: string };
  location: { buildingId: string; floorId: string; departmentId: string; zoneId: string; breadcrumb: string };
}
export interface Paged<T> { total: number; open: number; page: number; pageSize: number; items: T[] }

export interface EmergencySummary {
  id: string; state: 'CREATED' | 'DISPATCHING' | 'ACTIVE' | 'ACKNOWLEDGED_BY_USERS' | 'UPDATED' | 'RESOLVED';
  version: number; instructions: string; startedAt: string; resolvedAt: string | null; allClearMessage: string | null;
  incident: { id: string; reference: string; category: IncidentCategory; categoryLabel: string; severity: Severity };
  location: { building: string; floor: string; department: string; zone: string; buildingId: string; breadcrumb: string };
  acknowledgedByMe?: boolean; acknowledgedAt?: string | null; targetedCount?: number;
}

export interface NotificationItem {
  id: string; type: 'INCIDENT_NEW' | 'INCIDENT_STATUS' | 'EMERGENCY_ALERT' | 'EMERGENCY_UPDATE' | 'EMERGENCY_ALL_CLEAR' | 'ADMIN_MESSAGE' | 'ANNOUNCEMENT';
  title: string; body: string; data: Record<string, unknown>; incidentId: string | null; emergencyEventId: string | null; readAt: string | null; createdAt: string;
}

export interface TreeZone { id: string; name: string; code: string }
export interface TreeDepartment { id: string; name: string; zones: TreeZone[] }
export interface TreeFloor { id: string; level: number; name: string; departments: TreeDepartment[] }
export interface TreeBuilding { id: string; name: string; code: string; floors: TreeFloor[] }

export interface CreatedIncident {
  id: string; reference: string; category: IncidentCategory; categoryLabel: string; severity: Severity; status: IncidentStatus; createdAt: string;
  location: { breadcrumb: string; buildingId: string }; emergency: { id: string; state: string } | null;
}

export interface IncidentDetail extends IncidentListItem {
  history: { id: string; previousStatus: IncidentStatus | null; newStatus: IncidentStatus; comment: string | null; createdAt: string; changedByName: string }[];
  notes: { id: string; body: string; isCorrectiveAction: boolean; createdAt: string; authorName: string }[];
  attachments: { id: string; kind: 'PHOTO' | 'VIDEO' | 'OTHER'; mimeType: string; sizeBytes: number; originalName: string | null }[];
  teams: { id: string; name: string }[];
  emergency: { id: string; state: string } | null;
  resolutionDetails: string | null;
}
export interface ResponseTeam { id: string; name: string }
