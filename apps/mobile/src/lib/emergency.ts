import type { EmergencySummary } from '@/api/types';
import { shortName } from './location';

export type AlertStage = 0 | 1 | 2 | 3;
export const STAGES = ['New', "Ack'd", 'Updated', 'All-Clear'] as const;

/** The design's New / Ack'd / Updated / All-Clear control, driven by REAL state instead of a demo switcher. */
export function alertStage(e: Pick<EmergencySummary, 'state' | 'acknowledgedByMe'>): AlertStage {
  if (e.state === 'RESOLVED') return 3;
  if (e.state === 'UPDATED') return 2;
  return e.acknowledgedByMe ? 1 : 0;
}

export function alertHeadline(e: Pick<EmergencySummary, 'incident'>): string {
  const base = e.incident.categoryLabel.toUpperCase();
  return e.incident.category === 'GAS_LEAK' || e.incident.category === 'FIRE_SMOKE' ? `${base} DETECTED` : base;
}

export const locationCells = (e: Pick<EmergencySummary, 'location'>) => [
  ['Building', shortName(e.location.building)], ['Floor', shortName(e.location.floor)],
  ['Department', e.location.department], ['Zone', shortName(e.location.zone)],
] as const;

/** Vibration only while an alert is open AND not yet acknowledged; stops the moment the user acknowledges or it is cleared. */
export const shouldVibrate = (e: Pick<EmergencySummary, 'state' | 'acknowledgedByMe'>) => e.state !== 'RESOLVED' && !e.acknowledgedByMe;
