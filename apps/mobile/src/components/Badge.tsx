import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ColorToken, colors, radius, spacing } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

export type Severity = 'LOW' | 'HIGH' | 'CRITICAL';
export type IncidentStatus = 'SUBMITTED' | 'ACKNOWLEDGED' | 'UNDER_INVESTIGATION' | 'ACTION_IN_PROGRESS' | 'RESOLVED' | 'REJECTED';

export const STATUS_LABEL: Record<IncidentStatus, string> = {
  SUBMITTED: 'Submitted', ACKNOWLEDGED: 'Acknowledged', UNDER_INVESTIGATION: 'Under Investigation',
  ACTION_IN_PROGRESS: 'Action in Progress', RESOLVED: 'Resolved', REJECTED: 'Rejected',
};

interface Tone { bg: string; fg: ColorToken; icon?: string }
/** Color is always paired with a text label (and an icon where the design has one). */
export function badgeTone(severity: Severity, status?: IncidentStatus): Tone {
  if (status === 'RESOLVED') return { bg: colors.successContainer, fg: 'onSuccessContainer', icon: 'check_circle' };
  if (status === 'REJECTED') return { bg: colors.surfaceContainer, fg: 'onSurfaceVariant', icon: 'cancel' };
  if (severity === 'CRITICAL') return { bg: colors.critical, fg: 'onCritical' }; // solid red, as in the My Reports design
  if (severity === 'HIGH') return { bg: colors.warningContainer, fg: 'onWarningContainer', icon: 'warning' };
  return { bg: colors.infoContainer, fg: 'onInfoContainer' };
}
export function badgeText(severity: Severity, status?: IncidentStatus): string {
  if (status === 'RESOLVED' || status === 'REJECTED') return STATUS_LABEL[status];
  return status ? `${severity} • ${STATUS_LABEL[status]}` : severity;
}

export function SeverityBadge({ severity, status }: { severity: Severity; status?: IncidentStatus }) {
  const t = badgeTone(severity, status);
  return (
    <View style={[styles.badge, { backgroundColor: t.bg }]} accessibilityLabel={badgeText(severity, status)}>
      {t.icon ? <Icon name={t.icon} size={14} color={t.fg} /> : null}
      <Text variant="label-sm" color={t.fg}>{badgeText(severity, status)}</Text>
    </View>
  );
}

export function Chip({ label, icon, bg = colors.primaryContainer, fg = 'onPrimaryContainer' }: { label: string; icon?: string; bg?: string; fg?: ColorToken }) {
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      {icon ? <Icon name={icon} size={14} color={fg} /> : null}
      <Text variant="label-sm" color={fg}>{label}</Text>
    </View>
  );
}

export function CountBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.count} accessibilityLabel={`${count} unread`}>
      <Text variant="label-sm" color="onCritical" tabular>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.sm, alignSelf: 'flex-start' },
  count: { minWidth: 20, height: 20, paddingHorizontal: spacing.xs, borderRadius: radius.full, backgroundColor: colors.critical, alignItems: 'center', justifyContent: 'center' },
});
