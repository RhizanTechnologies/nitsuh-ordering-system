import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { OrderStatus, OrderType, PaymentMethod, ItemPrepStatus } from '@cafe/shared-types';
import { Prisma } from '@prisma/client';
import { UserAccess } from '../auth/access.guard';
export interface OrderItemInput {
    menuItemId: string;
    quantity: number;
    tip?: number;
    specialInstructions?: string;
    selectedAddonIds?: string[];
    selectedAddons?: any[];
}
export declare class OrdersService {
    private prisma;
    private eventsGateway;
    private notificationsService;
    private recentOrderSubmissions;
    constructor(prisma: PrismaService, eventsGateway: EventsGateway, notificationsService: NotificationsService);
    private formatOrderRef;
    private notifyOrderConfirmedRoles;
    private buildOrderItems;
    private resolveDiscount;
    private computeTotals;
    private lockOrder;
    private lockTables;
    private assertTableIsFree;
    private releaseTableIfFree;
    private resolveTableId;
    private broadcastTables;
    private findOrderForRequest;
    private rememberRequest;
    private deductDirectSaleItems;
    private logFired;
    private cleanOldSubmissions;
    createWaiterDraftNote(data: {
        tableId?: string;
        customerName?: string;
        waiterId?: string;
        cashierId?: string;
        orderType?: OrderType;
        notes?: string;
        discount?: number;
        discountPercent?: number;
        clientRequestId?: string;
        items: OrderItemInput[];
        access?: UserAccess;
    }): Promise<any>;
    private runOnce;
    private executeCreateWaiterDraftNote;
    private replaceDraftContents;
    updateWaiterDraftNote(orderId: string, data: {
        tableId?: string;
        customerName?: string;
        notes?: string;
        items: OrderItemInput[];
    }): Promise<{
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        payments: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    confirmOrder(orderId: string, cashierId: string): Promise<{
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        payments: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    updateAndConfirmDraftNote(orderId: string, data: {
        cashierId: string;
        confirm?: boolean;
        tableId?: string | null;
        customerName?: string;
        orderType?: OrderType;
        discount?: number;
        discountPercent?: number;
        items: OrderItemInput[];
    }, access?: UserAccess): Promise<{
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        payments: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    createPosOrder(data: {
        cashierId: string;
        confirm?: boolean;
        tableId?: string;
        customerName?: string;
        waiterId?: string;
        orderType: OrderType;
        discount?: number;
        discountPercent?: number;
        clientRequestId?: string;
        items: OrderItemInput[];
    }, access?: UserAccess): Promise<any>;
    private deductKitchenInventoryForOrder;
    private assertStatusChangeAllowed;
    updateOrderStatus(orderId: string, status: OrderStatus, actorUserId?: string, access?: UserAccess, reason?: string): Promise<{
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        payments: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    updateStationOrderStatus(orderId: string, station: 'KITCHEN' | 'BARISTA', itemStatus: ItemPrepStatus | 'PENDING' | 'PREPARING' | 'READY' | 'SERVED', actorUserId?: string): Promise<{
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    recordPayment(orderId: string, data: {
        amount: number;
        paymentMethod: PaymentMethod;
        transactionRef?: string;
    }): Promise<{
        payment: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        };
        order: {
            waiter: {
                id: string;
                name: string;
            };
            table: {
                id: string;
                tableNumber: string;
                capacity: number;
                status: import("@prisma/client").$Enums.TableStatus;
            };
            cashier: {
                id: string;
                name: string;
            };
            items: ({
                menuItem: {
                    id: string;
                    name: string;
                    price: Prisma.Decimal;
                    createdAt: Date;
                    updatedAt: Date;
                    categoryId: string;
                    description: string | null;
                    isDirectSale: boolean;
                    prepSection: string;
                    imageUrl: string | null;
                    isAvailable: boolean;
                    directIngredientId: string | null;
                };
            } & {
                id: string;
                status: import("@prisma/client").$Enums.ItemPrepStatus;
                quantity: number;
                menuItemId: string;
                subtotal: Prisma.Decimal;
                tip: Prisma.Decimal;
                orderId: string;
                unitPrice: Prisma.Decimal;
                specialInstructions: string | null;
                costAtSale: Prisma.Decimal | null;
                selectedAddons: Prisma.JsonValue | null;
            })[];
            payments: {
                id: string;
                createdAt: Date;
                orderId: string;
                cashierShiftId: string | null;
                amount: Prisma.Decimal;
                paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
                transactionRef: string | null;
            }[];
        } & {
            id: string;
            status: import("@prisma/client").$Enums.OrderStatus;
            createdAt: Date;
            updatedAt: Date;
            orderNumber: string;
            orderType: import("@prisma/client").$Enums.OrderType;
            tableId: string | null;
            customerName: string | null;
            waiterId: string | null;
            cashierId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            tax: Prisma.Decimal;
            discount: Prisma.Decimal;
            totalAmount: Prisma.Decimal;
            paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
            cancellationReason: string | null;
            notes: string | null;
        };
    }>;
    appendItemsToOrder(orderId: string, data: {
        cashierId: string;
        notes?: string;
        clientRequestId?: string;
        items: OrderItemInput[];
    }): Promise<any>;
    private executeAppendItemsToOrder;
    getOrders(params?: {
        statuses?: OrderStatus[];
        tableId?: string;
        waiterId?: string;
        limit?: number;
    }): Promise<{
        firedAt: string | Date;
        waiter: {
            id: string;
            name: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        cashier: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        payments: {
            id: string;
            createdAt: Date;
            orderId: string;
            cashierShiftId: string | null;
            amount: Prisma.Decimal;
            paymentMethod: import("@prisma/client").$Enums.PaymentMethod;
            transactionRef: string | null;
        }[];
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }[]>;
    getWaiterDraftSlips(): Promise<({
        waiter: {
            id: string;
            name: string;
            avatarUrl: string;
        };
        table: {
            id: string;
            tableNumber: string;
            capacity: number;
            status: import("@prisma/client").$Enums.TableStatus;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    })[]>;
    createBeuOrder(dto: {
        userId: string;
        customerName?: string;
        externalRef?: string;
        notes?: string;
        items: {
            menuItemId: string;
            quantity: number;
            notes?: string;
        }[];
    }): Promise<{
        firedAt: Date;
        waiter: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    }>;
    recordCookingStageWaste(orderId: string, dto: {
        userId?: string;
        orderItemId: string;
        quantity: number;
        reason?: string;
        removeFromCooking?: boolean;
    }): Promise<{
        dishName: string;
        quantity: number;
        deductedCount: number;
        orderCancelled: boolean;
        keptOnPaidOrder: boolean;
    }>;
    getBeuSettings(): Promise<{
        discountPercent: number;
    }>;
    updateBeuSettings(discountPercent: number, userId?: string): Promise<{
        discountPercent: number;
    }>;
    getBeuOrders(timeframe?: 'day' | 'week' | 'month' | 'year'): Promise<({
        waiter: {
            id: string;
            name: string;
        };
        items: ({
            menuItem: {
                id: string;
                name: string;
                price: Prisma.Decimal;
                createdAt: Date;
                updatedAt: Date;
                categoryId: string;
                description: string | null;
                isDirectSale: boolean;
                prepSection: string;
                imageUrl: string | null;
                isAvailable: boolean;
                directIngredientId: string | null;
            };
        } & {
            id: string;
            status: import("@prisma/client").$Enums.ItemPrepStatus;
            quantity: number;
            menuItemId: string;
            subtotal: Prisma.Decimal;
            tip: Prisma.Decimal;
            orderId: string;
            unitPrice: Prisma.Decimal;
            specialInstructions: string | null;
            costAtSale: Prisma.Decimal | null;
            selectedAddons: Prisma.JsonValue | null;
        })[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.OrderStatus;
        createdAt: Date;
        updatedAt: Date;
        orderNumber: string;
        orderType: import("@prisma/client").$Enums.OrderType;
        tableId: string | null;
        customerName: string | null;
        waiterId: string | null;
        cashierId: string;
        subtotal: Prisma.Decimal;
        tip: Prisma.Decimal;
        tax: Prisma.Decimal;
        discount: Prisma.Decimal;
        totalAmount: Prisma.Decimal;
        paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        cancellationReason: string | null;
        notes: string | null;
    })[]>;
}
