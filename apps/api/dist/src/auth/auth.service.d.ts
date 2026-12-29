import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';
export declare const DEFAULT_PASSWORDS: string[];
export declare class AuthService {
    private prisma;
    private jwtService;
    constructor(prisma: PrismaService, jwtService: JwtService);
    loginWithPassword(identifier: string, pass: string, ip: string): Promise<{
        accessToken: string;
        user: {
            id: string;
            name: string;
            employeeCode: string;
            email: string;
            role: string;
            avatarUrl: string;
        };
    }>;
    loginWithPin(pin: string, userId: string, ip: string): Promise<{
        accessToken: string;
        user: {
            id: string;
            name: string;
            employeeCode: string;
            email: string;
            role: string;
            avatarUrl: string;
        };
    }>;
    getStaffList(): Promise<{
        role: string;
        id: string;
        name: string;
        employeeCode: string;
        customRole: string;
        avatarUrl: string;
    }[]>;
}
