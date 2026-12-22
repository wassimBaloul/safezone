import { actionsFor } from '@/lib/incidentWorkflow';
import { summarize } from '@/lib/tracking';
import { alertTarget } from '@/realtime/RealtimeProvider';
import { trackingFixture } from './fixtures';

const can = (...p: string[]) => (x: string) => p.includes(x);
const MANAGER = ['incident:acknowledge', 'incident:assign', 'incident:update_status', 'incident:note', 'incident:resolve'];

describe('incident actions shown to the user', () => {
  it('a worker has no management actions', () => expect(actionsFor('SUBMITTED', can('incident:create')).any).toBe(false));
  it('a supervisor can acknowledge and note but not change status, assign, or resolve', () => {
    const a = actionsFor('SUBMITTED', can('incident:acknowledge', 'incident:note'));
    expect(a).toMatchObject({ acknowledge: true, note: true, assign: false, resolve: false, reject: false, statusOptions: [] });
  });
  it('a manager gets the right set at each stage', () => {
    expect(actionsFor('SUBMITTED', can(...MANAGER))).toMatchObject({ acknowledge: true, reject: true, resolve: false, statusOptions: [] });
    const ack = actionsFor('ACKNOWLEDGED', can(...MANAGER));
    expect(ack).toMatchObject({ acknowledge: false, resolve: true, reject: true });
    expect(ack.statusOptions).toEqual(['UNDER_INVESTIGATION', 'ACTION_IN_PROGRESS']);
    const inProgress = actionsFor('ACTION_IN_PROGRESS', can(...MANAGER));
    expect(inProgress.reject).toBe(false); expect(inProgress.statusOptions).toEqual(['UNDER_INVESTIGATION']);
  });
  it('closed incidents offer no workflow actions (notes only)', () => {
    for (const s of ['RESOLVED', 'REJECTED'] as const) expect(actionsFor(s, can(...MANAGER))).toMatchObject({ acknowledge: false, resolve: false, reject: false, assign: false, statusOptions: [], note: true });
  });
  it('resolving needs BOTH update_status and resolve, like the server', () => {
    expect(actionsFor('ACKNOWLEDGED', can('incident:resolve')).resolve).toBe(false);
    expect(actionsFor('ACKNOWLEDGED', can('incident:update_status')).resolve).toBe(false);
  });
});

describe('emergency tracking summary', () => {
  it('keeps delivered / sent / unreachable apart and lists who must be contacted another way', () => {
    const s = summarize(trackingFixture() as any);
    expect(s.notAcknowledged).toBe(4);
    expect(s.unreachable).toBe(3);
    expect(s.deliveryLine).toBe('1 confirmed • 2 sent • 0 sending • 3 unreachable');
    expect(s.followUp.map((p) => p.employeeCode).sort()).toEqual(['EMP-1024', 'EMP-4094']);   // unreachable AND not acknowledged
  });
});

describe('when a realtime event opens the alert screen', () => {
  it('opens it for a new or updated emergency', () => {
    expect(alertTarget('emergency.created', { emergencyId: 'e1' }, '/(worker)/home')).toBe('/emergency/e1');
    expect(alertTarget('emergency.updated', { emergencyId: 'e1' }, '/alerts')).toBe('/emergency/e1');
  });
  it('does not interrupt: already there, in the console, filing a report, or for other events', () => {
    expect(alertTarget('emergency.created', { emergencyId: 'e1' }, '/emergency/e1')).toBeNull();
    expect(alertTarget('emergency.updated', { emergencyId: 'e1' }, '/emergency/console/e1')).toBeNull();
    expect(alertTarget('emergency.created', { emergencyId: 'e1' }, '/report/details')).toBeNull();
    expect(alertTarget('emergency.resolved', { emergencyId: 'e1' }, '/')).toBeNull();
    expect(alertTarget('incident.created', { incidentId: 'i1' }, '/')).toBeNull();
    expect(alertTarget('emergency.created', {}, '/')).toBeNull();
  });
});
