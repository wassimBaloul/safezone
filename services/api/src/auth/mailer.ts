import { Injectable, Logger } from '@nestjs/common';
import { env } from '../config/env';

/**
 * Password-reset delivery. NO real email/SMS provider is implemented yet.
 * In development the reset token is logged so the flow can be exercised;
 * in production nothing is sent and a warning is logged (token never logged).
 */
@Injectable()
export class Mailer {
  private log = new Logger('Mailer');
  async sendPasswordReset(email: string, token: string) {
    if (env().NODE_ENV === 'production') {
      this.log.warn(`Password reset requested for ${email} but no mail provider is configured`);
      return;
    }
    this.log.log(`[dev only] password reset token for ${email}: ${token}`);
  }
}
