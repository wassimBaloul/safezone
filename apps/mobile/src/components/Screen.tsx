import React from 'react';
import { ScrollView, StyleSheet, View, RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, spacing } from '@/theme/tokens';

/** Standard page: canvas background, 16px margins, 16px vertical rhythm. */
export function Screen({ children, header, refreshing, onRefresh, padBottom = 24 }: { children: React.ReactNode; header?: React.ReactNode; refreshing?: boolean; onRefresh?: () => void; padBottom?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: header ? 0 : insets.top }]}>
      {header}
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.page, paddingTop: spacing.lg, paddingBottom: padBottom, gap: spacing.lg }}
        refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function AppHeader({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>{children}</View>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.outlineVariant, paddingHorizontal: spacing.page, paddingBottom: spacing.md },
});
