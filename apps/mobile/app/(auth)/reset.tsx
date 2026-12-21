import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, ApiError } from '@/api/client';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { MIN_PASSWORD } from '@/lib/authUi';
import { colors, radius, spacing } from '@/theme/tokens';

/** Not in the Stitch set (the design stops at "recovery link sent"); built in the same visual language. Opens from safezone://reset?token=… */
export default function Reset() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState(typeof params.token === 'string' ? params.token : '');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (token.trim().length < 20) return setError('Enter the reset code from your email.');
    if (password.length < MIN_PASSWORD) return setError(`Use at least ${MIN_PASSWORD} characters.`);
    if (password !== confirm) return setError('The passwords do not match.');
    setBusy(true); setError(null);
    try { await api.post('/auth/reset-password', { token: token.trim(), newPassword: password }, { auth: false }); setDone(true); }
    catch (e) { setError(e instanceof ApiError && e.isNetwork ? 'Cannot reach the server.' : e instanceof ApiError && e.status === 400 ? 'This reset code is invalid or has expired. Request a new one.' : 'Could not reset the password. Please try again.'); }
    finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingTop: insets.top + spacing.lg, gap: spacing.lg }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/login'))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
          <Text variant="headline-md">Set a new password</Text>
        </View>
        {done ? (
          <Card tone="success" style={{ gap: spacing.md }} testID="reset-done">
            <Text variant="title-md" color="onSuccessContainer">Password updated</Text>
            <Text variant="body-md" color="onSuccessContainer">All other sessions were signed out. Sign in with your new password.</Text>
            <Button label="Go to Sign In" onPress={() => router.replace('/login')} />
          </Card>
        ) : (
          <Card radiusSize="lg" style={{ gap: spacing.md }}>
            <Input label="Reset code" autoCapitalize="none" autoCorrect={false} value={token} onChangeText={setToken} />
            <Input label="New password" secureToggle autoCapitalize="none" value={password} onChangeText={setPassword} />
            <Input label="Confirm new password" secureToggle autoCapitalize="none" value={confirm} onChangeText={setConfirm} error={error ?? undefined} />
            <Text variant="label-sm" color="onSurfaceVariant">At least {MIN_PASSWORD} characters.</Text>
            <Button label="Update Password" onPress={submit} loading={busy} testID="reset-submit" />
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' } });
