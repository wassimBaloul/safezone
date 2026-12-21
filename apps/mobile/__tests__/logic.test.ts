import { alertHeadline, alertStage, locationCells, shouldVibrate } from '@/lib/emergency';
import { formatWhen, greeting, initials } from '@/lib/format';
import { filterIncidents } from '@/lib/incidentFilters';
import { incidentTitle, shortBreadcrumb, zoneDetail } from '@/lib/location';
import { lookFor } from '@/lib/notificationLook';
import { DEFAULT_PREFS, isVisible } from '@/lib/prefs';
import { assignedSiteLabel } from '@/lib/site';
import { CATEGORIES, SUGGESTED_SEVERITY } from '@/lib/categories';
import { badgeText, badgeTone } from '@/components/Badge';
import { buildDescription, scanErrorMessage } from '@/report/helpers';
import { breadcrumbFor, selectionForZone } from '@/report/tree';
import { toAttachment } from '@/report/attachments';
import { ApiError } from '@/api/client';
import { loginErrorMessage, loginSchema } from '@/lib/authUi';

const tree = [{ id: 'b1', name: 'Building A — Main Assembly', code: 'A', floors: [{ id: 'f2', level: 2, name: 'Floor 2 — Upper Production', departments: [{ id: 'd1', name: 'Production', zones: [{ id: 'z4', name: 'Zone 04 — Gas Manifold', code: 'Z4' }] }] }] }];

describe('formatting', () => {
  const now = new Date(2026, 2, 12, 13, 0);
  it('formats times like the design', () => {
    expect(formatWhen(new Date(2026, 2, 12, 10, 5).toISOString(), now)).toBe('Today, 10:05');
    expect(formatWhen(new Date(2026, 2, 11, 16, 40).toISOString(), now)).toBe('Yesterday, 16:40');
    expect(formatWhen(new Date(2026, 1, 2, 9, 7).toISOString(), now)).toBe('2 Feb, 09:07');
    expect(formatWhen('garbage', now)).toBe('');
  });
  it('greets by hour and builds initials', () => {
    expect(greeting(new Date(2026, 0, 1, 8))).toBe('Good morning,'); expect(greeting(new Date(2026, 0, 1, 14))).toBe('Good afternoon,'); expect(greeting(new Date(2026, 0, 1, 20))).toBe('Good evening,');
    expect(initials('Marcus Vance')).toBe('MV'); expect(initials('S. Patel')).toBe('SP'); expect(initials('Cher')).toBe('C');
  });
});

describe('locations', () => {
  const bc = 'Building A — Main Assembly • Floor 2 — Upper Production • Production • Zone 04 — Gas Manifold';
  it('shortens names for display', () => {
    expect(shortBreadcrumb(bc)).toBe('Building A • Floor 2 • Production • Zone 04');
    expect(zoneDetail(bc)).toBe('Gas Manifold');
    expect(incidentTitle('Gas Leak', bc)).toBe('Gas Leak — Gas Manifold');
  });
  it('resolves a full selection from a zone id (QR) and rebuilds the breadcrumb', () => {
    const sel = selectionForZone(tree, 'z4')!;
    expect(sel).toEqual({ buildingId: 'b1', floorId: 'f2', departmentId: 'd1', zoneId: 'z4' });
    expect(breadcrumbFor(tree, sel)).toBe(bc);
    expect(selectionForZone(tree, 'nope')).toBeNull();
    expect(breadcrumbFor(tree, { buildingId: 'b1', floorId: 'f2' })).toBeNull();
  });
  it('labels the assigned site', () => {
    expect(assignedSiteLabel({ department: { buildingName: 'Building A — Main Assembly', floorName: 'Floor 2 — Upper Production', name: 'Production' }, buildings: [] })).toBe('Building A • Floor 2 • Production');
    expect(assignedSiteLabel({ department: null, buildings: [{ name: 'Building B — Chemical Storage' }] })).toBe('Building B');
    expect(assignedSiteLabel({ department: null, buildings: [] })).toBe('No site assigned');
  });
});

describe('severity', () => {
  it('suggests per category exactly like the server (suggestion only)', () => {
    expect(SUGGESTED_SEVERITY).toEqual({ FIRE_SMOKE: 'CRITICAL', GAS_LEAK: 'CRITICAL', ELECTRICAL: 'HIGH', CHEMICAL_SPILL: 'HIGH', WORKPLACE_INJURY: 'HIGH', STRUCTURAL_DAMAGE: 'HIGH', MACHINE_MALFUNCTION: 'LOW', WATER_LEAKAGE: 'LOW', PHYSICAL_HAZARD: 'LOW', NEAR_MISS: 'LOW', OTHER: 'LOW' });
    expect(CATEGORIES).toHaveLength(11);
    expect(new Set(CATEGORIES.map((c) => c.key)).size).toBe(11);
  });
  it('badges always carry a text label, not just a colour', () => {
    expect(badgeText('CRITICAL', 'SUBMITTED')).toBe('CRITICAL • Submitted');
    expect(badgeText('LOW', 'ACTION_IN_PROGRESS')).toBe('LOW • Action in Progress');
    expect(badgeText('HIGH', 'RESOLVED')).toBe('Resolved');
    expect(badgeTone('LOW', 'RESOLVED').icon).toBe('check_circle');
  });
});

