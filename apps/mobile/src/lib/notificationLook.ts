import type { NotificationItem } from '@/api/types';
import { ColorToken, colors } from '@/theme/tokens';

export interface Look { icon: string; label: string; bg: string; fg: ColorToken; accent: ColorToken }
export function lookFor(type: NotificationItem['type']): Look {
  switch (type) {
    case 'EMERGENCY_ALERT': case 'EMERGENCY_UPDATE': return { icon: 'emergency', label: type === 'EMERGENCY_ALERT' ? 'CRITICAL EMERGENCY ALERT' : 'EMERGENCY UPDATE', bg: colors.critical, fg: 'onCritical', accent: 'onCritical' };
    case 'EMERGENCY_ALL_CLEAR': return { icon: 'check_circle', label: 'ALL CLEAR', bg: colors.successContainer, fg: 'onSuccessContainer', accent: 'onSuccessContainer' };
    case 'INCIDENT_STATUS': return { icon: 'engineering', label: 'STATUS UPDATE', bg: colors.infoContainer, fg: 'onInfoContainer', accent: 'onInfoContainer' };
    case 'INCIDENT_NEW': return { icon: 'report', label: 'NEW INCIDENT', bg: colors.infoContainer, fg: 'onInfoContainer', accent: 'onInfoContainer' };
    case 'ADMIN_MESSAGE': return { icon: 'chat', label: 'ADMIN MESSAGE', bg: colors.primaryContainer, fg: 'onPrimaryContainer', accent: 'onPrimaryContainer' };
    default: return { icon: 'campaign', label: 'ANNOUNCEMENT', bg: colors.warningContainer, fg: 'onWarningContainer', accent: 'onWarningContainer' };
  }
}
