import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { api } from '@/api/client';
import type { EmergencySummary } from '@/api/types';
import { homeFor, useAuth } from '@/auth/AuthProvider';
import { SeverityBadge, STATUS_LABEL } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { useApi } from '@/hooks/useApi';
import { formatWhen } from '@/lib/format';
import { shortBreadcrumb, shortName } from '@/lib/location';
import { useDraft } from '@/report/draft';
import { colors, radius, spacing } from '@/theme/tokens';

export default function Submitted() {
  const router = useRouter();
  const { user } = useAuth();
  const { result, setResult } = useDraft();
  const emergencyId = result?.status === 'sent' ? result.incident.emergency?.id : undefined;
  const emergency = useApi(() => (emergencyId ? api.get<EmergencySummary>(`/emergencies/${emergencyId}`) : Promise.resolve(null)), [emergencyId]);
  if (!result || !user) return <Redirect href="/" />;
  const home = () => { setResult(null); router.replace(homeFor(user.role)); };

  if (result.status === 'queued') {
    const offlineProcedure = user.organization.emergencyOfflineProcedure;
    return (
      <Screen>
        <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
          <View style={[styles.circle, { backgroundColor: colors.warningContainer }]}><Icon name="cloud_off" size={40} color="onWarningContainer" /></View>
          <Text variant="display-lg-mobile" style={{ textAlign: 'center' }} testID="queued-title">Saved on this device</Text>
          <Text variant="body-lg" color="onSurfaceVariant" style={{ textAlign: 'center' }}>There is no connection, so this report has <Text variant="body-lg" style={{ fontFamily: 'Inter_600SemiBold' }}>NOT been sent</Text>. It will be sent automatically when you are back online.</Text>
        </View>
        {result.severity === 'CRITICAL' ? (
          <Card tone="critical" style={{ gap: spacing.sm }} testID="offline-critical">
            <View style={styles.inline}><Icon name="emergency" size={22} color="onCriticalContainer" /><Text variant="title-md" color="onCriticalContainer">NO ALERT HAS BEEN SENT</Text></View>
            <Text variant="body-md" color="onCriticalContainer">Nobody has been notified yet. Raise the alarm yourself now.</Text>
            <Text variant="body-lg" color="onCriticalContainer" testID="offline-procedure">{offlineProcedure ?? 'Alert people nearby, activate the nearest alarm and move to your assembly point. Call your site safety contact.'}</Text>
          </Card>
        ) : null}
        <Card style={{ gap: spacing.xs }}><Text variant="label-sm" color="onSurfaceVariant">{result.label}</Text><Text variant="body-md">{shortBreadcrumb(result.breadcrumb)}</Text></Card>
        <Button label="Return to Home" variant="secondary" size="xl" onPress={home} testID="return-home" />
      </Screen>
    );
  }

  const i = result.incident;
  const em = emergency.data;
  const building = shortName(i.location.breadcrumb.split(' • ')[0]);
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.xl }}>
        <View style={[styles.circle, { backgroundColor: colors.successContainer }]}><Icon name="check_circle" size={44} color="success" /></View>
        <Text variant="display-lg-mobile" style={{ textAlign: 'center' }}>Report Submitted</Text>
        <Text variant="body-lg" color="onSurfaceVariant" style={{ textAlign: 'center' }}>Your incident has been logged and routed according to site safety rules.</Text>
      </View>
      <Card radiusSize="lg" style={{ gap: spacing.md }} testID="submitted-card">
        <Text variant="headline-md" style={{ fontFamily: 'SourceCodePro_600SemiBold' }} testID="reference">{i.reference}</Text>
        {([['Category', <Text key="c" variant="label-md">{i.categoryLabel}</Text>], ['Severity', <SeverityBadge key="s" severity={i.severity} />], ['Location', <Text key="l" variant="label-md" style={{ flexShrink: 1, textAlign: 'right' }}>{shortBreadcrumb(i.location.breadcrumb)}</Text>],
          ['Submitted', <Text key="t" variant="label-md" tabular>{formatWhen(i.createdAt)}</Text>], ['Status', <Text key="st" variant="label-md">{STATUS_LABEL[i.status]}</Text>]] as const).map(([k, v]) => (
          <View key={k} style={styles.line}><Text variant="label-md" color="onSurfaceVariant">{k}</Text>{v}</View>
        ))}
      </Card>

      {i.emergency ? (
        <Card tone="critical" style={{ gap: spacing.xs, flexDirection: 'row', alignItems: 'flex-start' }} testID="broadcast-card">
          <Icon name="campaign" size={24} color="onCriticalContainer" />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <Text variant="title-md" color="onCriticalContainer">{building} emergency broadcast created</Text>
            <Text variant="body-md" color="onCriticalContainer">
              {em?.targetedCount != null ? `${em.targetedCount} people assigned to ${building} are being alerted. ` : `Alerts are being sent to the people assigned to ${building}. `}
              Delivery and acknowledgments are tracked by Safety; an alert is not guaranteed to reach every device.
            </Text>
          </View>
        </Card>
      ) : null}
      {result.pendingAttachments > 0 ? <Text variant="label-sm" color="onSurfaceVariant">{result.pendingAttachments} attachment(s) will upload when you are back online.</Text> : null}

      {i.emergency ? <Button label="View Live Emergency Alert" variant="critical" size="xl" onPress={() => router.push(`/emergency/${i.emergency!.id}`)} testID="view-alert" /> : null}
      <Button label={user.role === 'WORKER' ? 'Return to Worker Home' : 'Return to Home'} variant="secondary" size="xl" onPress={home} testID="return-home" />
    </Screen>
  );
}
const styles = StyleSheet.create({
  circle: { width: 80, height: 80, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  inline: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
