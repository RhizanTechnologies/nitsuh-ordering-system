import { Strategy } from 'passport-jwt';
import { PrismaService } from '../prisma.service';
declare const JwtStrategy_base: new (...args: any[]) => Strategy;
export declare class JwtStrategy extends JwtStrategy_base {
    private prisma;
    constructor(prisma: PrismaService);
    validate(payload: any): Promise<{
        role: string;
        id: string;
        name: string;
        isActive: boolean;
        email: string;
        customRole: string;
        avatarUrl: string;
    }>;
}
export {};
