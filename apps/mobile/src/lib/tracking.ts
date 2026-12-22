export interface Person { userId: string; fullName: string; employeeCode: string; delivery: 'DELIVERED' | 'SENT' | 'PENDING' | 'FAILED' | 'NO_DEVICE'; acknowledgedAt: string | null }
export interface Tracking { targeted: number; acknowledged: number; delivery: { delivered: number; sent: number; pending: number; failed: number; noDevice: number }; people: Person[] }

/** Plain-language delivery status. "Sent" means the push provider accepted it: it does NOT mean the person has seen it. */
export const DELIVERY_LABEL: Record<Person['delivery'], string> = { DELIVERED: 'Confirmed delivered', SENT: 'Sent', PENDING: 'Sending…', FAILED: 'Failed', NO_DEVICE: 'No device registered' };
export const isUnreachable = (p: Person) => p.delivery === 'FAILED' || p.delivery === 'NO_DEVICE';

export function summarize(t: Tracking) {
  const unreachable = t.delivery.failed + t.delivery.noDevice;
  return {
    notAcknowledged: t.targeted - t.acknowledged,
    unreachable,
    deliveryLine: `${t.delivery.delivered} confirmed • ${t.delivery.sent} sent • ${t.delivery.pending} sending • ${unreachable} unreachable`,
    followUp: t.people.filter((p) => !p.acknowledgedAt && isUnreachable(p)),   // people Safety must contact another way
  };
}
