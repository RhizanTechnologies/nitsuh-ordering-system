import { Controller, Get, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { PrismaService } from '../prisma.service';
import { photoVersion, readStoredPhoto } from './photo-links';

/** Open without sign-in, because an <img> cannot send the staff token. It gives out food photos only. */
@Controller('menu')
export class MenuPhotoController {
  constructor(private prisma: PrismaService) {}

  @Get('items/:id/photo')
  async photo(@Param('id') id: string, @Query('v') version: string, @Res() res: Response) {
    const item = await this.prisma.menuItem.findUnique({ where: { id }, select: { imageUrl: true } });
    const photo = readStoredPhoto(item?.imageUrl);
    if (!photo) throw new NotFoundException('Photo not found');

    // A changed photo gets a new link, so an unchanged one can be kept for a year
    const current = version === photoVersion(item!.imageUrl!);
    res.set({
      'Content-Type': photo.type,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': current ? 'public, max-age=31536000, s-maxage=31536000, immutable' : 'public, max-age=60',
    });
    res.send(photo.bytes);
  }
}
