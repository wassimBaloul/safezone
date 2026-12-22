import type { EmergencySummary, User } from '@/api/types';

export const workerUser: User = {
  id: 'u1', organizationId: 'o1', employeeCode: 'EMP-4092', email: 'm.vance@plantnorth.com', fullName: 'Marcus Vance', role: 'WORKER', allBuildings: false, locale: 'en',
  permissions: ['incident:create', 'incident:read:own', 'emergency:acknowledge'], buildingIds: ['b1'], buildings: [{ id: 'b1', name: 'Building A — Main Assembly', code: 'A' }],
  department: { id: 'd1', name: 'Production', floorName: 'Floor 2 — Upper Production', buildingName: 'Building A — Main Assembly' },
  organization: { id: 'o1', name: 'Plant North', emergencyOfflineProcedure: 'Sound the local alarm, evacuate to Assembly Point North and call the Safety Office on radio channel 1.' },
};
export const managerUser: User = { ...workerUser, id: 'u9', role: 'SAFETY_MANAGER', fullName: 'Elena Rostova', allBuildings: true, permissions: ['incident:read:all', 'analytics:view', 'emergency:view'] };

export const emergency = (over: Partial<EmergencySummary> = {}): EmergencySummary => ({
  id: 'em1', state: 'ACTIVE', version: 1, instructions: 'Evacuate via the north stairwell. Do not use elevators.', startedAt: new Date(2026, 2, 12, 12, 18).toISOString(), resolvedAt: null, allClearMessage: null,
  incident: { id: 'inc1', reference: 'INC-2026-0419', category: 'GAS_LEAK', categoryLabel: 'Gas Leak', severity: 'CRITICAL' },
  location: { building: 'Building A — Main Assembly', floor: 'Floor 2 — Upper Production', department: 'Production', zone: 'Zone 04 — Gas Manifold', buildingId: 'b1', breadcrumb: 'Building A — Main Assembly • Floor 2 — Upper Production • Production • Zone 04 — Gas Manifold' },
  acknowledgedByMe: false, acknowledgedAt: null, targetedCount: 6, ...over,
});

import type { IncidentDetail } from '@/api/types';
export const incidentDetail = (over: Partial<IncidentDetail> = {}): IncidentDetail => ({
  id: 'inc1', reference: 'INC-2026-0419', category: 'GAS_LEAK', categoryLabel: 'Gas Leak', severity: 'CRITICAL', suggestedSeverity: 'CRITICAL', status: 'SUBMITTED',
  description: 'Strong gas odor near valve manifold V-14.', createdAt: new Date(2026, 2, 12, 12, 18).toISOString(),
  reporter: { id: 'u1', fullName: 'Marcus Vance', employeeCode: 'EMP-4092' },
  location: { buildingId: 'b1', floorId: 'f2', departmentId: 'd1', zoneId: 'z4', breadcrumb: 'Building A — Main Assembly • Floor 2 — Upper Production • Production • Zone 04 — Gas Manifold' },
  history: [{ id: 'h1', previousStatus: null, newStatus: 'SUBMITTED', comment: 'Submitted as CRITICAL', createdAt: new Date(2026, 2, 12, 12, 18).toISOString(), changedByName: 'Marcus Vance' }],
  notes: [], attachments: [], teams: [], emergency: { id: 'em1', state: 'ACTIVE' }, resolutionDetails: null, ...over,
});
export const trackingFixture = () => ({
  targeted: 6, acknowledged: 2, delivery: { delivered: 1, sent: 2, pending: 0, failed: 1, noDevice: 2 },
  people: [
    { userId: 'a', fullName: 'Marcus Vance', employeeCode: 'EMP-4092', delivery: 'DELIVERED', acknowledgedAt: new Date(2026, 2, 12, 12, 19).toISOString() },
    { userId: 'b', fullName: 'Lena Fischer', employeeCode: 'EMP-4093', delivery: 'SENT', acknowledgedAt: new Date(2026, 2, 12, 12, 20).toISOString() },
    { userId: 'c', fullName: 'Tomas Novak', employeeCode: 'EMP-4094', delivery: 'NO_DEVICE', acknowledgedAt: null },
    { userId: 'd', fullName: 'Priya Raman', employeeCode: 'EMP-2181', delivery: 'SENT', acknowledgedAt: null },
    { userId: 'e', fullName: 'Elena Rostova', employeeCode: 'EMP-1024', delivery: 'FAILED', acknowledgedAt: null },
    { userId: 'f', fullName: 'Site Owner', employeeCode: 'EMP-1001', delivery: 'DELIVERED', acknowledgedAt: null },
  ],
});