describe('emergency alert state', () => {
  it('derives the stage from REAL state', () => {
    expect(alertStage({ state: 'ACTIVE', acknowledgedByMe: false })).toBe(0);
    expect(alertStage({ state: 'ACKNOWLEDGED_BY_USERS', acknowledgedByMe: true })).toBe(1);
    expect(alertStage({ state: 'UPDATED', acknowledgedByMe: true })).toBe(2);
    expect(alertStage({ state: 'RESOLVED', acknowledgedByMe: true })).toBe(3);
  });
  it('vibrates only while open and unacknowledged', () => {
    expect(shouldVibrate({ state: 'ACTIVE', acknowledgedByMe: false })).toBe(true);
    expect(shouldVibrate({ state: 'ACTIVE', acknowledgedByMe: true })).toBe(false);
    expect(shouldVibrate({ state: 'RESOLVED', acknowledgedByMe: false })).toBe(false);
  });
  it('builds the headline and location grid', () => {
    expect(alertHeadline({ incident: { category: 'GAS_LEAK', categoryLabel: 'Gas Leak' } as any })).toBe('GAS LEAK DETECTED');
    expect(alertHeadline({ incident: { category: 'WORKPLACE_INJURY', categoryLabel: 'Workplace Injury' } as any })).toBe('WORKPLACE INJURY');
    expect(locationCells({ location: { building: 'Building A — Main Assembly', floor: 'Floor 2 — Upper Production', department: 'Production', zone: 'Zone 04 — Gas Manifold' } as any })).toEqual([['Building', 'Building A'], ['Floor', 'Floor 2'], ['Department', 'Production'], ['Zone', 'Zone 04']]);
  });
});

describe('notifications & preferences', () => {
  it('never lets a preference hide an emergency', () => {
    const off = { reportStatusUpdates: false, safetyAnnouncements: false };
    for (const t of ['EMERGENCY_ALERT', 'EMERGENCY_UPDATE', 'EMERGENCY_ALL_CLEAR', 'ADMIN_MESSAGE', 'INCIDENT_NEW']) expect(isVisible(t, off)).toBe(true);
    expect(isVisible('INCIDENT_STATUS', off)).toBe(false); expect(isVisible('ANNOUNCEMENT', off)).toBe(false);
    expect(isVisible('INCIDENT_STATUS', DEFAULT_PREFS)).toBe(true);
  });
  it('gives each notification type a distinct look; emergencies are solid red', () => {
    expect(lookFor('EMERGENCY_ALERT').bg).toBe('#D92D35'); expect(lookFor('EMERGENCY_ALL_CLEAR').label).toBe('ALL CLEAR');
    expect(lookFor('INCIDENT_STATUS').label).toBe('STATUS UPDATE');
  });
});

describe('reporting helpers', () => {
  it('merges description and notes', () => {
    expect(buildDescription('  Gas smell ', '')).toBe('Gas smell');
    expect(buildDescription('Gas smell', 'Valve V-14')).toBe('Gas smell\n\nAdditional notes: Valve V-14');
    expect(buildDescription('', '')).toBeUndefined();   // allowed only for CRITICAL (server enforces)
  });
  it('explains QR failures in plain language', () => {
    expect(scanErrorMessage(new ApiError(0, 'x'))).toMatch(/connection is needed/);
    expect(scanErrorMessage(new ApiError(404, 'x'))).toMatch(/not recognised/);
    expect(scanErrorMessage(new ApiError(403, 'x'))).toMatch(/not assigned/);
  });
  it('classifies attachments and enforces size limits before upload', () => {
    expect(toAttachment({ uri: 'file:///a.jpg', mimeType: 'image/jpeg', fileSize: 1000 })).toMatchObject({ ok: true, value: { kind: 'PHOTO' } });
    expect(toAttachment({ uri: 'file:///a.mp4', type: 'video', fileSize: 1000 })).toMatchObject({ ok: true, value: { kind: 'VIDEO', mime: 'video/mp4' } });
    expect(toAttachment({ uri: 'file:///big.jpg', mimeType: 'image/jpeg', fileSize: 13 * 1024 * 1024 })).toMatchObject({ ok: false });
    expect(toAttachment({ uri: 'file:///big.mp4', type: 'video', fileSize: 41 * 1024 * 1024 })).toMatchObject({ ok: false });
  });
  it('filters incidents by status', () => {
    const items = [{ status: 'SUBMITTED' }, { status: 'RESOLVED' }, { status: 'SUBMITTED' }] as any;
    expect(filterIncidents(items, 'ALL')).toHaveLength(3); expect(filterIncidents(items, 'SUBMITTED')).toHaveLength(2); expect(filterIncidents(items, 'REJECTED')).toHaveLength(0);
  });
});

describe('login helpers', () => {
  it('validates input', () => {
    expect(loginSchema.safeParse({ identifier: '  ', password: 'x' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: 'EMP-1', password: '' }).success).toBe(false);
    expect(loginSchema.safeParse({ identifier: ' EMP-1 ', password: 'x' })).toMatchObject({ success: true, data: { identifier: 'EMP-1' } });
  });
  it('maps errors without revealing which part was wrong', () => {
    expect(loginErrorMessage(new ApiError(401, 'x'))).toMatch(/Invalid credentials/);
    expect(loginErrorMessage(new ApiError(429, 'x'))).toMatch(/Too many attempts/);
    expect(loginErrorMessage(new ApiError(0, 'x'))).toMatch(/Cannot reach the server/);
    expect(loginErrorMessage(new Error('boom'))).toMatch(/Sign-in failed/);
  });
});
