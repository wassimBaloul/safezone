import { OnGatewayConnection, OnGatewayInit, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Namespace, Socket } from 'socket.io';
import { AuthUser } from '../common/auth-user';
import { JwtAuthGuard } from '../common/guards';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService, rooms } from './realtime.service';

@WebSocketGateway({ namespace: '/realtime', cors: { origin: false } })
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer() server: Namespace;
  constructor(private guard: JwtAuthGuard, private jwt: JwtService, private prisma: PrismaService, private rt: RealtimeService) {}

  afterInit() { this.rt.attach(this.server); }

  /** Rooms are derived from the DATABASE for the authenticated user. The client can never ask to join a room. */
  private async roomsFor(u: AuthUser): Promise<string[]> {
    const out = [rooms.user(u.id)];
    if (u.permissions.has('incident:read:all')) out.push(rooms.incidentsOrg(u.organizationId));
    const buildingIds = u.allBuildings
      ? (await this.prisma.building.findMany({ where: { organizationId: u.organizationId }, select: { id: true } })).map((b) => b.id)
      : u.buildingIds;
    for (const b of buildingIds) {
      if (u.permissions.has('incident:read:building')) out.push(rooms.incidentsBuilding(b));
      if (u.permissions.has('emergency:view')) out.push(rooms.emergencyBuilding(b));
    }
    return out;
  }

  async handleConnection(client: Socket) {
    try {
      const token = client.handshake.auth?.token;
      if (typeof token !== 'string') throw new Error('no token');
      const { exp } = await this.jwt.verifyAsync<{ exp: number }>(token, { algorithms: ['HS256'] });
      const user = await this.guard.authenticate(token); // re-loads the user: inactive / deleted accounts are refused
      await client.join(await this.roomsFor(user));
      client.data.userId = user.id;
      // A socket may not outlive the access token that opened it; the app refreshes its token and reconnects.
      const timer = setTimeout(() => client.disconnect(true), Math.min(Math.max(exp * 1000 - Date.now(), 0), 2 ** 31 - 1));
      client.once('disconnect', () => clearTimeout(timer));
      client.emit('ready', { userId: user.id, serverTime: new Date().toISOString() });
    } catch {
      client.emit('unauthorized');
      client.disconnect(true);
    }
  }
}
