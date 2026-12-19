import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { AuthUser } from '../common/auth-user';
import { CurrentUser } from '../common/decorators';
import { NotificationsService } from './notifications.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private svc: NotificationsService) {}
  @Get() async list(@CurrentUser() u: AuthUser) { return { unread: await this.svc.unreadCount(u.id), items: await this.svc.listMine(u.id) }; }
  @Post('read-all') @HttpCode(204) async readAll(@CurrentUser() u: AuthUser) { await this.svc.markAllRead(u.id); }
  @Post(':id/read') @HttpCode(204) async read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { await this.svc.markRead(u.id, id); }
}
