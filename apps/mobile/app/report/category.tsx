import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { StepHeader } from '@/components/StepHeader';
import { Text } from '@/components/Text';
import { CATEGORIES, toneColors } from '@/lib/categories';
import { useDraft } from '@/report/draft';
import { colors, radius, spacing } from '@/theme/tokens';

export default function SelectCategory() {
  const router = useRouter();
  const { draft, set } = useDraft();
  return (
    <Screen header={<StepHeader step={1} title="Select Category" onBack={() => router.back()} />}>
      <Text variant="body-md" color="onSurfaceVariant">Tap the incident type that best matches what you see.</Text>
      <View style={{ gap: spacing.md }}>
        {CATEGORIES.map((c) => {
          const t = toneColors[c.tone];
          return (
            <Card key={c.key} testID={`category-${c.key}`} accessibilityLabel={`${c.label}. ${c.hint}`}
              onPress={() => { set({ category: c.key, severity: draft.category === c.key ? draft.severity : undefined }); router.push('/report/severity'); }}
              style={[styles.row, draft.category === c.key && { borderColor: colors.primary, borderWidth: 2 }]}>
              <View style={styles.left}>
                <View style={[styles.icon, { backgroundColor: t.bg }]}><Icon name={c.icon} size={24} color={t.fg} /></View>
                <View style={{ flexShrink: 1 }}><Text variant="title-md">{c.label}</Text><Text variant="body-md" color="onSurfaceVariant">{c.hint}</Text></View>
              </View>
              <Icon name="chevron_right" size={20} color="onSurfaceVariant" />
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexShrink: 1 },
  icon: { width: 44, height: 44, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
void Pressable;
