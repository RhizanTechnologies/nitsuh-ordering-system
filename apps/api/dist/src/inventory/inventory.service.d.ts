import { PrismaService } from '../prisma.service';
import { LocationType } from '@cafe/shared-types';
import { EventsGateway } from '../events/events.gateway';
import { NotificationsService } from '../notifications/notifications.service';
import { Prisma } from '@prisma/client';
export declare class InventoryService {
    private prisma;
    private eventsGateway;
    private notificationsService;
    private recentWastageSubmissions;
    constructor(prisma: PrismaService, eventsGateway: EventsGateway, notificationsService: NotificationsService);
    syncNitsuhCatalogSafely(): Promise<void>;
    getStockBalances(locationType?: LocationType): Promise<({
        balances: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: Prisma.Decimal;
                };
            } & {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
        } & {
            id: string;
            locationId: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            reservedQuantity: Prisma.Decimal;
            lastUpdatedAt: Date;
        })[];
    } & {
        id: string;
        name: string;
        type: import("@prisma/client").$Enums.LocationType;
        createdAt: Date;
    })[]>;
    private checkAndEmitLowStockAlert;
    getLowStockAlerts(locationType?: LocationType): Promise<({
        location: {
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.LocationType;
            createdAt: Date;
        };
        ingredient: {
            baseUnit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            name: string;
            createdAt: Date;
            sku: string;
            category: string;
            baseUnitId: string;
            currentCostPerBaseUnit: Prisma.Decimal;
            reorderThresholdMain: Prisma.Decimal;
            reorderThresholdKitchen: Prisma.Decimal;
            isActive: boolean;
            updatedAt: Date;
        };
    } & {
        id: string;
        locationId: string;
        ingredientId: string;
        quantity: Prisma.Decimal;
        reservedQuantity: Prisma.Decimal;
        lastUpdatedAt: Date;
    })[]>;
    getStockCategories(): Promise<{
        name: string;
        count: number;
    }[]>;
    private resolveSystemUserId;
    createStockCategory(name: string, userId?: string): Promise<{
        name: string;
    }>;
    renameStockCategory(oldName: string, newName: string, userId?: string): Promise<{
        oldName: string;
        newName: string;
    }>;
    deleteStockCategory(name: string, userId?: string): Promise<{
        deleted: string;
    }>;
    getIngredientMetaMap(): Promise<Map<string, {
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>>;
    setIngredientMeta(ingredientId: string, patch: {
        isCountable?: boolean;
        manualLowStockFlag?: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }, userId?: string): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    flagIngredientLowStock(ingredientId: string, userId?: string): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    giveNonCountableToKitchen(ingredientId: string, quantity: number, userId?: string, notes?: string): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    createStockAddRequest(userId: string, items: {
        ingredientId: string;
        quantity: number;
        notes?: string;
    }[], notes?: string): Promise<{
        id: string;
        status: string;
        items: {
            ingredientId: string;
            ingredientName: string;
            unitSymbol: string;
            quantity: number;
            notes: string;
        }[];
    }>;
    getStockAddRequests(): Promise<{
        id: string;
        status: any;
        requestedById: any;
        requestedByName: any;
        requestedByRole: any;
        notes: any;
        items: any[];
        reviewedByName: any;
        createdAt: Date;
    }[]>;
    reviewStockAddRequest(requestId: string, ownerUserId: string, approve: boolean): Promise<{
        status: string;
    }>;
    requestTransfer(requestedById: string, items: {
        ingredientId: string;
        requestedQty: number;
        unitId: string;
    }[], notes?: string): Promise<{
        items: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    dispatchTransfer(transferId: string, approvedById: string, dispatchedItems: {
        itemId: string;
        dispatchedQty: number;
    }[]): Promise<{
        items: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
        };
        approvedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    receiveTransfer(transferId: string, receivedById?: string, receivedItems?: {
        itemId?: string;
        ingredientId?: string;
        receivedQty: number;
    }[]): Promise<{
        items: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
        };
        approvedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    rejectTransfer(transferId: string, rejectedById?: string, reason?: string): Promise<{
        items: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
        };
        approvedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    dispatchDirectBatch(senderId: string, items: {
        ingredientId: string;
        quantity: number;
    }[], notes?: string): Promise<{
        items: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: Prisma.Decimal;
                };
            } & {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        sourceLocation: {
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.LocationType;
            createdAt: Date;
        };
        destLocation: {
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.LocationType;
            createdAt: Date;
        };
        requestedBy: {
            id: string;
            name: string;
        };
        approvedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    updateIngredientThresholds(ingredientId: string, thresholds: {
        reorderThresholdMain?: number;
        reorderThresholdKitchen?: number;
    }): Promise<{
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: Prisma.Decimal;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        sku: string;
        category: string;
        baseUnitId: string;
        currentCostPerBaseUnit: Prisma.Decimal;
        reorderThresholdMain: Prisma.Decimal;
        reorderThresholdKitchen: Prisma.Decimal;
        isActive: boolean;
        updatedAt: Date;
    }>;
    recordWastage(userId: string, ingredientId: string, quantity: number, reason: string, requestedLocationType?: LocationType): Promise<any>;
    recordDishWastage(userId: string, menuItemId: string, quantity: number, reason: string): Promise<{
        dishName: string;
        quantity: number;
        submittedCount: number;
        pendingApproval: boolean;
        skipped: string[];
    }>;
    private resolveWastageLocationForRole;
    private submitOrExecuteWastage;
    getWastageRequests(): Promise<{
        id: string;
        status: any;
        ingredientId: any;
        ingredientName: any;
        unitSymbol: any;
        quantity: number;
        locationType: any;
        reason: any;
        requestedById: any;
        requestedByName: any;
        requestedByRole: any;
        requiredApproverRole: any;
        reviewedByName: any;
        reviewedAt: any;
        createdAt: Date;
    }[]>;
    confirmWastageRequest(requestId: string, approverUserId: string): Promise<{
        status: string;
        transaction: {
            id: string;
            createdAt: Date;
            ingredientId: string;
            quantity: Prisma.Decimal;
            userId: string;
            reason: string | null;
            sourceLocationId: string | null;
            destLocationId: string | null;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            unitCost: Prisma.Decimal;
            totalCost: Prisma.Decimal;
            referenceId: string | null;
        };
    }>;
    rejectWastageRequest(requestId: string, approverUserId: string): Promise<{
        status: string;
    }>;
    private executeRecordWastage;
    getTransfers(): Promise<({
        items: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: Prisma.Decimal;
                };
            } & {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
        };
        approvedBy: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    })[]>;
    getLedger(limit?: number, page?: number, type?: string, search?: string, date?: string): Promise<{
        data: {
            id: string;
            createdAt: Date;
            ingredientId: string;
            quantity: Prisma.Decimal;
            userId: string;
            reason: string | null;
            sourceLocationId: string | null;
            destLocationId: string | null;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            unitCost: Prisma.Decimal;
            totalCost: Prisma.Decimal;
            referenceId: string | null;
        }[];
        total: number;
        page: number;
        limit: number;
        totalPages: number;
    }>;
    getSuppliers(): Promise<({
        _count: {
            purchases: number;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        email: string | null;
        contactPerson: string | null;
        phone: string | null;
        address: string | null;
    })[]>;
    createSupplier(data: {
        name: string;
        contactPerson?: string;
        phone?: string;
        email?: string;
        address?: string;
    }): Promise<{
        id: string;
        name: string;
        createdAt: Date;
        email: string | null;
        contactPerson: string | null;
        phone: string | null;
        address: string | null;
    }>;
    updateSupplier(id: string, data: {
        name?: string;
        contactPerson?: string;
        phone?: string;
        email?: string;
        address?: string;
    }): Promise<{
        id: string;
        name: string;
        createdAt: Date;
        email: string | null;
        contactPerson: string | null;
        phone: string | null;
        address: string | null;
    }>;
    deleteSupplier(id: string): Promise<{
        success: boolean;
        id: string;
    }>;
    recordPurchaseReceipt(data: {
        supplierId: string;
        invoiceNumber?: string;
        createdById: string;
        notes?: string;
        destinationLocationType?: 'MAIN_STORE' | 'KITCHEN_STORE';
        items: {
            ingredientId: string;
            quantity: number;
            totalCost: number;
            unitId: string;
        }[];
    }): Promise<{
        items: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
        } & {
            id: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            unitId: string;
            unitCost: Prisma.Decimal;
            totalCost: Prisma.Decimal;
            purchaseOrderId: string;
        })[];
        supplier: {
            id: string;
            name: string;
            createdAt: Date;
            email: string | null;
            contactPerson: string | null;
            phone: string | null;
            address: string | null;
        };
    } & {
        id: string;
        createdAt: Date;
        locationId: string;
        status: import("@prisma/client").$Enums.PurchaseStatus;
        notes: string | null;
        receivedAt: Date;
        poNumber: string;
        invoiceNumber: string | null;
        totalAmount: Prisma.Decimal;
        createdById: string;
        supplierId: string;
    }>;
    updateRecipe(menuItemId: string, yieldPortions: number, ingredientsList: {
        ingredientId: string;
        quantity: number;
        unitId: string;
    }[]): Promise<{
        ingredients: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: Prisma.Decimal;
                };
            } & {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            unitId: string;
            recipeId: string;
        })[];
        menuItem: {
            description: string | null;
            id: string;
            name: string;
            createdAt: Date;
            updatedAt: Date;
            categoryId: string;
            price: Prisma.Decimal;
            isDirectSale: boolean;
            directIngredientId: string | null;
            prepSection: string;
            imageUrl: string | null;
            isAvailable: boolean;
        };
    } & {
        id: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        menuItemId: string;
        yieldPortions: Prisma.Decimal;
        prepInstructions: string | null;
        version: number;
    }>;
    adjustStock(userId: string, locationType: LocationType, ingredientId: string, deltaQuantity: number | undefined, reason: string, options?: {
        targetQuantity?: number;
        actorRole?: string;
    }): Promise<{
        id: string;
        status: string;
        items: {
            ingredientId: string;
            ingredientName: string;
            unitSymbol: string;
            quantity: number;
            notes: string;
        }[];
    } | {
        balance: {
            id: string;
            locationId: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            reservedQuantity: Prisma.Decimal;
            lastUpdatedAt: Date;
        };
        transaction: {
            id: string;
            createdAt: Date;
            ingredientId: string;
            quantity: Prisma.Decimal;
            userId: string;
            reason: string | null;
            sourceLocationId: string | null;
            destLocationId: string | null;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            unitCost: Prisma.Decimal;
            totalCost: Prisma.Decimal;
            referenceId: string | null;
        };
    }>;
    directDispatchTransfer(sentById: string, items: {
        ingredientId: string;
        quantity: number;
    }[], notes?: string): Promise<{
        items: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: Prisma.Decimal;
                };
            } & {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: Prisma.Decimal;
                reorderThresholdMain: Prisma.Decimal;
                reorderThresholdKitchen: Prisma.Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: Prisma.Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            requestedQty: Prisma.Decimal;
            dispatchedQty: Prisma.Decimal | null;
            receivedQty: Prisma.Decimal | null;
            unitId: string;
            transferId: string;
        })[];
        requestedBy: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
        };
        approvedBy: {
            role: import("@prisma/client").$Enums.UserRole;
            id: string;
            name: string;
        };
    } & {
        id: string;
        createdAt: Date;
        updatedAt: Date;
        status: import("@prisma/client").$Enums.TransferStatus;
        requestedById: string;
        notes: string | null;
        transferNumber: string;
        sourceLocationId: string;
        destLocationId: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    getIngredients(): Promise<({
        balances: ({
            location: {
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.LocationType;
                createdAt: Date;
            };
        } & {
            id: string;
            locationId: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            reservedQuantity: Prisma.Decimal;
            lastUpdatedAt: Date;
        })[];
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: Prisma.Decimal;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        sku: string;
        category: string;
        baseUnitId: string;
        currentCostPerBaseUnit: Prisma.Decimal;
        reorderThresholdMain: Prisma.Decimal;
        reorderThresholdKitchen: Prisma.Decimal;
        isActive: boolean;
        updatedAt: Date;
    })[]>;
    getUnits(): Promise<{
        symbol: string;
        id: string;
        name: string;
        type: import("@prisma/client").$Enums.UnitType;
        baseMultiplier: Prisma.Decimal;
    }[]>;
    createIngredient(data: {
        name: string;
        sku?: string;
        category?: string;
        baseUnitId: string;
        currentCostPerBaseUnit: number;
        reorderThresholdMain?: number;
        reorderThresholdKitchen?: number;
        initialMainStock?: number;
        initialKitchenStock?: number;
    }): Promise<{
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: Prisma.Decimal;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        sku: string;
        category: string;
        baseUnitId: string;
        currentCostPerBaseUnit: Prisma.Decimal;
        reorderThresholdMain: Prisma.Decimal;
        reorderThresholdKitchen: Prisma.Decimal;
        isActive: boolean;
        updatedAt: Date;
    }>;
    updateIngredient(id: string, data: {
        name?: string;
        sku?: string;
        category?: string;
        baseUnitId?: string;
        currentCostPerBaseUnit?: number;
        reorderThresholdMain?: number;
        reorderThresholdKitchen?: number;
        isActive?: boolean;
    }): Promise<{
        balances: ({
            location: {
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.LocationType;
                createdAt: Date;
            };
        } & {
            id: string;
            locationId: string;
            ingredientId: string;
            quantity: Prisma.Decimal;
            reservedQuantity: Prisma.Decimal;
            lastUpdatedAt: Date;
        })[];
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: Prisma.Decimal;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        sku: string;
        category: string;
        baseUnitId: string;
        currentCostPerBaseUnit: Prisma.Decimal;
        reorderThresholdMain: Prisma.Decimal;
        reorderThresholdKitchen: Prisma.Decimal;
        isActive: boolean;
        updatedAt: Date;
    }>;
    deleteIngredient(id: string): Promise<{
        success: boolean;
        id: string;
    }>;
}
