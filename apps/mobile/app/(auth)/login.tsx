import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { z } from 'zod';
import { homeFor, useAuth } from '@/auth/AuthProvider';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Text } from '@/components/Text';
import { loginErrorMessage, loginSchema } from '@/lib/authUi';
import { colors, radius, spacing } from '@/theme/tokens';

type Form = z.infer<typeof loginSchema>;

const ROLE_HINTS = [
  { key: 'Worker', label: 'Worker', cta: 'Sign In as Worker' },
  { key: 'Supervisor', label: 'Supervisor', cta: 'Sign In as Supervisor' },
  { key: 'Safety Manager', label: 'Safety Manager', cta: 'Sign In as Safety Manager' },
  { key: 'Admin', label: 'Admin / Owner', cta: 'Sign In to Admin Console' },
] as const;

export default function Login() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const [hint, setHint] = useState<(typeof ROLE_HINTS)[number]['key']>('Worker');
  const [formError, setFormError] = useState<string | null>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(loginSchema), defaultValues: { identifier: '', password: '' } });

  const onSubmit = handleSubmit(async (v) => {
    setFormError(null);
    try {
      const user = await login(v.identifier, v.password);
      router.replace(homeFor(user.role)); // routed by the role the SERVER returned, never by the hint below
    } catch (e) { setFormError(loginErrorMessage(e)); }
  });

  const cta = ROLE_HINTS.find((r) => r.key === hint)!.cta;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}>
          <View style={styles.logo}><Icon name="shield" size={28} color="onPrimary" /></View>
          <View>
            <Text variant="headline-lg">SafeZone</Text>
            <Text variant="body-md" color="onSurfaceVariant">Enterprise Safety</Text>
          </View>
        </View>

        <Card radiusSize="lg" style={{ gap: spacing.md }}>
          <View style={{ gap: spacing.xs }}>
            <Text variant="headline-md">Sign In</Text>
            <Text variant="body-md" color="onSurfaceVariant">Enter your employee credentials to access your assigned site.</Text>
          </View>

          <Controller control={control} name="identifier" render={({ field }) => (
            <Input label="Employee ID or Work Email" placeholder="EMP-0000 or name@company.com" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="username"
              value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.identifier?.message} />
          )} />
          <Controller control={control} name="password" render={({ field }) => (
            <Input label="Password" secureToggle autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="password" returnKeyType="go" onSubmitEditing={() => { void onSubmit(); }}
              value={field.value} onChangeText={field.onChange} onBlur={field.onBlur} error={errors.password?.message}
              rightLabel={<Link href="/recover" accessibilityRole="link"><Text variant="label-md" color="onInfoContainer">Forgot password?</Text></Link>} />
          )} />

          <View style={{ gap: spacing.xs, paddingTop: spacing.xs }}>
            <Text variant="label-md">Role Profile</Text>
            <View style={styles.roles}>
              {ROLE_HINTS.map((r) => {
                const on = r.key === hint;
                return (
                  <Pressable key={r.key} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setHint(r.key)} testID={`role-${r.key}`}
                    style={[styles.role, on ? { borderWidth: 2, borderColor: colors.primary, backgroundColor: colors.primaryContainer } : { borderWidth: 1, borderColor: colors.outlineVariant, backgroundColor: colors.surface }]}>
                    <Text variant="label-md" color={on ? 'onPrimaryContainer' : 'onSurface'}>{r.label}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text variant="label-sm" color="onSurfaceVariant">Your access is set by your account. This only changes the button label.</Text>
          </View>

          {formError ? <View style={styles.error} accessibilityRole="alert" testID="login-error"><Icon name="error" size={18} color="onCriticalContainer" /><Text variant="body-md" color="onCriticalContainer" style={{ flex: 1 }}>{formError}</Text></View> : null}
          <Button label={cta} onPress={onSubmit} loading={isSubmitting} testID="login-submit" />
        </Card>

        <Text variant="label-sm" color="onSurfaceVariant" style={{ textAlign: 'center' }}>Protected by role-based access control</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: spacing.lg, gap: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  logo: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  role: { width: '48%', minHeight: 44, borderRadius: radius.DEFAULT, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
  error: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', backgroundColor: colors.criticalContainer, borderColor: colors.critical, borderWidth: 1, borderRadius: radius.DEFAULT, padding: spacing.md },
});
