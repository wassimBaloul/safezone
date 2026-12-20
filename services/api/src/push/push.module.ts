import { Global, Module } from '@nestjs/common';
import { OutboxWorker } from './outbox.worker';
import { ExpoPushProvider, PUSH_PROVIDER } from './push.provider';

@Global()
@Module({
  providers: [{ provide: PUSH_PROVIDER, useClass: ExpoPushProvider }, OutboxWorker],
  exports: [PUSH_PROVIDER, OutboxWorker],
})
export class PushModule {}
