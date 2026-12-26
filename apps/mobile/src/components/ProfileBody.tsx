import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import { STATUS_TEXT } from '@/push/push';
import { usePush } from '@/push/PushProvider';
import { useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Badge';
import { Card } from '@/components/Card';
import { Text } from '@/components/Text';
import { initials, ROLE_LABEL } from '@/lib/format';
import { usePrefs } from '@/lib/prefs';
import { colors, radius, spacing } from '@/theme/tokens';

export function ProfileBody() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { prefs, update } = usePrefs();
  const push = usePush();
  const [testMsg, setTestMsg] = React.useState<string | null>(null);
  const sendTest = async () => {
    setTestMsg(null);
    try { const r = await api.post<{ queued: boolean; message: string }>('/devices/test'); setTestMsg(r.queued ? 'Test sent. It should arrive within a few seconds. If it does not, push is not working on this device.' : r.message); }
    catch (e) { setTestMsg(e instanceof ApiError && e.isNetwork ? 'No connection.' : 'Could not send the test.'); }
  };
  if (!user) return null;
  const building = user.department?.buildingName ?? user.buildings[0]?.name ?? '—';
  return (
    <>
      <Card style={styles.who}>
        <View style={styles.avatar}><Text variant="headline-md">{initials(user.fullName)}</Text></View>
        <View style={{ gap: spacing.xs, flexShrink: 1 }}>
          <Text variant="title-lg">{user.fullName}</Text>
          <Text variant="body-md" color="onSurfaceVariant">{user.email}</Text>
          <Chip label={ROLE_LABEL[user.role]} />
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="title-md">Site Assignment</Text>
        <View style={[styles.line, { borderBottomWidth: 1, borderBottomColor: colors.outlineVariant, paddingBottom: spacing.sm }]}>
          <Text variant="label-md" color="onSurfaceVariant">Building</Text><Text variant="label-md" style={styles.value}>{user.allBuildings ? 'All buildings' : building}</Text>
        </View>
        <View style={styles.line}>
          <Text variant="label-md" color="onSurfaceVariant">Department</Text><Text variant="label-md" style={styles.value}>{user.department ? `${user.department.name} Department` : '—'}</Text>
        </View>
      </Card>

      <Card style={{ gap: spacing.md }}>
        <Text variant="title-md">Notification Preferences</Text>
        <View style={styles.line}>
          <View style={{ flexShrink: 1 }}>
            <Text variant="label-md">Critical Emergency Vibration</Text>
            <Text variant="label-sm" color="onSurfaceVariant">Always active for building alerts</Text>
          </View>
          <Switch value disabled accessibilityLabel="Critical emergency vibration, always on" trackColor={{ true: colors.primary, false: colors.outlineVariant }} />
        </View>
        <View style={styles.line}>
          <Text variant="label-md">Report Status Updates</Text>
          <Switch testID="pref-status" value={prefs.reportStatusUpdates} onValueChange={(v) => update({ reportStatusUpdates: v })} trackColor={{ true: colors.primary, false: colors.outlineVariant }} accessibilityLabel="Report status updates" />
        </View>
        <View style={styles.line}>
          <Text variant="label-md">Safety Announcements</Text>
          <Switch testID="pref-announce" value={prefs.safetyAnnouncements} onValueChange={(v) => update({ safetyAnnouncements: v })} trackColor={{ true: colors.primary, false: colors.outlineVariant }} accessibilityLabel="Safety announcements" />
        </View>
        <Text variant="label-sm" color="onSurfaceVariant">These choices control what this app shows. Emergency alerts cannot be turned off.</Text>
      </Card>

      <Card style={{ gap: spacing.sm }} testID="push-card">
        <Text variant="title-md">Push Notifications</Text>
        <Text variant="label-lg" color={push.status === 'registered' ? 'successText' : push.status === 'unknown' ? 'onSurfaceVariant' : 'critical'} testID="push-status">{STATUS_TEXT[push.status].title}</Text>
        <Text variant="body-md" color="onSurfaceVariant">{STATUS_TEXT[push.status].detail}</Text>
        {push.status === 'denied' ? <Button label="Open system settings" size="md" variant="secondary" onPress={() => Linking.openSettings()} testID="push-settings" /> : null}
        {push.status === 'error' || push.status === 'no-project' ? <Button label="Try again" size="md" variant="secondary" onPress={push.retry} testID="push-retry" /> : null}
        {push.status === 'registered' ? <Button label="Send test notification" size="md" variant="secondary" onPress={sendTest} testID="push-test" /> : null}
        {testMsg ? <Text variant="label-md" testID="push-test-result">{testMsg}</Text> : null}
      </Card>

      <Card style={{ gap: spacing.xs }}>
        <Text variant="label-md">Language</Text>
        <View style={styles.select}><Text variant="body-md">English (US)</Text></View>
        <Text variant="label-sm" color="onSurfaceVariant">Español and Français are planned; translations are not available yet.</Text>
      </Card>

      <Button label="Log Out" icon="logout" variant="criticalSoft" size="md" testID="logout" onPress={async () => { await logout(); router.replace('/login'); }} />
    </>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 64, height: 64, borderRadius: radius.full, backgroundColor: colors.primaryContainer, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  value: { flexShrink: 1, textAlign: 'right' },
  select: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT },
});
