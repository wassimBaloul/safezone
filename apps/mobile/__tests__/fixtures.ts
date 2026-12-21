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
