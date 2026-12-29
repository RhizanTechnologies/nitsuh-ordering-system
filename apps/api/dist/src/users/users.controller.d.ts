import { UsersService, CreateUserDto, UpdateUserDto } from './users.service';
export declare class UsersController {
    private usersService;
    constructor(usersService: UsersService);
    getStaffDirectory(): Promise<{
        role: import("@prisma/client").$Enums.UserRole;
        id: string;
        name: string;
        isActive: boolean;
    }[]>;
    getAllUsers(req: any): Promise<{
        role: any;
        id: string;
        name: string;
        createdAt: Date;
        _count: {
            ordersCreated: number;
            ordersWaitered: number;
            shifts: number;
        };
        isActive: boolean;
        updatedAt: Date;
        employeeCode: string;
        email: string;
        pinCode: string;
        customRole: string;
        avatarUrl: string;
    }[]>;
    createUser(req: any, dto: CreateUserDto): Promise<{
        role: any;
        id: string;
        name: string;
        createdAt: Date;
        isActive: boolean;
        employeeCode: string;
        email: string;
        pinCode: string;
        customRole: string;
        avatarUrl: string;
    }>;
    getRolePermissions(): Promise<string | number | true | import("@prisma/client/runtime/library").JsonObject | import("@prisma/client/runtime/library").JsonArray>;
    updateRolePermissions(req: any, body: {
        permissions: any;
    }): Promise<{
        success: boolean;
        message: string;
        permissions: any;
    }>;
    getResetRequests(req: any): Promise<{
        id: string;
        userId: string;
        user: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
            isActive: boolean;
            employeeCode: string;
            pinCode: string;
            avatarUrl: string;
        };
        status: any;
        requestedAt: any;
        note: any;
        role: any;
        employeeCode: any;
        employeeName: any;
        resolvedAt: any;
        resolvedBy: any;
        generatedCredential: any;
        credentialType: any;
    }[]>;
    createResetRequest(body: {
        userId?: string;
        identifier?: string;
        note?: string;
    }): Promise<{
        success: boolean;
        alreadyPending: boolean;
        message: string;
    } | {
        success: boolean;
        message: string;
        alreadyPending?: undefined;
    }>;
    resolveResetRequest(req: any, id: string, body: {
        action: 'GENERATE_PIN' | 'GENERATE_PASSWORD' | 'DISMISS';
    }): Promise<{
        success: boolean;
        message: string;
        type?: undefined;
        credential?: undefined;
    } | {
        success: boolean;
        type: string;
        credential: string;
        message: string;
    }>;
    selfChangeCredentials(req: any, body: {
        currentPin?: string;
        newPin?: string;
        currentPassword?: string;
        newPassword?: string;
    }): Promise<{
        success: boolean;
        message: string;
        user: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
            employeeCode: string;
            email: string;
            avatarUrl: string;
        };
    }>;
    getUserById(req: any, id: string): Promise<{
        role: any;
        id: string;
        name: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        employeeCode: string;
        email: string;
        pinCode: string;
        customRole: string;
        avatarUrl: string;
    }>;
    updateUser(req: any, id: string, dto: UpdateUserDto): Promise<{
        role: any;
        id: string;
        name: string;
        isActive: boolean;
        updatedAt: Date;
        employeeCode: string;
        email: string;
        pinCode: string;
        customRole: string;
        avatarUrl: string;
    }>;
    resetPin(req: any, id: string, body: {
        pinCode: string;
    }): Promise<{
        role: import("@prisma/client").$Enums.UserRole;
        id: string;
        name: string;
        updatedAt: Date;
        employeeCode: string;
        pinCode: string;
    }>;
    resetPassword(req: any, id: string, body: {
        password: string;
    }): Promise<{
        message: string;
    }>;
    toggleStatus(req: any, id: string): Promise<{
        role: import("@prisma/client").$Enums.UserRole;
        id: string;
        name: string;
        isActive: boolean;
        employeeCode: string;
    }>;
    deleteUser(req: any, id: string): Promise<{
        message: string;
    }>;
    generatePinForUser(req: any, id: string): Promise<{
        success: boolean;
        pinCode: string;
        message: string;
    }>;
}
