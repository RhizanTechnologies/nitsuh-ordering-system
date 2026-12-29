import { PrismaService } from '../prisma.service';
export interface RoleNotificationPayload {
    type: 'ORDER_CREATED' | 'ORDER_READY' | 'WAITER_NOTE' | 'STATUS_UPDATE' | 'STOCK_ALERT' | 'TRANSFER_ALERT' | 'BEU_ORDER' | 'CHEF_STOCK_REQUEST' | 'WASTAGE_REQUEST' | 'COOKING_WASTE';
    title: string;
    message: string;
    url?: string;
    targetRoles: string[];
    orderNumber?: string;
    tableNumber?: string;
    excludeUserId?: string;
    dedupKey?: string;
}
export declare class NotificationsService {
    private readonly prisma;
    private vapidReady;
    private cachedPublicKey;
    private webpushModule;
    constructor(prisma: PrismaService);
    private getWebPush;
    private normalizeRole;
    private ensureVapidKeys;
    getVapidPublicKey(): Promise<{
        publicKey: string;
    }>;
    private hashEndpoint;
    saveSubscription(userId: string, role: string, subscription: any): Promise<{
        ok: boolean;
        role?: undefined;
    } | {
        ok: boolean;
        role: string;
    }>;
    removeSubscription(endpoint: string): Promise<{
        ok: boolean;
    }>;
    notifyRoles(payload: RoleNotificationPayload): Promise<void>;
    getNotificationsForRole(role: string, _userId?: string, since?: number): Promise<{
        id: string;
        dedupKey: any;
        type: any;
        title: any;
        message: any;
        url: any;
        orderNumber: any;
        tableNumber: any;
        timestamp: number;
    }[]>;
}
