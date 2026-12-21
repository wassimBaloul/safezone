import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import type { Severity } from '@/api/types';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Badge';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { StepHeader } from '@/components/StepHeader';
import { Text } from '@/components/Text';
import { categoryMeta, SUGGESTED_SEVERITY } from '@/lib/categories';
import { useDraft } from '@/report/draft';
import { colors, radius, spacing } from '@/theme/tokens';

const OPTIONS: { key: Severity; icon?: string; headline: string; body: string; bg: string; border: string; fg: 'onCriticalContainer' | 'onWarningContainer' | 'onInfoContainer' }[] = [
  { key: 'CRITICAL', icon: 'emergency', headline: 'Immediate danger requiring emergency notification', body: 'Broadcasts immediately to everyone assigned to the building without waiting for admin approval.', bg: colors.criticalContainer, border: colors.critical, fg: 'onCriticalContainer' },
  { key: 'HIGH', icon: 'warning', headline: 'Urgent incident requiring rapid intervention', body: 'Notifies administrators and safety managers with high-priority push alerts.', bg: colors.warningContainer, border: colors.warning, fg: 'onWarningContainer' },
  { key: 'LOW', headline: 'Routine incident without immediate danger', body: 'Notifies site administrators for scheduled inspection or maintenance.', bg: colors.infoContainer, border: colors.info, fg: 'onInfoContainer' },
];

export default function SelectSeverity() {
  const router = useRouter();
  const { draft, set } = useDraft();
  if (!draft.category) return <Redirect href="/report/category" />;
  const meta = categoryMeta(draft.category);
  const suggested = SUGGESTED_SEVERITY[draft.category];
  const chosen = draft.severity ?? suggested; // pre-selected, but the worker can change it freely

  return (
    <Screen header={<StepHeader step={2} title="Select Severity" />}>
      <Card style={{ gap: spacing.xs }}>
        <Text variant="label-sm" color="onSurfaceVariant">SELECTED CATEGORY</Text>
        <Text variant="title-lg">{meta.label}</Text>
        <Text variant="label-md" color="onInfoContainer">Recommended: {suggested}</Text>
      </Card>
      <Text variant="body-md" color="onSurfaceVariant">The recommendation is a suggestion. Choose what you actually see.</Text>
      <View style={{ gap: spacing.md }}>
        {OPTIONS.map((o) => {
          const on = chosen === o.key;
          return (
            <Card key={o.key} testID={`severity-${o.key}`} onPress={() => set({ severity: o.key })} accessibilityLabel={`${o.key}. ${o.headline}`}
              style={{ backgroundColor: o.bg, borderColor: o.border, borderWidth: on ? 3 : 1, gap: spacing.sm }}>
              <View style={styles.row}>
                <View style={styles.row}>
                  {o.icon ? <Icon name={o.icon} size={20} color={o.fg} /> : null}
                  <Text variant="title-lg" color={o.fg}>{o.key}</Text>
                </View>
                <View style={styles.row}>
                  {o.key === suggested ? <Chip label="System Recommended" bg={colors.surface} fg="onSurface" /> : null}
                  <Icon name={on ? 'check_circle' : 'add_circle'} size={22} color={on ? o.fg : 'onSurfaceVariant'} />
                </View>
              </View>
              <Text variant="title-md" color={o.fg}>{o.headline}</Text>
              <Text variant="body-md" color={o.fg}>{o.body}</Text>
            </Card>
          );
        })}
      </View>
      <Button label="Confirm Severity & Select Location" size="xl" testID="confirm-severity" onPress={() => { set({ severity: chosen }); router.push('/report/location'); }} />
    </Screen>
  );
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm } });
void radius;
