import { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma.service';
export type AppPage = 'profit' | 'staff' | 'products' | 'inventory' | 'tables' | 'pos' | 'kds' | 'barista' | 'waiter';
export type AppCapability = 'cancel_orders' | 'apply_discounts' | 'adjust_stock' | 'reset_pins';
type RoleAccess = {
    pages: AppPage[];
    capabilities: AppCapability[];
};
export declare const RequirePage: (...pages: AppPage[]) => import("@nestjs/common").CustomDecorator<string>;
export declare const RequireCapability: (capability: AppCapability) => import("@nestjs/common").CustomDecorator<string>;
export declare function clearAccessCache(): void;
export declare class UserAccess {
    readonly userId: string;
    readonly role: string;
    private readonly granted;
    constructor(userId: string, role: string, granted: RoleAccess | undefined);
    hasPage(...pages: AppPage[]): boolean;
    can(capability: AppCapability): boolean;
}
export declare class AccessGuard implements CanActivate {
    private readonly reflector;
    private readonly prisma;
    constructor(reflector: Reflector, prisma: PrismaService);
    canActivate(context: ExecutionContext): Promise<boolean>;
    private loadMatrix;
}
export {};
