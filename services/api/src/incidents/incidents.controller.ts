import { BadRequestException, Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { z } from 'zod';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { IncidentsService } from './incidents.service';

const CATEGORIES = ['FIRE_SMOKE','GAS_LEAK','ELECTRICAL','MACHINE_MALFUNCTION','WATER_LEAKAGE','CHEMICAL_SPILL','WORKPLACE_INJURY','STRUCTURAL_DAMAGE','PHYSICAL_HAZARD','NEAR_MISS','OTHER'] as const;
const SEVERITIES = ['LOW', 'HIGH', 'CRITICAL'] as const;
const STATUSES = ['SUBMITTED','ACKNOWLEDGED','UNDER_INVESTIGATION','ACTION_IN_PROGRESS','RESOLVED','REJECTED'] as const;

const create = z.object({
  category: z.enum(CATEGORIES), severity: z.enum(SEVERITIES), description: z.string().trim().max(4000).optional(),
  buildingId: z.string().uuid(), floorId: z.string().uuid(), departmentId: z.string().uuid(), zoneId: z.string().uuid(),
  reportedAt: z.coerce.date().optional(),
});
const listQuery = z.object({
  severity: z.enum(SEVERITIES).optional(), status: z.enum(STATUSES).optional(), buildingId: z.string().uuid().optional(),
  search: z.string().max(100).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
const suggest = z.object({ category: z.enum(CATEGORIES) });
const status = z.object({ status: z.enum(STATUSES), comment: z.string().trim().max(1000).optional(), resolutionDetails: z.string().trim().max(4000).optional() });
const assign = z.object({ teamId: z.string().uuid() });
const note = z.object({ body: z.string().trim().min(1).max(4000), isCorrectiveAction: z.boolean().default(false) });
const uuid = () => new ParseUUIDPipe();

@Controller('incidents')
export class IncidentsController {
  constructor(private svc: IncidentsService) {}

  @RequirePermissions('incident:assign') @Get('teams')
  teams(@CurrentUser() u: AuthUser) { return this.svc.listTeams(u); }

  @Get('severity-suggestion')
  suggestion(@Query(new ZodPipe(suggest)) q: z.infer<typeof suggest>) { return this.svc.suggestSeverity(q.category); }

  @RequirePermissions('incident:create') @Post()
  async create(@CurrentUser() u: AuthUser, @Headers('idempotency-key') key: string | undefined, @Body(new ZodPipe(create)) b: z.infer<typeof create>, @Res({ passthrough: true }) res: Response) {
    if (!key || key.length < 8 || key.length > 100) throw new BadRequestException('Idempotency-Key header (8-100 chars) is required');
    const r = await this.svc.create(u, key, b);
    res.status(r.created ? 201 : 200);
    return r.incident;
  }

  @Get('mine') mine(@CurrentUser() u: AuthUser, @Query(new ZodPipe(listQuery)) q: z.infer<typeof listQuery>) { return this.svc.list(u, q, true); }
  @Get() list(@CurrentUser() u: AuthUser, @Query(new ZodPipe(listQuery)) q: z.infer<typeof listQuery>) { return this.svc.list(u, q); }
  @Get(':id') get(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.get(u, id); }

  @RequirePermissions('incident:acknowledge') @Post(':id/acknowledge')
  ack(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.acknowledge(u, id); }
  @RequirePermissions('incident:update_status') @Post(':id/status')
  status(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(status)) b: z.infer<typeof status>) { return this.svc.changeStatus(u, id, b.status, b.comment, b.resolutionDetails); }
  @RequirePermissions('incident:assign') @Post(':id/assign')
  assign(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(assign)) b: z.infer<typeof assign>) { return this.svc.assignTeam(u, id, b.teamId); }
  @RequirePermissions('incident:note') @Post(':id/notes')
  note(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(note)) b: z.infer<typeof note>) { return this.svc.addNote(u, id, b.body, b.isCorrectiveAction); }
}
