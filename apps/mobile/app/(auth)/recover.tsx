import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/api/client';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { colors, radius, spacing } from '@/theme/tokens';

export default function Recover() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!identifier.trim()) { setError('Enter your Employee ID or work email'); return; }
    setBusy(true); setError(null);
    try {
      const r = await api.post<{ message: string }>('/auth/forgot-password', { identifier: identifier.trim() }, { auth: false });
      setSent(r.message); // neutral by design: the server never reveals whether the account exists
    } catch (e) {
      setError(e instanceof ApiError && e.isNetwork ? 'Cannot reach the server. Check your connection.' : e instanceof ApiError && e.status === 429 ? 'Too many requests. Wait a minute and try again.' : 'Could not send the request. Please try again.');
    } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: spacing.lg, paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.md }} keyboardShouldPersistTaps="handled">
        <View>
          <View style={styles.header}>
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
            <Text variant="headline-md">Password Recovery</Text>
          </View>
          <View style={{ gap: spacing.lg }}>
            <Card radiusSize="lg" style={{ gap: spacing.md }}>
              <View style={styles.badge}><Icon name="lock_reset" size={24} color="onPrimaryContainer" /></View>
              <View style={{ gap: spacing.xs }}>
                <Text variant="title-lg">Reset your password</Text>
                <Text variant="body-md" color="onSurfaceVariant">Enter your Employee ID or registered work email. If an account exists, recovery instructions will be sent.</Text>
              </View>
              <Input label="Employee ID or Work Email" placeholder="EMP-4092 or email@company.com" autoCapitalize="none" autoCorrect={false} value={identifier} onChangeText={setIdentifier} error={error ?? undefined} />
              <Button label="Send Recovery Instructions" onPress={submit} loading={busy} testID="recover-submit" />
              <Link href="/reset" asChild><Pressable accessibilityRole="link" style={{ alignItems: 'center', padding: spacing.sm }}><Text variant="label-md" color="onInfoContainer">I already have a reset code</Text></Pressable></Link>
            </Card>
            {sent ? (
              <Card tone="success" style={{ flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' }} testID="recover-sent">
                <Icon name="mark_email_read" size={22} color="onSuccessContainer" />
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <Text variant="title-md" color="onSuccessContainer">Request received</Text>
                  <Text variant="body-md" color="onSuccessContainer">{sent} If you do not receive anything, contact your site supervisor for a badge reset.</Text>
                </View>
              </Card>
            ) : null}
          </View>
        </View>
        <Link href="/login" style={{ textAlign: 'center', paddingTop: spacing.lg }}><Text variant="label-md" color="onInfoContainer">Return to Sign In</Text></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingBottom: spacing.lg },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  badge: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primaryContainer, alignItems: 'center', justifyContent: 'center' },
});
