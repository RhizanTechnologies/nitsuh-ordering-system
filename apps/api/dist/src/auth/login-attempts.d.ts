import { PrismaService } from '../prisma.service';
export declare function getClientIp(req: any): string;
export declare function registerLoginAttempt(prisma: PrismaService, userId: string, ip: string): Promise<void>;
export declare function clearLoginAttempts(prisma: PrismaService, userId: string, ip?: string): Promise<void>;
