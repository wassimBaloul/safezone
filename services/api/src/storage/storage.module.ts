import { Global, Module } from '@nestjs/common';
import { createStorage, OBJECT_STORAGE } from './object-storage';

@Global()
@Module({ providers: [{ provide: OBJECT_STORAGE, useFactory: createStorage }], exports: [OBJECT_STORAGE] })
export class StorageModule {}
