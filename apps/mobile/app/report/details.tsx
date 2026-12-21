import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { ApiError } from '@/api/client';
import { SeverityBadge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Input } from '@/components/Input';
import { Screen } from '@/components/Screen';
import { StepHeader } from '@/components/StepHeader';
import { Text } from '@/components/Text';
import { categoryMeta } from '@/lib/categories';
import { shortBreadcrumb } from '@/lib/location';
import { submitReport } from '@/offline/queue';
import { MAX_ATTACHMENTS, pick, Source } from '@/report/attachments';
import { buildDescription } from '@/report/helpers';
import { useDraft } from '@/report/draft';
import { colors, fonts, radius, spacing } from '@/theme/tokens';

export default function IncidentDetails() {
  const router = useRouter();
  const { draft, set, clear, setResult } = useDraft();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);

  if (!draft.category || !draft.severity) return <Redirect href="/report/category" />;
  if (!draft.zoneId || !draft.buildingId || !draft.floorId || !draft.departmentId || !draft.breadcrumb) return <Redirect href="/report/location" />;
  const meta = categoryMeta(draft.category);
  const critical = draft.severity === 'CRITICAL';

  const add = async (s: Source) => {
    setError(null);
    if (draft.attachments.length >= MAX_ATTACHMENTS) return setError(`You can attach at most ${MAX_ATTACHMENTS} files.`);
    const r = await pick(s);
    if (r.error) setError(r.error); else if (r.attachment) set({ attachments: [...draft.attachments, r.attachment] });
  };

  const submit = async () => {
    setError(null); setDescError(null);
    if (!critical && !draft.description.trim()) { setDescError('Describe what you see. (Optional only for Critical incidents.)'); return; }
    setBusy(true);
    try {
      const { item, outcome } = await submitReport(
        { category: draft.category!, severity: draft.severity!, description: buildDescription(draft.description, draft.notes), buildingId: draft.buildingId!, floorId: draft.floorId!, departmentId: draft.departmentId!, zoneId: draft.zoneId!, reportedAt: new Date().toISOString() },
        draft.attachments, { label: meta.label, breadcrumb: draft.breadcrumb! },
      );
      if (outcome.kind === 'rejected') { setError(outcome.error.message); return; }
      // The report is "submitted" ONLY if the server has confirmed it (item.incident). Otherwise it is saved locally and queued.
      setResult(item.incident
        ? { status: 'sent', incident: item.incident, pendingAttachments: item.attachments.length }
        : { status: 'queued', severity: draft.severity!, label: meta.label, breadcrumb: draft.breadcrumb! });
      await clear();
      router.replace('/report/submitted');
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Something went wrong. Your draft is kept; try again.'); }
    finally { setBusy(false); }
  };

  return (
    <Screen header={<StepHeader step={4} title="Incident Details" />}>
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.row}><Text variant="title-lg">{meta.label}</Text><SeverityBadge severity={draft.severity} /></View>
        <Text variant="body-md" color="onSurfaceVariant" testID="details-location">{shortBreadcrumb(draft.breadcrumb)}</Text>
      </Card>

      <View style={{ gap: spacing.xs }}>
        <View style={styles.row}><Text variant="label-md">Incident Description</Text>{critical ? <Text variant="label-sm" color="onSurfaceVariant">Optional for Critical</Text> : null}</View>
        <TextInput multiline textAlignVertical="top" value={draft.description} onChangeText={(t) => set({ description: t })} maxLength={3500} accessibilityLabel="Incident description" testID="description"
          placeholder="What do you see? Where exactly?" placeholderTextColor={colors.outline} style={[styles.textarea, descError ? { borderColor: colors.critical } : null]} />
        {descError ? <Text variant="label-sm" color="critical" accessibilityRole="alert">{descError}</Text> : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="label-md">Photos & Video Evidence</Text>
        <View style={styles.row}>
          {([['camera', 'photo_camera', 'Camera'], ['photo', 'add_photo_alternate', 'Photo'], ['video', 'videocam', 'Video']] as const).map(([s, icon, label]) => (
            <Pressable key={s} accessibilityRole="button" accessibilityLabel={label} onPress={() => add(s)} style={styles.attach} testID={`attach-${s}`}>
              <Icon name={icon} size={22} color="primary" /><Text variant="label-md">{label}</Text>
            </Pressable>
          ))}
        </View>
        {draft.attachments.map((a, i) => (
          <Card key={a.uri} style={[styles.row, { paddingVertical: spacing.sm }]} testID={`attachment-${i}`}>
            <View style={[styles.row, { flexShrink: 1 }]}><Icon name={a.kind === 'VIDEO' ? 'videocam' : 'check_circle'} size={20} color={a.kind === 'VIDEO' ? 'primary' : 'success'} /><Text variant="label-md" numberOfLines={1} style={{ flexShrink: 1 }}>{a.name}</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${a.name}`} onPress={() => set({ attachments: draft.attachments.filter((x) => x.uri !== a.uri) })} hitSlop={10}><Icon name="close" size={20} color="onSurfaceVariant" /></Pressable>
          </Card>
        ))}
      </View>

      <Input label="Additional Notes (Optional)" placeholder="e.g., Equipment ID, number of workers nearby" value={draft.notes} onChangeText={(t) => set({ notes: t })} maxLength={400} />

      {error ? <Card tone="critical" style={styles.row} accessibilityLabel={error} testID="submit-error"><Icon name="error" size={20} color="onCriticalContainer" /><Text variant="body-md" color="onCriticalContainer" style={{ flex: 1 }}>{error}</Text></Card> : null}
      <Button label={critical ? 'Submit Incident & Broadcast Alert' : 'Submit Incident'} icon="send" variant={critical ? 'critical' : 'primary'} size="xl" loading={busy} onPress={submit} testID="submit-incident" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  textarea: { minHeight: 140, padding: spacing.md, backgroundColor: colors.surface, color: colors.onSurface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, lineHeight: 20 },
  attach: { flex: 1, minHeight: 64, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: spacing.xs },
});
