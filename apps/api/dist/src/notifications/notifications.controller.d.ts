import { NotificationsService } from './notifications.service';
export declare class NotificationsController {
    private readonly notificationsService;
    constructor(notificationsService: NotificationsService);
    getVapidPublicKey(): Promise<{
        publicKey: string;
    }>;
    subscribe(req: any, body: {
        subscription: any;
    }): Promise<{
        ok: boolean;
        role?: undefined;
    } | {
        ok: boolean;
        role: string;
    }>;
    unsubscribe(body: {
        endpoint: string;
    }): Promise<{
        ok: boolean;
    }>;
    getForRole(req: any, since?: string): Promise<{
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
