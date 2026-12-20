import { Injectable, Logger } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { createReadStream, promises as fs } from 'fs';
import { dirname, join, resolve, sep } from 'path';
import { Readable } from 'stream';

export const OBJECT_STORAGE = 'OBJECT_STORAGE';

/** Private object storage. There is NO public URL: every read goes through the API, which authorizes it first. */
export interface ObjectStorage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
}

/** Development / tests only (ephemeral on most hosts). */
@Injectable()
export class LocalDiskStorage implements ObjectStorage {
  private root = resolve(process.env.STORAGE_LOCAL_DIR ?? './.storage');
  private path(key: string) {
    const p = resolve(join(this.root, key));
    if (!p.startsWith(this.root + sep)) throw new Error('invalid storage key'); // keys are server-generated; defense in depth
    return p;
  }
  async put(key: string, body: Buffer) { const p = this.path(key); await fs.mkdir(dirname(p), { recursive: true }); await fs.writeFile(p, body, { mode: 0o600 }); }
  async get(key: string) { const p = this.path(key); await fs.access(p); return createReadStream(p); }
  async delete(key: string) { await fs.rm(this.path(key), { force: true }); }
}

/** Any S3-compatible service, including Supabase Storage's S3 endpoint. Bucket must be PRIVATE. */
@Injectable()
export class S3Storage implements ObjectStorage {
  private log = new Logger('S3Storage');
  private client: S3Client; private bucket: string;
  constructor() {
    const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY } = process.env;
    if (!S3_BUCKET || !S3_ACCESS_KEY || !S3_SECRET_KEY) throw new Error('S3_BUCKET, S3_ACCESS_KEY and S3_SECRET_KEY are required when STORAGE_DRIVER=s3');
    this.bucket = S3_BUCKET;
    this.client = new S3Client({ region: S3_REGION || 'us-east-1', endpoint: S3_ENDPOINT || undefined, forcePathStyle: !!S3_ENDPOINT, credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY } });
  }
  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }
  async get(key: string) {
    const r = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return r.Body as Readable;
  }
  async delete(key: string) { await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key })); }
}

export function createStorage(): ObjectStorage {
  const driver = process.env.STORAGE_DRIVER ?? (process.env.NODE_ENV === 'production' ? 's3' : 'local');
  if (driver === 'local') {
    if (process.env.NODE_ENV === 'production') new Logger('Storage').warn('STORAGE_DRIVER=local in production: files will be lost on redeploy');
    return new LocalDiskStorage();
  }
  if (driver === 's3') return new S3Storage();
  throw new Error(`Unknown STORAGE_DRIVER "${driver}"`);
}
