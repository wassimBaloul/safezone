import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { CreatedIncident, IncidentCategory, Severity } from '@/api/types';
import type { PendingAttachment } from '@/offline/queue';

export interface ReportDraft {
  category?: IncidentCategory; severity?: Severity;
  buildingId?: string; floorId?: string; departmentId?: string; zoneId?: string; breadcrumb?: string; qrVerified?: boolean;
  description: string; notes: string; attachments: PendingAttachment[];
}
export type SubmitResult =
  | { status: 'sent'; incident: CreatedIncident; pendingAttachments: number }
  | { status: 'queued'; severity: Severity; label: string; breadcrumb: string };

const KEY = 'sz.draft';
export const EMPTY_DRAFT: ReportDraft = { description: '', notes: '', attachments: [] };

interface Ctx { draft: ReportDraft; set(patch: Partial<ReportDraft>): void; clear(): Promise<void>; result: SubmitResult | null; setResult(r: SubmitResult | null): void; ready: boolean }
const C = createContext<Ctx | null>(null);

/** The report-in-progress survives screen changes AND the app being killed (local draft storage). */
export function ReportDraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<ReportDraft>(EMPTY_DRAFT);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [ready, setReady] = useState(false);
  const skipSave = useRef(true);

  useEffect(() => { AsyncStorage.getItem(KEY).then((raw) => { if (raw) { try { setDraft({ ...EMPTY_DRAFT, ...JSON.parse(raw) }); } catch { /* ignore corrupt draft */ } } setReady(true); }); }, []);
  useEffect(() => { if (!ready) return; if (skipSave.current) { skipSave.current = false; return; } AsyncStorage.setItem(KEY, JSON.stringify(draft)); }, [draft, ready]);

  const value: Ctx = {
    draft, ready, result, setResult,
    set: (patch) => setDraft((d) => ({ ...d, ...patch })),
    clear: async () => { setDraft(EMPTY_DRAFT); await AsyncStorage.removeItem(KEY); },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
export function useDraft() { const v = useContext(C); if (!v) throw new Error('useDraft outside ReportDraftProvider'); return v; }
