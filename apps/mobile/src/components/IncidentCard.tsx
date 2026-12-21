import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { IncidentListItem } from '@/api/types';
import { formatWhen } from '@/lib/format';
import { incidentTitle, shortBreadcrumb } from '@/lib/location';
import { colors, spacing } from '@/theme/tokens';
import { SeverityBadge } from './Badge';
import { Card } from './Card';
import { Text } from './Text';

export function IncidentCard({ item, onPress }: { item: IncidentListItem; onPress?: () => void }) {
  return (
    <Card onPress={onPress} style={{ gap: spacing.sm }} testID={`incident-${item.reference}`} accessibilityLabel={`${item.reference} ${item.categoryLabel}`}>
      <View style={styles.row}>
        <Text variant="mono-md" color="onSurfaceVariant">{item.reference}</Text>
        <SeverityBadge severity={item.severity} status={item.status} />
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text variant="title-md">{incidentTitle(item.categoryLabel, item.location.breadcrumb)}</Text>
        <Text variant="body-md" color="onSurfaceVariant">{shortBreadcrumb(item.location.breadcrumb)}</Text>
      </View>
      <View style={styles.footer}>
        <Text variant="label-sm" color="onSurfaceVariant" tabular>{formatWhen(item.createdAt)}</Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  footer: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.outlineVariant },
});
