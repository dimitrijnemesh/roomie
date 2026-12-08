import { Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import sharp from 'sharp';
import { ApiException } from '../common/exceptions/api.exception';
import { PrismaService } from '../prisma/prisma.service';
import { PhotoDto } from './dto/profile.dto';
import { publicUrl, removeFile, saveFile } from './photos.storage';

export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ALLOWED_FORMATS = ['jpeg', 'png', 'webp', 'heif'];

/**
 * Profile photos: 1–4 per user, stored as files on disk, ordered by `position`.
 * The photo at position 0 is the main one — it is shown on the feed card and in the match list.
 * Positions are always 0, 1, 2… without gaps, so "first" never depends on what was deleted.
 */
@Injectable()
export class PhotosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The user's photos in display order.
   *
   * @param userId - whose photos
   * @returns id and public URL of each photo, the main one first
   */
  async list(userId: string): Promise<PhotoDto[]> {
    const photos = await this.prisma.photo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
    return photos.map((p) => ({ id: p.id, url: publicUrl(p.file) }));
  }

  /**
   * Adds a photo at the end of the list.
   *
   * The upload is decoded and re-encoded to WEBP: anything that is not a real image is rejected
   * (a renamed .exe won't pass), and EXIF data — e.g. GPS location from phones — is dropped, so
   * a photo never reveals where a student lives. Big photos are shrunk to fit 1080×1350.
   * The 5 MB limit is checked earlier by the upload interceptor (413).
   *
   * @param user - the owner, from the JWT guard
   * @param file - the uploaded file from the `photo` form field
   * @returns all of the user's photos after the upload
   * @throws ApiException 400 `PHOTO_REQUIRED` — no file in the request
   * @throws ApiException 400 `TOO_MANY_PHOTOS` — the user already has 4 photos
   * @throws ApiException 400 `PHOTO_INVALID` — not a JPG, PNG, WEBP or HEIF image
   */
  async add(user: User, file?: Express.Multer.File): Promise<PhotoDto[]> {
    if (!file?.buffer?.length) throw new ApiException(400, 'PHOTO_REQUIRED', 'Обери фото', 'photo');

    const count = await this.prisma.photo.count({ where: { userId: user.id } });
    if (count >= MAX_PHOTOS) throw new ApiException(400, 'TOO_MANY_PHOTOS', `Максимум ${MAX_PHOTOS} фото`, 'photo');

    let webp: Buffer;
    try {
      const image = sharp(file.buffer, { limitInputPixels: 40_000_000 });
      const { format } = await image.metadata();
      if (!format || !ALLOWED_FORMATS.includes(format)) throw new Error('format');
      webp = await image
        .rotate() // respect phone orientation before EXIF is dropped
        .resize(1080, 1350, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82 })
        .toBuffer();
    } catch {
      throw new ApiException(400, 'PHOTO_INVALID', 'Це не схоже на фото. Підходять JPG, PNG або WEBP', 'photo');
    }

    const name = await saveFile(webp, 'webp');
    await this.prisma.photo.create({ data: { userId: user.id, file: name, position: count } });
    return this.list(user.id);
  }

  /**
   * Deletes one of the user's own photos — the database row and the file — and closes the gap
   * in positions, so if the main photo is deleted, the next one becomes main.
   *
   * @param user - the owner, from the JWT guard
   * @param photoId - id of the photo
   * @returns the remaining photos in order
   * @throws ApiException 404 `PHOTO_NOT_FOUND` — no such photo, or it belongs to someone else
   *   (the same answer, so ids of other people's photos can't be probed)
   */
  async remove(user: User, photoId: string): Promise<PhotoDto[]> {
    const photo = await this.prisma.photo.findFirst({ where: { id: photoId, userId: user.id } });
    if (!photo) throw new ApiException(404, 'PHOTO_NOT_FOUND', 'Фото не знайдено');

    await this.prisma.photo.delete({ where: { id: photo.id } });
    await removeFile(photo.file);
    await this.renumber(user.id);
    return this.list(user.id);
  }

  /**
   * Sets a new order of the user's photos; the first one becomes the main photo.
   *
   * The list must contain every photo of the user exactly once. Otherwise a request could
   * move someone else's photo or leave one without a position. All positions change in one
   * transaction, so the order is never half-applied.
   *
   * @param user - the owner, from the JWT guard
   * @param ids - ids of all the user's photos in the new order
   * @returns the photos in the new order
   * @throws ApiException 400 `INVALID_ORDER` (field `ids`) — a photo is missing, repeated or not the user's
   */
  async reorder(user: User, ids: string[]): Promise<PhotoDto[]> {
    const photos = await this.prisma.photo.findMany({ where: { userId: user.id } });
    const mine = new Set(photos.map((p) => p.id));
    if (ids.length !== photos.length || new Set(ids).size !== ids.length || !ids.every((id) => mine.has(id))) {
      throw new ApiException(400, 'INVALID_ORDER', 'Невірний порядок фото', 'ids');
    }
    await this.prisma.$transaction(ids.map((id, position) => this.prisma.photo.update({ where: { id }, data: { position } })));
    return this.list(user.id);
  }

  private async renumber(userId: string) {
    const photos = await this.prisma.photo.findMany({ where: { userId }, orderBy: { position: 'asc' } });
    await this.prisma.$transaction(
      photos.map((p, position) => this.prisma.photo.update({ where: { id: p.id }, data: { position } })),
    );
  }
}
