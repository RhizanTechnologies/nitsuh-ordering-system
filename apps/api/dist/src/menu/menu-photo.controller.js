"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.MenuPhotoController = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma.service");
const photo_links_1 = require("./photo-links");
let MenuPhotoController = class MenuPhotoController {
    constructor(prisma) {
        this.prisma = prisma;
    }
    async photo(id, version, res) {
        const item = await this.prisma.menuItem.findUnique({ where: { id }, select: { imageUrl: true } });
        const photo = (0, photo_links_1.readStoredPhoto)(item?.imageUrl);
        if (!photo)
            throw new common_1.NotFoundException('Photo not found');
        const current = version === (0, photo_links_1.photoVersion)(item.imageUrl);
        res.set({
            'Content-Type': photo.type,
            'X-Content-Type-Options': 'nosniff',
            'Cache-Control': current ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'public, max-age=60',
        });
        res.send(photo.bytes);
    }
};
exports.MenuPhotoController = MenuPhotoController;
__decorate([
    (0, common_1.Get)('items/:id/photo'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Query)('v')),
    __param(2, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, Object]),
    __metadata("design:returntype", Promise)
], MenuPhotoController.prototype, "photo", null);
exports.MenuPhotoController = MenuPhotoController = __decorate([
    (0, common_1.Controller)('menu'),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], MenuPhotoController);
//# sourceMappingURL=menu-photo.controller.js.map