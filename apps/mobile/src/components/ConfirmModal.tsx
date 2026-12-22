import React from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { colors, radius, spacing, touch } from '@/theme/tokens';
import { Text } from './Text';

export interface ConfirmModalProps {
  visible: boolean; title: string; message?: string; confirmLabel: string; cancelLabel?: string; tone?: 'primary' | 'critical' | 'success';
  busy?: boolean; error?: string | null; confirmDisabled?: boolean; onConfirm: () => void; onCancel: () => void; children?: React.ReactNode; testID?: string;
}

/** Centered dialog used for every destructive / irreversible step (resolve, all-clear, reject). */
export function ConfirmModal({ visible, title, message, confirmLabel, cancelLabel = 'Cancel', tone = 'primary', busy, error, confirmDisabled, onConfirm, onCancel, children, testID }: ConfirmModalProps) {
  const bg = tone === 'critical' ? colors.critical : tone === 'success' ? colors.success : colors.primary;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.dialog} accessibilityViewIsModal testID={testID}>
          <Text variant="title-lg">{title}</Text>
          {message ? <Text variant="body-md" color="onSurfaceVariant">{message}</Text> : null}
          {children}
          {error ? <Text variant="label-md" color="critical" accessibilityRole="alert" testID="modal-error">{error}</Text> : null}
          <View style={styles.row}>
            <Pressable accessibilityRole="button" onPress={onCancel} disabled={busy} style={[styles.btn, styles.cancel]} testID="modal-cancel"><Text variant="label-lg">{cancelLabel}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!(busy || confirmDisabled) }} onPress={busy || confirmDisabled ? undefined : onConfirm}
              style={[styles.btn, { backgroundColor: bg, opacity: busy || confirmDisabled ? 0.55 : 1 }]} testID="modal-confirm">
              {busy ? <ActivityIndicator color={colors.onPrimary} /> : <Text variant="label-lg" color="onPrimary">{confirmLabel}</Text>}
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(23,43,58,0.55)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.xl, gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.md, paddingTop: spacing.xs },
  btn: { flex: 1, minHeight: touch.min, borderRadius: radius.DEFAULT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  cancel: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant },
});
