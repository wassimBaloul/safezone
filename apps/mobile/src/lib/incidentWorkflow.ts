import type { IncidentStatus } from '@/api/types';

/** Mirror of the server's transition table (services/api incidents.service.ts). The server remains the authority. */
export const TRANSITIONS: Record<IncidentStatus, IncidentStatus[]> = {
  SUBMITTED: ['ACKNOWLEDGED', 'REJECTED'],
  ACKNOWLEDGED: ['UNDER_INVESTIGATION', 'ACTION_IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  UNDER_INVESTIGATION: ['ACTION_IN_PROGRESS', 'RESOLVED', 'REJECTED'],
  ACTION_IN_PROGRESS: ['UNDER_INVESTIGATION', 'RESOLVED'],
  RESOLVED: [], REJECTED: [],
};

export interface Actions { acknowledge: boolean; statusOptions: IncidentStatus[]; resolve: boolean; reject: boolean; assign: boolean; note: boolean; any: boolean }

/** Which management buttons to SHOW. Hiding is a convenience; every action is re-authorized by the API. */
export function actionsFor(status: IncidentStatus, can: (permission: string) => boolean): Actions {
  const open = TRANSITIONS[status].length > 0;
  const next = TRANSITIONS[status];
  const acknowledge = can('incident:acknowledge') && next.includes('ACKNOWLEDGED');
  const statusOptions = can('incident:update_status')
    ? next.filter((s) => s !== 'RESOLVED' && s !== 'REJECTED' && (s !== 'ACKNOWLEDGED' || !acknowledge)) : [];
  const resolver = can('incident:update_status') && can('incident:resolve');
  const a: Actions = {
    acknowledge, statusOptions, resolve: resolver && next.includes('RESOLVED'), reject: resolver && next.includes('REJECTED'),
    assign: open && can('incident:assign'), note: can('incident:note'), any: false,
  };
  a.any = a.acknowledge || a.statusOptions.length > 0 || a.resolve || a.reject || a.assign || a.note;
  return a;
}
