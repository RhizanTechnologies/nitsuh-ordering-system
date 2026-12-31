import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { createHash } from 'crypto';
import { Observable, map } from 'rxjs';

/** Uploaded photos are stored inside the product as text. SVG is left out because it can carry scripts. */
const STORED_PHOTO = /^data:(image\/(?:jpeg|jpg|png|webp|gif|avif));base64,/i;
const PHOTO_LINK = /\/menu\/items\/[^/?#]+\/photo(?:[?#]|$)/;

export const photoVersion = (stored: string) => createHash('md5').update(stored).digest('hex').slice(0, 12);

/** True for a link made by this file, which must never be saved over the real photo. */
export const isPhotoLink = (value?: string | null) => !!value && PHOTO_LINK.test(value);

export function readStoredPhoto(stored?: string | null) {
  const match = stored?.match(STORED_PHOTO);
  if (!stored || !match) return null;
  return { type: match[1].toLowerCase(), bytes: Buffer.from(stored.slice(match[0].length), 'base64') };
}

/** Copies the response with each stored product photo replaced by a short link to it. */
export function withPhotoLinks(value: any, baseUrl: string): any {
  if (Array.isArray(value)) return value.map((v) => withPhotoLinks(v, baseUrl));
  // Dates, decimals and buffers are left as they are
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) return value;

  const copy: any = {};
  for (const key of Object.keys(value)) copy[key] = withPhotoLinks(value[key], baseUrl);
  if (typeof value.id === 'string' && typeof value.imageUrl === 'string' && STORED_PHOTO.test(value.imageUrl)) {
    copy.imageUrl = `${baseUrl}/menu/items/${value.id}/photo?v=${photoVersion(value.imageUrl)}`;
  }
  return copy;
}

/** Keeps photos out of every list, so the phone shows the menu first and loads the photos after. */
@Injectable()
export class PhotoLinksInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (context.getType() !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest();
    const first = (h: any) => String(h || '').split(',')[0].trim();
    const host = first(req.headers['x-forwarded-host']) || req.headers.host;
    const protocol = first(req.headers['x-forwarded-proto']) || req.protocol;
    return next.handle().pipe(map((body) => withPhotoLinks(body, `${protocol}://${host}`)));
  }
}
