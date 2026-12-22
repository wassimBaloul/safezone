import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '@/api/client';
import IncidentScreen from '../app/incident/[id]';
import { incidentDetail } from './fixtures';

const mockGet = jest.fn(); const mockPost = jest.fn();
let mockPerms: string[] = [];
jest.mock('@/api/client', () => ({ ...jest.requireActual('@/api/client'), api: { get: (...a: any[]) => mockGet(...a), post: (...a: any[]) => mockPost(...a) } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ user: { id: 'x' }, can: (p: string) => mockPerms.includes(p) }) }));
const params = () => (require('expo-router') as any).useLocalSearchParams as jest.Mock;
const MANAGER = ['incident:acknowledge', 'incident:assign', 'incident:update_status', 'incident:note', 'incident:resolve', 'emergency:view'];
beforeEach(() => { jest.clearAllMocks(); params().mockReturnValue({ id: 'inc1' }); mockPerms = MANAGER; });

describe('Incident screen', () => {
  it('a reporter (no incident permissions) gets a read-only view with the audit trail', async () => {
    mockPerms = ['incident:create'];
    mockGet.mockResolvedValue(incidentDetail());
    await render(<IncidentScreen />);
    expect(await screen.findByText('INC-2026-0419')).toBeTruthy();
    expect(screen.getByText('Audit History')).toBeTruthy();
    expect(screen.queryByTestId('actions-panel')).toBeNull();
  });

  it('manager: acknowledge calls the API and the screen shows the server\'s new state', async () => {
    mockGet.mockResolvedValue(incidentDetail());
    mockPost.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED' }));
    await render(<IncidentScreen />);
    await fireEvent.press(await screen.findByTestId('act-acknowledge'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/incidents/inc1/acknowledge'));
    await waitFor(() => expect(screen.queryByTestId('act-acknowledge')).toBeNull());   // no longer offered once acknowledged
    expect(screen.getByTestId('act-resolve')).toBeTruthy();
  });

  it('resolving a CRITICAL incident warns it does not end the emergency, and requires resolution details', async () => {
    mockGet.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED' }));
    mockPost.mockResolvedValue(incidentDetail({ status: 'RESOLVED', resolutionDetails: 'Valve replaced.' }));
    await render(<IncidentScreen />);
    await fireEvent.press(await screen.findByTestId('act-resolve'));
    expect(screen.getByText('Resolve Critical Incident?')).toBeTruthy();
    expect(screen.getByText(/does NOT end the emergency broadcast/)).toBeTruthy();
    expect(screen.getByTestId('modal-confirm').props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    expect(mockPost).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('resolution-input'), 'Valve replaced.');
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/incidents/inc1/status', { status: 'RESOLVED', resolutionDetails: 'Valve replaced.', comment: undefined }));
    expect(await screen.findByText('Valve replaced.')).toBeTruthy();
  });

  it('a server rejection is shown inside the dialog and nothing changes', async () => {
    mockGet.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED' }));
    mockPost.mockRejectedValue(new ApiError(409, 'Incident was changed by someone else; reload and retry'));
    await render(<IncidentScreen />);
    await fireEvent.press(await screen.findByTestId('act-resolve'));
    await fireEvent.changeText(screen.getByTestId('resolution-input'), 'done');
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    expect(await screen.findByTestId('modal-error')).toHaveTextContent(/changed by someone else/);
  });

  it('assigns a team chosen from the organization\'s list', async () => {
    mockGet.mockImplementation(async (url: string) => (url === '/incidents/teams' ? [{ id: 't1', name: 'Hazmat Response' }, { id: 't2', name: 'Maint. Team A' }] : incidentDetail({ status: 'ACKNOWLEDGED' })));
    mockPost.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED', teams: [{ id: 't1', name: 'Hazmat Response' }] }));
    await render(<IncidentScreen />);
    await fireEvent.press(await screen.findByTestId('act-assign'));
    await fireEvent.press(await screen.findByTestId('select-team'));
    await fireEvent.press(await screen.findByTestId('option-t1'));
    await fireEvent.press(screen.getByTestId('modal-confirm'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/incidents/inc1/assign', { teamId: 't1' }));
    expect(await screen.findByText('Hazmat Response')).toBeTruthy();
  });

  it('saves an investigation note flagged as a corrective action', async () => {
    mockGet.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED' }));
    mockPost.mockResolvedValue(incidentDetail({ status: 'ACKNOWLEDGED', notes: [{ id: 'n1', body: 'Valve V-14 isolated', isCorrectiveAction: true, createdAt: new Date().toISOString(), authorName: 'Elena Rostova' }] }));
    await render(<IncidentScreen />);
    await fireEvent.changeText(await screen.findByTestId('note-input'), '  Valve V-14 isolated ');
    await fireEvent.press(screen.getByTestId('corrective-toggle'));
    await fireEvent.press(screen.getByTestId('note-save'));
    await waitFor(() => expect(mockPost).toHaveBeenCalledWith('/incidents/inc1/notes', { body: 'Valve V-14 isolated', isCorrectiveAction: true }));
    expect(await screen.findByText(/Elena Rostova .* Corrective action/)).toBeTruthy();
  });

  it('closed incidents offer no workflow buttons', async () => {
    mockGet.mockResolvedValue(incidentDetail({ status: 'RESOLVED', resolutionDetails: 'Fixed' }));
    await render(<IncidentScreen />);
    await screen.findByText('RESOLUTION');
    for (const t of ['act-acknowledge', 'act-resolve', 'act-reject', 'act-assign', 'act-status']) expect(screen.queryByTestId(t)).toBeNull();
  });

  it('links a manager to the emergency console, not the worker alert', async () => {
    mockGet.mockResolvedValue(incidentDetail());
    await render(<IncidentScreen />);
    await fireEvent.press(await screen.findByTestId('emergency-link'));
    expect(((require('expo-router') as any).__router.push as jest.Mock)).toHaveBeenCalledWith('/emergency/console/em1');
  });
});
