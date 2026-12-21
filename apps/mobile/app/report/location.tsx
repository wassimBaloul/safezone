import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { ApiError } from '@/api/client';
import type { TreeBuilding } from '@/api/types';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { SelectField } from '@/components/SelectField';
import { ErrorState, LoadingState } from '@/components/States';
import { StepHeader } from '@/components/StepHeader';
import { Text } from '@/components/Text';
import { shortBreadcrumb } from '@/lib/location';
import { useDraft } from '@/report/draft';
import { breadcrumbFor, loadTree } from '@/report/tree';
import { colors, fonts, radius, spacing, touch } from '@/theme/tokens';

export default function SelectLocation() {
  const router = useRouter();
  const { draft, set } = useDraft();
  const [tree, setTree] = useState<TreeBuilding[] | null>(null);
  const [fromCache, setFromCache] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [search, setSearch] = useState('');
  const [touched, setTouched] = useState(false);

  const load = () => { setError(null); loadTree().then((r) => { setTree(r.tree); setFromCache(r.fromCache); }).catch(setError); };
  useEffect(load, []);

  const b = tree?.find((x) => x.id === draft.buildingId);
  const f = b?.floors.find((x) => x.id === draft.floorId);
  const d = f?.departments.find((x) => x.id === draft.departmentId);
  const buildings = useMemo(() => (tree ?? []).filter((x) => x.name.toLowerCase().includes(search.trim().toLowerCase())), [tree, search]);
  const crumb = tree ? breadcrumbFor(tree, draft) : null;

  if (!draft.category || !draft.severity) return <Redirect href="/report/category" />;
  if (error) return <Screen header={<StepHeader step={3} title="Select Location" />}><ErrorState message={error instanceof ApiError && error.isNetwork ? 'No connection and no saved site list yet. Connect once to download your sites.' : 'Could not load locations.'} onRetry={load} /></Screen>;
  if (!tree) return <Screen header={<StepHeader step={3} title="Select Location" />}><LoadingState label="Loading sites…" /></Screen>;

  return (
    <Screen header={<StepHeader step={3} title="Select Location" />}>
      <Card onPress={() => router.push('/report/scan')} testID="scan-qr" accessibilityLabel="Scan Zone QR Code" style={styles.qr}>
        <View style={styles.row}>
          <View style={styles.qrIcon}><Icon name="qr_code_scanner" size={26} color="onPrimary" /></View>
          <View style={{ flexShrink: 1 }}><Text variant="title-md">Scan Zone QR Code</Text><Text variant="body-md" color="onSurfaceVariant">Auto-fill Building, Floor, Dept & Zone</Text></View>
        </View>
        <Icon name="chevron_right" size={20} color="onSurfaceVariant" />
      </Card>

      {draft.qrVerified && crumb ? (
        <Card tone="success" style={styles.row} testID="qr-verified"><Icon name="check_circle" size={20} color="onSuccessContainer" /><Text variant="label-md" color="onSuccessContainer" style={{ flex: 1 }}>QR Verified: {shortBreadcrumb(crumb)}</Text></Card>
      ) : null}
      {fromCache ? <Text variant="label-sm" color="onSurfaceVariant" testID="cached-sites">Offline: using your saved site list.</Text> : null}

      <Card style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <Text variant="label-md">Search Building</Text>
          <View style={{ justifyContent: 'center' }}>
            <View style={{ position: 'absolute', left: 12, zIndex: 1 }}><Icon name="search" size={20} color="onSurfaceVariant" /></View>
            <TextInput value={search} onChangeText={setSearch} placeholder="Search buildings" placeholderTextColor={colors.outline} accessibilityLabel="Search Building" style={styles.search} />
          </View>
        </View>
        <SelectField label="Building" testID="select-building" value={draft.buildingId} options={buildings.map((x) => ({ value: x.id, label: x.name }))} placeholder="Select building"
          onChange={(v) => set({ buildingId: v, floorId: undefined, departmentId: undefined, zoneId: undefined, qrVerified: false })} />
        <SelectField label="Floor" testID="select-floor" disabled={!b} value={draft.floorId} options={(b?.floors ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder="Select floor"
          onChange={(v) => set({ floorId: v, departmentId: undefined, zoneId: undefined, qrVerified: false })} />
        <SelectField label="Department" testID="select-department" disabled={!f} value={draft.departmentId} options={(f?.departments ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder="Select department"
          onChange={(v) => set({ departmentId: v, zoneId: undefined, qrVerified: false })} />
        <SelectField label="Zone" testID="select-zone" disabled={!d} value={draft.zoneId} options={(d?.zones ?? []).map((x) => ({ value: x.id, label: x.name }))} placeholder="Select zone"
          onChange={(v) => set({ zoneId: v, qrVerified: false })} />
      </Card>

      <Card style={{ gap: spacing.xs }}>
        <Text variant="label-sm" color="onSurfaceVariant">SELECTED LOCATION SUMMARY</Text>
        <Text variant="title-md" testID="location-summary">{crumb ? shortBreadcrumb(crumb) : 'Nothing selected yet'}</Text>
        {touched && !crumb ? <Text variant="label-sm" color="critical" accessibilityRole="alert">Choose a building, floor, department and zone.</Text> : null}
      </Card>

      <Button label="Confirm Location" size="xl" testID="confirm-location"
        onPress={() => { if (!crumb) { setTouched(true); return; } set({ breadcrumb: crumb }); router.push('/report/details'); }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  qr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  qrIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  search: { minHeight: touch.min, paddingLeft: 40, paddingRight: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineVariant, borderRadius: radius.DEFAULT, fontFamily: fonts.inter400, fontSize: 14, color: colors.onSurface },
});
