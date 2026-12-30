import { LocationType } from '@cafe/shared-types';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { InventoryService } from './inventory.service';
type Actor = {
    id: string;
    role: string;
};
export type ResellSetup = {
    ingredientId?: string;
    buyingPrice: number;
    sellingPrice: number;
    mainQty?: number;
    kitchenQty?: number;
};
export type ResellDelivery = {
    store: LocationType;
    quantity: number;
    buyingPrice?: number;
};
export declare class ResellService {
    private prisma;
    private eventsGateway;
    private inventoryService;
    constructor(prisma: PrismaService, eventsGateway: EventsGateway, inventoryService: InventoryService);
    private assertAllowed;
    setup(menuItemId: string, data: ResellSetup, actor: Actor): Promise<{
        success: boolean;
        ingredientId: string;
    }>;
    private setCount;
    receive(menuItemId: string, data: ResellDelivery, actor: Actor): Promise<{
        success: boolean;
    }>;
}
export {};
