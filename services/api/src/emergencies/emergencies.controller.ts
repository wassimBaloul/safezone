import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { EmergenciesService } from './emergencies.service';

const instr = z.object({ instructions: z.string().trim().min(1).max(2000) });
const clear = z.object({ message: z.string().trim().max(1000).optional() });
const uuid = () => new ParseUUIDPipe();

@Controller('emergencies')
export class EmergenciesController {
  constructor(private svc: EmergenciesService) {}

  @Get('active') active(@CurrentUser() u: AuthUser) { return this.svc.active(u); }
  @Get('recent-resolved') recent(@CurrentUser() u: AuthUser) { return this.svc.recentlyResolved(u); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.get(u, id); }

  @RequirePermissions('emergency:acknowledge') @Post(':id/ack') @HttpCode(200)
  ack(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.acknowledge(u, id); }

  @RequirePermissions('emergency:update') @Post(':id/instructions') @HttpCode(200)
  instructions(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(instr)) b: z.infer<typeof instr>) { return this.svc.updateInstructions(u, id, b.instructions); }

  @RequirePermissions('emergency:all_clear') @Post(':id/all-clear') @HttpCode(200)
  allClear(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(clear)) b: z.infer<typeof clear>) { return this.svc.allClear(u, id, b.message); }
}
