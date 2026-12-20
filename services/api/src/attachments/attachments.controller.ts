import { Controller, Get, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { AuthUser } from '../common/auth-user';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { AttachmentsService } from './attachments.service';
import { MAX_VIDEO_BYTES } from './media-type';

@Controller()
export class AttachmentsController {
  constructor(private svc: AttachmentsService) {}

  @RequirePermissions('incident:create') @Throttle({ default: { limit: 40, ttl: 60_000 } })
  @Post('incidents/:id/attachments')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_VIDEO_BYTES, files: 1 } })) // memory storage; size re-checked per type
  upload(@CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.svc.upload(u, id, file);
  }

  @Get('attachments/:id')
  async download(@CurrentUser() u: AuthUser, @Param('id', new ParseUUIDPipe()) id: string, @Res() res: Response) {
    const f = await this.svc.open(u, id);
    res.set({
      'Content-Type': f.mimeType, 'Content-Length': String(f.size), 'Content-Disposition': `inline; filename="${f.name.replace(/"/g, '')}"`,
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'; sandbox",
    });
    f.stream.on('error', () => res.destroy()).pipe(res);
  }
}
