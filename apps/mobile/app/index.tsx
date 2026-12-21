import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useNetInfo } from '@react-native-community/netinfo';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { homeFor, useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Text } from '@/components/Text';
import { colors, radius, spacing } from '@/theme/tokens';

/** Splash (auth_splash design). Signed-in users are routed straight to the home for their ROLE (as returned by the server). */
export default function Splash() {
  const { state } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const net = useNetInfo();
  const online = net.isConnected !== false;

  if (state.status === 'signedIn') return <Redirect href={homeFor(state.user.role)} />;

  return (
    <View style={[styles.root, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.topRow}>
        <Text variant="mono-md" style={{ color: 'rgba(255,255,255,0.8)' }}>ENTERPRISE v{Constants.expoConfig?.version ?? '0.0'}</Text>
        {/* The design shows a static "SITE READY"; we show real connectivity instead of an unverified claim. */}
        <View style={styles.chip} testID="connectivity-chip">
          <Icon name={online ? 'verified_user' : 'cloud_off'} size={14} color={online ? 'successText' : 'onSurfaceVariant'} />
          <Text variant="label-sm">{online ? 'ONLINE' : 'OFFLINE'}</Text>
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.logo}><Icon name="shield" size={52} color="primary" /></View>
        <View style={{ gap: spacing.sm, alignItems: 'center' }}>
          <Text variant="display-lg" color="onPrimary">SafeZone</Text>
          <Text variant="body-lg" style={{ color: 'rgba(255,255,255,0.9)', textAlign: 'center', maxWidth: 280 }}>
            Industrial Safety, Incident Reporting & Emergency Response
          </Text>
        </View>
      </View>

      <View style={{ gap: spacing.md }}>
        {state.status === 'loading'
          ? <ActivityIndicator color={colors.onPrimary} accessibilityLabel="Loading" />
          : <Button label="Sign In to Workspace" iconRight="arrow_forward" size="xl" onPress={() => router.push('/login')} testID="splash-cta" style={{ backgroundColor: colors.surface }} />}
        <Text variant="label-sm" style={{ color: 'rgba(255,255,255,0.8)', textAlign: 'center' }}>iOS & Android • Industrial Safety Client</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary, justifyContent: 'space-between', paddingHorizontal: spacing.xl },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, backgroundColor: colors.surface, borderRadius: radius.sm },
  center: { alignItems: 'center', gap: spacing.lg },
  logo: { width: 96, height: 96, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
});
