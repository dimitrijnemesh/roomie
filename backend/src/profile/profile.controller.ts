import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ApiAuthErrors, ApiErrorExamples, COMMON_ERRORS } from '../common/swagger/api-error-examples';
import { PhotoDto, ProfileDto } from './dto/profile.dto';
import { ReorderPhotosDto } from './dto/reorder-photos.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { MAX_PHOTO_BYTES, PhotosService } from './photos.service';
import { PROFILE_ERRORS as E } from './profile.examples';
import { ProfileService } from './profile.service';

@ApiTags('profile')
@ApiBearerAuth()
@Controller()
export class ProfileController {
  constructor(
    private readonly profile: ProfileService,
    private readonly photos: PhotosService,
  ) {}

  @Get('profile/me')
  @ApiOperation({ summary: 'Моя анкета' })
  @ApiResponse({ status: 200, type: ProfileDto })
  @ApiAuthErrors()
  getMine(@CurrentUser() user: User) {
    return this.profile.getMine(user);
  }

  @Put('profile/me')
  @ApiOperation({
    summary: 'Заповнити / оновити анкету',
    description: 'Можна надсилати частину полів. Коли заповнені вік, інститут, курс, звички і «що шукаю» — `onboarded` стає `true`.',
  })
  @ApiResponse({ status: 200, type: ProfileDto })
  @ApiErrorExamples(400, E.gender, E.birthDateInvalid, E.age, E.faculty, E.specialty, E.course, E.budget)
  @ApiAuthErrors()
  updateMine(@CurrentUser() user: User, @Body() dto: UpdateProfileDto) {
    return this.profile.updateMine(user, dto);
  }

  @Post('profile/me/photos')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @UseInterceptors(
    FileInterceptor('photo', { storage: memoryStorage(), limits: { fileSize: MAX_PHOTO_BYTES, files: 1, fields: 0 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { photo: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Додати фото', description: 'JPG / PNG / WEBP до 5 МБ, максимум 4. Повертає всі фото.' })
  @ApiResponse({ status: 201, type: [PhotoDto] })
  @ApiErrorExamples(400, E.photoRequired, E.photoInvalid, E.tooManyPhotos)
  @ApiAuthErrors()
  @ApiErrorExamples(413, E.photoTooBig)
  @ApiErrorExamples(429, COMMON_ERRORS.tooManyRequests)
  async addPhoto(@CurrentUser() user: User, @UploadedFile() file?: Express.Multer.File) {
    const photos = await this.photos.add(user, file);
    await this.profile.refreshOnboarded(user);
    return photos;
  }

  @Delete('profile/me/photos/:id')
  @ApiOperation({ summary: 'Видалити фото' })
  @ApiResponse({ status: 200, type: [PhotoDto] })
  @ApiAuthErrors()
  @ApiErrorExamples(404, E.photoNotFound)
  async removePhoto(@CurrentUser() user: User, @Param('id') id: string) {
    const photos = await this.photos.remove(user, id);
    await this.profile.refreshOnboarded(user);
    return photos;
  }

  @Put('profile/me/photos/order')
  @HttpCode(200)
  @ApiOperation({ summary: 'Змінити порядок фото', description: 'Перше фото стає головним.' })
  @ApiResponse({ status: 200, type: [PhotoDto] })
  @ApiErrorExamples(400, E.invalidOrder)
  @ApiAuthErrors()
  reorderPhotos(@CurrentUser() user: User, @Body() dto: ReorderPhotosDto) {
    return this.photos.reorder(user, dto.ids);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Публічна анкета іншого студента', description: 'Без пошти. Лише заповнені анкети.' })
  @ApiResponse({ status: 200, type: ProfileDto })
  @ApiAuthErrors()
  @ApiErrorExamples(404, E.userNotFound)
  getPublic(@Param('id') id: string) {
    return this.profile.getPublic(id);
  }
}
