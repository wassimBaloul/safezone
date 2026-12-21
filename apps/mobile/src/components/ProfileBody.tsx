import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useRouter } from 'expo-router';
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
