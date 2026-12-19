import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { z } from 'zod';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { LocationsService } from './locations.service';

const name = z.string().trim().min(1).max(120);
const code = z.string().trim().min(1).max(40);
const building = z.object({ name, code, address: z.string().max(300).optional() });
const buildingPatch = building.partial();
const floor = z.object({ level: z.number().int().min(-10).max(200), name });
const floorPatch = floor.partial();
const dept = z.object({ name });
const zone = z.object({ name, code });
const zonePatch = zone.partial();
const resolve = z.object({ token: z.string().min(8).max(200) });
const uuid = () => new ParseUUIDPipe();

@Controller('locations')
export class LocationsController {
  constructor(private svc: LocationsService) {}

  @Get('tree') tree(@CurrentUser() u: AuthUser) { return this.svc.tree(u); }
  @Post('resolve-qr') @HttpCode(200)
  resolve(@CurrentUser() u: AuthUser, @Body(new ZodPipe(resolve)) b: z.infer<typeof resolve>) { return this.svc.resolveQr(u, b.token); }

  @RequirePermissions('location:manage') @Post('buildings')
  createBuilding(@CurrentUser() u: AuthUser, @Body(new ZodPipe(building)) b: z.infer<typeof building>) { return this.svc.createBuilding(u, b); }
  @RequirePermissions('location:manage') @Patch('buildings/:id')
  updateBuilding(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(buildingPatch)) b: z.infer<typeof buildingPatch>) { return this.svc.updateBuilding(u, id, b); }
  @RequirePermissions('location:manage') @Delete('buildings/:id') @HttpCode(204)
  deleteBuilding(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.deleteBuilding(u, id); }

  @RequirePermissions('location:manage') @Post('buildings/:id/floors')
  createFloor(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(floor)) b: z.infer<typeof floor>) { return this.svc.createFloor(u, id, b); }
  @RequirePermissions('location:manage') @Patch('floors/:id')
  updateFloor(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(floorPatch)) b: z.infer<typeof floorPatch>) { return this.svc.updateFloor(u, id, b); }
  @RequirePermissions('location:manage') @Delete('floors/:id') @HttpCode(204)
  deleteFloor(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.deleteFloor(u, id); }

  @RequirePermissions('location:manage') @Post('floors/:id/departments')
  createDepartment(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(dept)) b: z.infer<typeof dept>) { return this.svc.createDepartment(u, id, b); }
  @RequirePermissions('location:manage') @Patch('departments/:id')
  updateDepartment(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(dept.partial())) b: Partial<z.infer<typeof dept>>) { return this.svc.updateDepartment(u, id, b); }
  @RequirePermissions('location:manage') @Delete('departments/:id') @HttpCode(204)
  deleteDepartment(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.deleteDepartment(u, id); }

  @RequirePermissions('location:manage') @Post('departments/:id/zones')
  createZone(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(zone)) b: z.infer<typeof zone>) { return this.svc.createZone(u, id, b); }
  @RequirePermissions('location:manage') @Patch('zones/:id')
  updateZone(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string, @Body(new ZodPipe(zonePatch)) b: z.infer<typeof zonePatch>) { return this.svc.updateZone(u, id, b); }
  @RequirePermissions('location:manage') @Delete('zones/:id') @HttpCode(204)
  deleteZone(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.deleteZone(u, id); }

  @RequirePermissions('location:manage') @Get('zones/:id/qr')
  qr(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.getQr(u, id); }
  @RequirePermissions('location:manage') @Post('zones/:id/qr/rotate') @HttpCode(200)
  rotate(@CurrentUser() u: AuthUser, @Param('id', uuid()) id: string) { return this.svc.rotateQr(u, id); }
}
