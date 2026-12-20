import { Injectable } from '@nestjs/common';
import { Namespace } from 'socket.io';

export const rooms = {
  user: (id: string) => `user:${id}`,
  incidentsOrg: (orgId: string) => `incidents:org:${orgId}`,
  incidentsBuilding: (buildingId: string) => `incidents:bld:${buildingId}`,
  emergencyBuilding: (buildingId: string) => `emergency:bld:${buildingId}`,
};

/**
 * Publishes realtime SIGNALS. WebSockets are a delivery mechanism, never the source of truth: payloads are small and
 * clients re-read authoritative state over the authenticated REST API (which re-checks scope). Call only AFTER the
 * database transaction has committed.
 */
@Injectable()
export class RealtimeService {
  private ns?: Namespace;
  attach(ns: Namespace) { this.ns = ns; }

  emit(targets: string[], event: string, payload: Record<string, unknown>) {
    const unique = [...new Set(targets)];
    // IMPORTANT: Socket.IO's `to([])` addresses EVERYONE. An empty target list must mean "nobody".
    if (!this.ns || unique.length === 0) return;
    this.ns.to(unique).emit(event, { ...payload, at: new Date().toISOString() });
  }

  /** Used when an account is deactivated so a live socket cannot outlive the account. */
  disconnectUser(userId: string) { this.ns?.in(rooms.user(userId)).disconnectSockets(true); }
}
