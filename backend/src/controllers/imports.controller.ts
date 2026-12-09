import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { type AuthUser, CurrentUser } from '../decorators/current-user.decorator.js';
import { CreateImportFields, PreviewImportFields } from '../dto/import.dto.js';
import { MAX_UPLOAD_BYTES } from '../services/csv-reader.js';
import { ImportsService } from '../services/imports.service.js';

const upload = FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });
const UPLOAD_LIMIT = { default: { limit: 20, ttl: 60_000 } };

@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Throttle(UPLOAD_LIMIT)
  @HttpCode(200)
  @Post('preview')
  @UseInterceptors(upload)
  preview(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: PreviewImportFields,
  ) {
    return this.imports.preview(user.id, file, body.accountId, body.mapping);
  }

  /** 202 Accepted: the work continues in the background; poll GET /imports/:id for progress. */
  @Throttle(UPLOAD_LIMIT)
  @HttpCode(202)
  @Post()
  @UseInterceptors(upload)
  create(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: CreateImportFields,
  ) {
    return this.imports.create(user.id, file, body.accountId, body.mapping);
  }

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.imports.list(user.id);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.imports.get(user.id, id);
  }

  @HttpCode(200)
  @Post(':id/rollback')
  rollback(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.imports.rollback(user.id, id);
  }
}
