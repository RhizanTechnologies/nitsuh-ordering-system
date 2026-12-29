import { AuthService } from './auth.service';
export declare class AuthController {
    private authService;
    constructor(authService: AuthService);
    login(req: any, body: {
        email?: string;
        identifier?: string;
        password: string;
    }): Promise<{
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
    loginWithPin(req: any, body: {
        pin: string;
        userId: string;
    }): Promise<{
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
    getMe(req: any): Promise<any>;
    getStaff(): Promise<{
        role: string;
        id: string;
        name: string;
        employeeCode: string;
        customRole: string;
        avatarUrl: string;
    }[]>;
}
