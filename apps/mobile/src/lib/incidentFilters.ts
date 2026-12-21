import type { IncidentListItem, IncidentStatus } from '@/api/types';

export const FILTERS: { key: 'ALL' | IncidentStatus; label: string }[] = [
  { key: 'ALL', label: 'All' }, { key: 'SUBMITTED', label: 'Submitted' }, { key: 'ACKNOWLEDGED', label: 'Acknowledged' },
  { key: 'UNDER_INVESTIGATION', label: 'Investigating' }, { key: 'ACTION_IN_PROGRESS', label: 'In Progress' }, { key: 'RESOLVED', label: 'Resolved' },
];
export function filterIncidents(items: IncidentListItem[], key: 'ALL' | IncidentStatus) { return key === 'ALL' ? items : items.filter((i) => i.status === key); }
