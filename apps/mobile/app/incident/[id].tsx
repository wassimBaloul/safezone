import React, { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { api, ApiError } from '@/api/client';
import type { IncidentDetail, IncidentStatus, ResponseTeam } from '@/api/types';
import { useAuth } from '@/auth/AuthProvider';
import { SeverityBadge, STATUS_LABEL } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmModal } from '@/components/ConfirmModal';
import { Icon } from '@/components/Icon';
import { AppHeader, Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { ErrorState, LoadingState } from '@/components/States';
import { Text } from '@/components/Text';
import { useAccessToken } from '@/hooks/useAccessToken';
import { useApi } from '@/hooks/useApi';
import { useRealtimeReload } from '@/realtime/RealtimeProvider';
import { formatWhen } from '@/lib/format';
import { actionsFor } from '@/lib/incidentWorkflow';
import { incidentTitle, shortBreadcrumb } from '@/lib/location';
import { API_BASE } from '@/config';
import { colors, fonts, radius, spacing } from '@/theme/tokens';

type Dialog = null | 'status' | 'resolve' | 'reject' | 'assign';
const msg = (e: unknown) => (e instanceof ApiError ? (e.isNetwork ? 'No connection. Nothing was changed.' : e.message) : 'Something went wrong.');

/** Reporters see a read-only timeline; users with incident permissions also get the "Response & Actions" panel (a03 design). */
export default function IncidentScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { can, user } = useAuth();
  const token = useAccessToken();
  const { data, error, loading, reload, setData } = useApi(() => api.get<IncidentDetail>(`/incidents/${id}`), [id]);
  useRealtimeReload(reload, ['incident.updated', 'resync']);

  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [comment, setComment] = useState('');
  const [details, setDetails] = useState('');
  const [pickStatus, setPickStatus] = useState<IncidentStatus | undefined>();
  const [teamId, setTeamId] = useState<string | undefined>();
  const [teams, setTeams] = useState<ResponseTeam[]>([]);
  const [noteText, setNoteText] = useState('');
  const [corrective, setCorrective] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);

  const close = () => { setDialog(null); setDialogError(null); setComment(''); setDetails(''); setPickStatus(undefined); setTeamId(undefined); };
  const run = async (fn: () => Promise<IncidentDetail>, onDone?: () => void) => {
    setBusy(true); setDialogError(null); setActionError(null);
    try { setData(await fn()); onDone?.(); close(); } catch (e) { (dialog ? setDialogError : setActionError)(msg(e)); } finally { setBusy(false); }
  };

  const header = (
    <AppHeader>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={styles.back}><Icon name="arrow_back" size={20} /></Pressable>
        <Text variant="headline-md">Incident Details</Text>
      </View>
    </AppHeader>
  );
  if (loading && !data) return <Screen header={header}><LoadingState /></Screen>;
  if (error || !data) return <Screen header={header}><ErrorState message={error instanceof ApiError && error.status === 404 ? 'This incident was not found or you do not have access.' : 'Could not load this incident.'} onRetry={reload} /></Screen>;

  const a = actionsFor(data.status, can);
  const critical = data.severity === 'CRITICAL';
  const openTeams = async () => {
    setActionError(null);
    try { setTeams(await api.get<ResponseTeam[]>('/incidents/teams')); setDialog('assign'); } catch (e) { setActionError(msg(e)); }
  };

  return (
    <Screen header={header}>
      <Card style={{ gap: spacing.sm }}>
        <View style={styles.row}><Text variant="mono-md" color="onSurfaceVariant">{data.reference}</Text><SeverityBadge severity={data.severity} status={data.status} /></View>
        <Text variant="title-lg">{incidentTitle(data.categoryLabel, data.location.breadcrumb)}</Text>
        <Text variant="body-md" color="onSurfaceVariant">{shortBreadcrumb(data.location.breadcrumb)}</Text>
        {data.description ? <Text variant="body-lg">{data.description}</Text> : <Text variant="body-md" color="onSurfaceVariant">No description (critical report).</Text>}
        <View style={styles.row}>
          <Text variant="label-md">{data.reporter.fullName} ({data.reporter.employeeCode})</Text>
          <Text variant="label-sm" color="onSurfaceVariant" tabular>Submitted {formatWhen(data.createdAt)}</Text>
        </View>
        {data.suggestedSeverity !== data.severity ? <Text variant="label-sm" color="onSurfaceVariant">System suggested {data.suggestedSeverity}; the reporter chose {data.severity}.</Text> : null}
      </Card>

      {data.emergency ? (
        <Card tone="critical" onPress={() => router.push(user && can('emergency:view') ? `/emergency/console/${data.emergency!.id}` : `/emergency/${data.emergency!.id}`)} style={styles.row} testID="emergency-link">
          <Text variant="title-md" color="onCriticalContainer">Emergency broadcast {data.emergency.state === 'RESOLVED' ? 'cleared' : 'active'}</Text><Icon name="chevron_right" color="onCriticalContainer" />
        </Card>
      ) : null}

      {data.attachments.length ? (
        <View style={{ gap: spacing.sm }}>
          <Text variant="title-md">Attached Evidence</Text>
          <View style={styles.thumbs}>
            {data.attachments.map((att) => att.kind === 'PHOTO' && token ? (
              <Pressable key={att.id} accessibilityRole="imagebutton" accessibilityLabel={att.originalName ?? 'Photo'} onPress={() => setViewer(att.id)} testID={`photo-${att.id}`}>
                <Image source={{ uri: `${API_BASE}/attachments/${att.id}`, headers: { Authorization: `Bearer ${token}` } }} style={styles.thumb} />
              </Pressable>
            ) : (
              <View key={att.id} style={[styles.thumb, styles.fileThumb]}><Icon name={att.kind === 'VIDEO' ? 'videocam' : 'description'} size={28} color="onSurfaceVariant" /><Text variant="label-sm" numberOfLines={1} color="onSurfaceVariant">{att.originalName ?? att.kind}</Text></View>
            ))}
          </View>
        </View>
      ) : null}

      {data.teams.length ? <Card><Text variant="label-sm" color="onSurfaceVariant">ASSIGNED TEAM</Text><Text variant="title-md">{data.teams.map((t) => t.name).join(', ')}</Text></Card> : null}
      {data.resolutionDetails ? <Card tone="success"><Text variant="label-sm" color="onSuccessContainer">RESOLUTION</Text><Text variant="body-md" color="onSuccessContainer">{data.resolutionDetails}</Text></Card> : null}

      {a.any ? (
        <Card style={{ gap: spacing.md }} testID="actions-panel">
          <Text variant="title-md">Response & Actions</Text>
          <View style={styles.actions}>
            {a.acknowledge ? <Button label="Acknowledge" size="md" onPress={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/acknowledge`))} loading={busy && !dialog} testID="act-acknowledge" style={styles.half} /> : null}
            {a.assign ? <Button label="Assign Team" variant="secondary" size="md" onPress={openTeams} testID="act-assign" style={styles.half} /> : null}
            {a.statusOptions.length ? <Button label="Update Status" variant="secondary" size="md" onPress={() => setDialog('status')} testID="act-status" style={styles.half} /> : null}
            {a.resolve ? <Button label="Resolve Incident" variant={critical ? 'critical' : 'primary'} size="md" onPress={() => setDialog('resolve')} testID="act-resolve" style={styles.half} /> : null}
            {a.reject ? <Button label="Reject" variant="criticalSoft" size="md" onPress={() => setDialog('reject')} testID="act-reject" style={styles.half} /> : null}
          </View>
          {actionError ? <Text variant="label-md" color="critical" accessibilityRole="alert" testID="action-error">{actionError}</Text> : null}
          {a.note ? (
            <View style={{ gap: spacing.sm }}>
              <Text variant="label-md">Add Investigation Note</Text>
              <TextInput value={noteText} onChangeText={setNoteText} placeholder="Add a note…" placeholderTextColor={colors.outline} multiline accessibilityLabel="Investigation note" testID="note-input" style={styles.note} />
              <View style={styles.row}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: corrective }} onPress={() => setCorrective((c) => !c)} style={styles.check} testID="corrective-toggle">
                  <Icon name={corrective ? 'check_circle' : 'add_circle'} size={20} color={corrective ? 'success' : 'onSurfaceVariant'} /><Text variant="label-md">Corrective action</Text>
                </Pressable>
                <Button label="Save" size="md" disabled={!noteText.trim()} testID="note-save" onPress={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/notes`, { body: noteText.trim(), isCorrectiveAction: corrective }), () => { setNoteText(''); setCorrective(false); })} loading={busy && !dialog} />
              </View>
            </View>
          ) : null}
        </Card>
      ) : null}

      {data.notes.length ? (
        <Card style={{ gap: spacing.md }}>
          <Text variant="title-md">Investigation Notes</Text>
          {data.notes.map((n) => (
            <View key={n.id} style={{ gap: 2 }}>
              <Text variant="label-md">{n.authorName} • {formatWhen(n.createdAt)}{n.isCorrectiveAction ? ' • Corrective action' : ''}</Text>
              <Text variant="body-md" color="onSurfaceVariant">{n.body}</Text>
            </View>
          ))}
        </Card>
      ) : null}

      <Card style={{ gap: spacing.md }}>
        <Text variant="title-md">Audit History</Text>
        {data.history.map((h) => (
          <View key={h.id} style={{ gap: 2 }}>
            <Text variant="label-md" tabular>{formatWhen(h.createdAt)} — {STATUS_LABEL[h.newStatus]}</Text>
            <Text variant="body-md" color="onSurfaceVariant">{h.changedByName}{h.comment ? `: ${h.comment}` : ''}</Text>
          </View>
        ))}
      </Card>

      <ConfirmModal visible={dialog === 'status'} title="Update Status" confirmLabel="Update" busy={busy} error={dialogError} confirmDisabled={!pickStatus} onCancel={close}
        onConfirm={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/status`, { status: pickStatus, comment: comment.trim() || undefined }))} testID="status-dialog">
        <View style={{ gap: spacing.sm }}>
          {a.statusOptions.map((s) => (
            <Pressable key={s} accessibilityRole="radio" accessibilityState={{ selected: pickStatus === s }} onPress={() => setPickStatus(s)} testID={`status-${s}`}
              style={[styles.option, pickStatus === s && { borderColor: colors.primary, backgroundColor: colors.primaryContainer }]}><Text variant="label-lg">{STATUS_LABEL[s]}</Text></Pressable>
          ))}
          <TextInput value={comment} onChangeText={setComment} placeholder="Comment (optional)" placeholderTextColor={colors.outline} style={styles.input} accessibilityLabel="Comment" />
        </View>
      </ConfirmModal>

      <ConfirmModal visible={dialog === 'resolve'} tone={critical ? 'critical' : 'primary'} title={critical ? 'Resolve Critical Incident?' : 'Resolve Incident?'}
        message={critical ? 'Confirm that the hazard is contained and safe before closing this incident. This does NOT end the emergency broadcast: issue the all-clear separately.' : 'Describe how it was resolved.'}
        confirmLabel="Confirm Resolve" busy={busy} error={dialogError} confirmDisabled={!details.trim()} onCancel={close}
        onConfirm={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/status`, { status: 'RESOLVED', resolutionDetails: details.trim(), comment: comment.trim() || undefined }))} testID="resolve-dialog">
        <TextInput value={details} onChangeText={setDetails} multiline placeholder="Resolution details (required)" placeholderTextColor={colors.outline} style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]} accessibilityLabel="Resolution details" testID="resolution-input" />
      </ConfirmModal>

      <ConfirmModal visible={dialog === 'reject'} tone="critical" title="Reject this report?" message="Use for duplicates or reports that are not incidents. The reporter is notified." confirmLabel="Reject Report" busy={busy} error={dialogError} confirmDisabled={!comment.trim()} onCancel={close}
        onConfirm={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/status`, { status: 'REJECTED', comment: comment.trim() }))} testID="reject-dialog">
        <TextInput value={comment} onChangeText={setComment} placeholder="Reason (required)" placeholderTextColor={colors.outline} style={styles.input} accessibilityLabel="Reason" />
      </ConfirmModal>

      <ConfirmModal visible={dialog === 'assign'} title="Assign Response Team" confirmLabel="Assign" busy={busy} error={dialogError} confirmDisabled={!teamId} onCancel={close}
        onConfirm={() => run(() => api.post<IncidentDetail>(`/incidents/${id}/assign`, { teamId }))} testID="assign-dialog">
        <SelectField label="Team" testID="select-team" value={teamId} options={teams.map((t) => ({ value: t.id, label: t.name }))} onChange={setTeamId} placeholder="Select a team" />
      </ConfirmModal>

      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewer(null)} accessibilityLabel="Close photo">
          {viewer && token ? <Image source={{ uri: `${API_BASE}/attachments/${viewer}`, headers: { Authorization: `Bearer ${token}` } }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  back: { width: 44, height: 44, borderRadius: radius.full, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { flexGrow: 1, flexBasis: '47%' },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 96, height: 96, borderRadius: radius.md, backgroundColor: colors.surfaceContainer },
  fileThumb: { alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.xs },
  note: { minHeight: 70, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, color: colors.onSurface, textAlignVertical: 'top' },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44 },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: spacing.md, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT },
  input: { minHeight: 48, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, color: colors.onSurface },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
});
