import React, { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, spacing, touch } from '@/theme/tokens';
import { Icon } from './Icon';
import { Text } from './Text';

export interface Option { value: string; label: string }

/** Replacement for the design's HTML <select>: a full-width field that opens a bottom list (gloves-friendly rows). */
export function SelectField({ label, value, options, onChange, placeholder = 'Select', disabled, testID }: { label: string; value?: string; options: Option[]; onChange: (v: string) => void; placeholder?: string; disabled?: boolean; testID?: string }) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const current = options.find((o) => o.value === value);
  return (
    <View style={{ gap: spacing.xs }}>
      <Text variant="label-md">{label}</Text>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${current?.label ?? placeholder}`} accessibilityState={{ disabled: !!disabled }}
        disabled={disabled} onPress={() => setOpen(true)} style={[styles.field, disabled && { opacity: 0.5 }]}>
        <Text variant="body-md" color={current ? 'onSurface' : 'outline'} style={{ flex: 1 }} numberOfLines={1}>{current?.label ?? placeholder}</Text>
        <Icon name="expand_more" size={22} color="onSurfaceVariant" />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.sheetHead}><Text variant="title-lg">{label}</Text><Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => setOpen(false)} hitSlop={10}><Icon name="close" size={22} /></Pressable></View>
          <FlatList data={options} keyExtractor={(o) => o.value} ListEmptyComponent={<Text variant="body-md" color="onSurfaceVariant" style={{ padding: spacing.lg }}>Nothing to choose from.</Text>}
            renderItem={({ item }) => (
              <Pressable accessibilityRole="button" testID={`option-${item.value}`} onPress={() => { onChange(item.value); setOpen(false); }} style={styles.row}>
                <Text variant="body-lg" style={{ flex: 1 }}>{item.label}</Text>
                {item.value === value ? <Icon name="check" size={20} color="primary" /> : null}
              </Pressable>
            )} />
        </View>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  field: { minHeight: touch.min, paddingHorizontal: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  backdrop: { flex: 1, backgroundColor: 'rgba(23,43,58,0.45)' },
  sheet: { maxHeight: '70%', backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.outlineVariant },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.surfaceContainer },
});
