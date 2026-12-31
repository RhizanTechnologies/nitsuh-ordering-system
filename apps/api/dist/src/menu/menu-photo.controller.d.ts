import type { Response } from 'express';
import { PrismaService } from '../prisma.service';
export declare class MenuPhotoController {
    private prisma;
    constructor(prisma: PrismaService);
    photo(id: string, version: string, res: Response): Promise<void>;
}
