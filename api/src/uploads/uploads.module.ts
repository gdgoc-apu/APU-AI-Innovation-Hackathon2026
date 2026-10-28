import { Module } from '@nestjs/common'
import { AuthModule } from '../auth/auth.module'
import { FILE_ACCESS, SupabaseFileAccess } from './file-access'
import { S3Storage, STORAGE } from './s3-storage'
import { UploadsController } from './uploads.controller'
import { UploadsService } from './uploads.service'

@Module({
  imports: [AuthModule],
  controllers: [UploadsController],
  providers: [
    UploadsService,
    { provide: STORAGE, useClass: S3Storage },
    { provide: FILE_ACCESS, useClass: SupabaseFileAccess },
  ],
  exports: [STORAGE],
})
export class UploadsModule {}
