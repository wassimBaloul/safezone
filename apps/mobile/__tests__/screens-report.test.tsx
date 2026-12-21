import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Submitted from '../app/report/submitted';
import SelectSeverity from '../app/report/severity';
import { emergency, workerUser } from './fixtures';

const mockGet = jest.fn();
let mockResult: any = null; let mockDraft: any = { description: '', notes: '', attachments: [] };
const mockSet = jest.fn();
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), api: { get: (...a: any[]) => mockGet(...a) } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ user: (require('./fixtures') as any).workerUser }), homeFor: () => '/(worker)/home' }));
jest.mock('@/report/draft', () => ({ useDraft: () => ({ result: mockResult, setResult: jest.fn(), draft: mockDraft, set: mockSet }) }));
const router = () => (require('expo-router') as any).__router;
beforeEach(() => jest.clearAllMocks());

const sent = (severity: 'CRITICAL' | 'LOW', em: boolean) => ({ status: 'sent', pendingAttachments: 0, incident: {
  id: 'inc1', reference: 'INC-2026-0419', category: 'GAS_LEAK', categoryLabel: 'Gas Leak', severity, status: 'SUBMITTED', createdAt: new Date().toISOString(),
  location: { buildingId: 'b1', breadcrumb: 'Building A — Main Assembly • Floor 2 — Upper Production • Production • Zone 04 — Gas Manifold' }, emergency: em ? { id: 'em1', state: 'CREATED' } : null } });

describe('Submitted screen', () => {
  it('server-confirmed critical report: shows the reference and an HONEST broadcast message', async () => {
    mockResult = sent('CRITICAL', true); mockGet.mockResolvedValue(emergency({ targetedCount: 6 }));
    await render(<Submitted />);
    expect(screen.getByTestId('reference').props.children).toBe('INC-2026-0419');
    expect(screen.getByText('Report Submitted')).toBeTruthy();
    expect(await screen.findByText(/6 people assigned to Building A are being alerted/)).toBeTruthy();
    expect(screen.getByText(/not guaranteed to reach every device/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('view-alert'));
    expect(router().push).toHaveBeenCalledWith('/emergency/em1');
  });

  it('non-critical report has no broadcast card or alert button', async () => {
    mockResult = sent('LOW', false);
    await render(<Submitted />);
    expect(screen.queryByTestId('broadcast-card')).toBeNull(); expect(screen.queryByTestId('view-alert')).toBeNull();
  });

  it('TEST H (UI): an offline report is NEVER shown as submitted', async () => {
    mockResult = { status: 'queued', severity: 'LOW', label: 'Machine Malfunction', breadcrumb: 'Building A • Floor 2 • Production • Zone 02' };
    await render(<Submitted />);
    expect(screen.getByTestId('queued-title').props.children).toBe('Saved on this device');
    expect(screen.queryByText('Report Submitted')).toBeNull(); expect(screen.queryByTestId('reference')).toBeNull();
    expect(screen.queryByTestId('offline-critical')).toBeNull();
  });

  it('an offline CRITICAL report says no alert was sent and shows the configured emergency procedure', async () => {
    mockResult = { status: 'queued', severity: 'CRITICAL', label: 'Gas Leak', breadcrumb: 'Building A • Floor 2 • Production • Zone 04' };
    await render(<Submitted />);
    expect(screen.getByText('NO ALERT HAS BEEN SENT')).toBeTruthy();
    expect(screen.getByTestId('offline-procedure').props.children).toBe(workerUser.organization.emergencyOfflineProcedure);
  });
});

describe('Severity step', () => {
  it('pre-selects the system recommendation but lets the worker choose another level', async () => {
    mockDraft = { category: 'GAS_LEAK', description: '', notes: '', attachments: [] };
    await render(<SelectSeverity />);
    expect(screen.getByText('Recommended: CRITICAL')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('severity-HIGH'));
    expect(mockSet).toHaveBeenCalledWith({ severity: 'HIGH' });
    await fireEvent.press(screen.getByTestId('confirm-severity'));
    expect(router().push).toHaveBeenCalledWith('/report/location');
  });
});
