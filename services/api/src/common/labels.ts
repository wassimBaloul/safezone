import { IncidentCategory, Severity } from '../generated/prisma/client';

export const CATEGORY_LABEL: Record<IncidentCategory, string> = {
  FIRE_SMOKE: 'Fire / Smoke', GAS_LEAK: 'Gas Leak', ELECTRICAL: 'Electrical Incident', MACHINE_MALFUNCTION: 'Machine Malfunction',
  WATER_LEAKAGE: 'Water Leakage', CHEMICAL_SPILL: 'Chemical Spill', WORKPLACE_INJURY: 'Workplace Injury', STRUCTURAL_DAMAGE: 'Structural Damage',
  PHYSICAL_HAZARD: 'Physical Hazard', NEAR_MISS: 'Near Miss', OTHER: 'Other',
};

/** A SUGGESTION only. The reporter may confirm or change it; the server never forces it. */
export const SUGGESTED_SEVERITY: Record<IncidentCategory, Severity> = {
  FIRE_SMOKE: 'CRITICAL', GAS_LEAK: 'CRITICAL',
  ELECTRICAL: 'HIGH', CHEMICAL_SPILL: 'HIGH', WORKPLACE_INJURY: 'HIGH', STRUCTURAL_DAMAGE: 'HIGH',
  MACHINE_MALFUNCTION: 'LOW', WATER_LEAKAGE: 'LOW', PHYSICAL_HAZARD: 'LOW', NEAR_MISS: 'LOW', OTHER: 'LOW',
};

export const incidentReference = (i: { refYear: number; refNumber: bigint | number }) =>
  `INC-${i.refYear}-${String(i.refNumber).padStart(4, '0')}`;
