import type { IncidentCategory, Severity } from '@/api/types';
import { colors } from '@/theme/tokens';

export interface CategoryMeta { key: IncidentCategory; label: string; hint: string; icon: string; tone: 'critical' | 'warning' | 'info' }

/** Labels, hints and icons from the Stitch "Select Category" screen. */
export const CATEGORIES: CategoryMeta[] = [
  { key: 'FIRE_SMOKE', label: 'Fire / Smoke', hint: 'Flames, smoke, or burning odor', icon: 'local_fire_department', tone: 'critical' },
  { key: 'GAS_LEAK', label: 'Gas Leak', hint: 'Hissing pipe, gas odor, or sensor alarm', icon: 'air', tone: 'critical' },
  { key: 'ELECTRICAL', label: 'Electrical Incident', hint: 'Exposed wires, sparks, or panel fault', icon: 'bolt', tone: 'warning' },
  { key: 'MACHINE_MALFUNCTION', label: 'Machine Malfunction', hint: 'Equipment jam, fault, or guard issue', icon: 'precision_manufacturing', tone: 'info' },
  { key: 'WATER_LEAKAGE', label: 'Water Leakage', hint: 'Burst pipe, roof leak, or wet floor', icon: 'water_drop', tone: 'info' },
  { key: 'CHEMICAL_SPILL', label: 'Chemical Spill', hint: 'Hazardous liquid or container rupture', icon: 'science', tone: 'critical' },
  { key: 'WORKPLACE_INJURY', label: 'Workplace Injury', hint: 'Cut, burn, fall, or medical need', icon: 'personal_injury', tone: 'warning' },
  { key: 'STRUCTURAL_DAMAGE', label: 'Structural Damage', hint: 'Cracked wall, racking, or ceiling issue', icon: 'domain_disabled', tone: 'warning' },
  { key: 'PHYSICAL_HAZARD', label: 'Physical Hazard', hint: 'Blocked exit, trip hazard, or falling object', icon: 'warning', tone: 'warning' },
  { key: 'NEAR_MISS', label: 'Near Miss', hint: 'Unsafe event with no injury or damage', icon: 'visibility', tone: 'info' },
  { key: 'OTHER', label: 'Other', hint: 'Any other safety concern', icon: 'more_horiz', tone: 'info' },
];
export const categoryMeta = (k: IncidentCategory) => CATEGORIES.find((c) => c.key === k)!;
export const toneColors = {
  critical: { bg: colors.criticalContainer, fg: 'onCriticalContainer' as const },
  warning: { bg: colors.warningContainer, fg: 'onWarningContainer' as const },
  info: { bg: colors.infoContainer, fg: 'onInfoContainer' as const },
};

/** Mirror of the server's suggestion table (works offline). The server stores both the suggestion and the final choice. */
export const SUGGESTED_SEVERITY: Record<IncidentCategory, Severity> = {
  FIRE_SMOKE: 'CRITICAL', GAS_LEAK: 'CRITICAL', ELECTRICAL: 'HIGH', CHEMICAL_SPILL: 'HIGH', WORKPLACE_INJURY: 'HIGH', STRUCTURAL_DAMAGE: 'HIGH',
  MACHINE_MALFUNCTION: 'LOW', WATER_LEAKAGE: 'LOW', PHYSICAL_HAZARD: 'LOW', NEAR_MISS: 'LOW', OTHER: 'LOW',
};
