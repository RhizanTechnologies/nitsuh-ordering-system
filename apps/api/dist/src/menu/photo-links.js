"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PhotoLinksInterceptor = exports.isPhotoLink = exports.photoVersion = void 0;
exports.readStoredPhoto = readStoredPhoto;
exports.withPhotoLinks = withPhotoLinks;
const common_1 = require("@nestjs/common");
const crypto_1 = require("crypto");
const rxjs_1 = require("rxjs");
const STORED_PHOTO = /^data:(image\/(?:jpeg|jpg|png|webp|gif|avif));base64,/i;
const PHOTO_LINK = /\/menu\/items\/[^/?#]+\/photo(?:[?#]|$)/;
const photoVersion = (stored) => (0, crypto_1.createHash)('md5').update(stored).digest('hex').slice(0, 12);
exports.photoVersion = photoVersion;
const isPhotoLink = (value) => !!value && PHOTO_LINK.test(value);
exports.isPhotoLink = isPhotoLink;
function readStoredPhoto(stored) {
    const match = stored?.match(STORED_PHOTO);
    if (!stored || !match)
        return null;
    return { type: match[1].toLowerCase(), bytes: Buffer.from(stored.slice(match[0].length), 'base64') };
}
function withPhotoLinks(value, baseUrl) {
    if (Array.isArray(value))
        return value.map((v) => withPhotoLinks(v, baseUrl));
    if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype)
        return value;
    const copy = {};
    for (const key of Object.keys(value))
        copy[key] = withPhotoLinks(value[key], baseUrl);
    if (typeof value.id === 'string' && typeof value.imageUrl === 'string' && STORED_PHOTO.test(value.imageUrl)) {
        copy.imageUrl = `${baseUrl}/menu/items/${value.id}/photo?v=${(0, exports.photoVersion)(value.imageUrl)}`;
    }
    return copy;
}
let PhotoLinksInterceptor = class PhotoLinksInterceptor {
    intercept(context, next) {
        if (context.getType() !== 'http')
            return next.handle();
        const req = context.switchToHttp().getRequest();
        const first = (h) => String(h || '').split(',')[0].trim();
        const host = first(req.headers['x-forwarded-host']) || req.headers.host;
        const protocol = first(req.headers['x-forwarded-proto']) || req.protocol;
        return next.handle().pipe((0, rxjs_1.map)((body) => withPhotoLinks(body, `${protocol}://${host}`)));
    }
};
exports.PhotoLinksInterceptor = PhotoLinksInterceptor;
exports.PhotoLinksInterceptor = PhotoLinksInterceptor = __decorate([
    (0, common_1.Injectable)()
], PhotoLinksInterceptor);
//# sourceMappingURL=photo-links.js.map