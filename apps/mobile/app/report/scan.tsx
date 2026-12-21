import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/api/client';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { useDraft } from '@/report/draft';
import { scanErrorMessage } from '@/report/helpers';
import { loadTree, selectionForZone } from '@/report/tree';
import { colors, radius, spacing } from '@/theme/tokens';

export default function ScanZone() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { set } = useDraft();
  const [perm, requestPerm] = useCameraPermissions();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  const onScan = async ({ data }: { data: string }) => {
    if (lock.current) return; // one decode at a time
    lock.current = true; setBusy(true); setMessage(null);
    try {
      const r = await api.post<{ zoneId: string }>('/locations/resolve-qr', { token: data });
      const { tree } = await loadTree();
      const sel = selectionForZone(tree, r.zoneId);
      if (!sel) throw new ApiError(404, 'unknown');
      set({ ...sel, qrVerified: true });
      router.back();
    } catch (e) { setMessage(scanErrorMessage(e)); setTimeout(() => { lock.current = false; }, 1500); }
    finally { setBusy(false); }
  };

  const close = <Pressable accessibilityRole="button" accessibilityLabel="Close scanner" onPress={() => router.back()} style={[styles.close, { top: insets.top + spacing.md }]}><Icon name="close" size={22} /></Pressable>;

  if (!perm) return <View style={styles.dark} />;
  if (!perm.granted) {
    return (
      <View style={[styles.dark, { padding: spacing.xl, gap: spacing.lg, justifyContent: 'center' }]}>
        {close}
        <Icon name="qr_code_scanner" size={48} color="onPrimary" />
        <Text variant="headline-md" color="onPrimary">Camera access needed</Text>
        <Text variant="body-lg" color="onPrimary">SafeZone uses the camera only to read the QR code on a zone sign.</Text>
        <Button label={perm.canAskAgain ? 'Allow camera' : 'Camera is blocked: enable it in Settings'} onPress={() => perm.canAskAgain && requestPerm()} disabled={!perm.canAskAgain} variant="secondary" />
        <Button label="Choose location manually" variant="ghost" onPress={() => router.back()} style={{ backgroundColor: 'transparent' }} />
      </View>
    );
  }
  return (
    <View style={styles.dark}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} testID="camera" />
      {close}
      <View style={styles.frame} pointerEvents="none" />
      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Text variant="title-md" color="onPrimary" style={{ textAlign: 'center' }}>{busy ? 'Verifying…' : 'Point the camera at the zone QR code'}</Text>
        {message ? <View style={styles.msg} accessibilityRole="alert" testID="scan-error"><Text variant="body-md" color="onCriticalContainer">{message}</Text></View> : null}
        <Button label="Choose location manually" variant="secondary" size="md" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: colors.primary },
  close: { position: 'absolute', left: spacing.lg, zIndex: 5, width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  frame: { position: 'absolute', top: '25%', alignSelf: 'center', width: 250, height: 250, borderWidth: 3, borderColor: colors.surface, borderRadius: radius.lg },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: spacing.lg, gap: spacing.md, backgroundColor: 'rgba(23,43,58,0.85)' },
  msg: { backgroundColor: colors.criticalContainer, borderRadius: radius.DEFAULT, padding: spacing.md },
});
