import { InventoryService } from './inventory.service';
import { LocationType } from '@cafe/shared-types';
export declare class InventoryController {
    private inventoryService;
    constructor(inventoryService: InventoryService);
    getBalances(location?: LocationType, role?: string): Promise<({
        balances: ({
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            reservedQuantity: import("@prisma/client/runtime/library").Decimal;
            lastUpdatedAt: Date;
            locationId: string;
            ingredientId: string;
        })[];
    } & {
        id: string;
        name: string;
        createdAt: Date;
        type: import("@prisma/client").$Enums.LocationType;
    })[]>;
    syncCatalog(req: any): Promise<{
        success: boolean;
    }>;
    getStockCategories(): Promise<{
        name: string;
        count: number;
    }[]>;
    createStockCategory(req: any, body: {
        name: string;
        userId?: string;
    }): Promise<{
        name: string;
    }>;
    renameStockCategory(req: any, body: {
        oldName: string;
        newName: string;
        userId?: string;
    }): Promise<{
        oldName: string;
        newName: string;
    }>;
    deleteStockCategory(req: any, body: {
        name: string;
        userId?: string;
    }, queryName?: string): Promise<{
        deleted: string;
    }>;
    flagLowStock(req: any, id: string, body: {
        userId?: string;
    }): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    giveNonCountableToKitchen(req: any, id: string, body: {
        quantity: number;
        userId?: string;
        notes?: string;
    }): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    updateIngredientMeta(req: any, id: string, body: {
        isCountable?: boolean;
        manualLowStockFlag?: boolean;
        userId?: string;
    }): Promise<{
        isCountable: boolean;
        manualLowStockFlag: boolean;
        lastGivenAt?: string;
        lastGivenQty?: number;
    }>;
    getIngredientsMeta(): Promise<{
        [k: string]: {
            isCountable: boolean;
            manualLowStockFlag: boolean;
            lastGivenAt?: string;
            lastGivenQty?: number;
        };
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
    createStockAddRequest(req: any, body: {
        userId: string;
        items: {
            ingredientId: string;
            quantity: number;
            notes?: string;
        }[];
        notes?: string;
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
    }>;
    approveStockAddRequest(req: any, id: string, body: {
        userId: string;
    }): Promise<{
        status: string;
    }>;
    rejectStockAddRequest(req: any, id: string, body: {
        userId: string;
    }): Promise<{
        status: string;
    }>;
    getAlerts(role?: string): Promise<({
        ingredient: {
            baseUnit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            name: string;
            isActive: boolean;
            createdAt: Date;
            updatedAt: Date;
            category: string;
            sku: string;
            baseUnitId: string;
            currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
        };
        location: {
            id: string;
            name: string;
            createdAt: Date;
            type: import("@prisma/client").$Enums.LocationType;
        };
    } & {
        id: string;
        quantity: import("@prisma/client/runtime/library").Decimal;
        reservedQuantity: import("@prisma/client/runtime/library").Decimal;
        lastUpdatedAt: Date;
        locationId: string;
        ingredientId: string;
    })[]>;
    getTransfers(): Promise<({
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
            role: import("@prisma/client").$Enums.UserRole;
        };
        approvedBy: {
            id: string;
            name: string;
            role: import("@prisma/client").$Enums.UserRole;
        };
    } & {
        id: string;
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    })[]>;
    requestTransfer(req: any, body: {
        requestedById: string;
        items: {
            ingredientId: string;
            requestedQty: number;
            unitId: string;
        }[];
        notes?: string;
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
        };
    } & {
        id: string;
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    dispatchTransfer(req: any, id: string, body: {
        approvedById: string;
        dispatchedItems: {
            itemId: string;
            dispatchedQty: number;
        }[];
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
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
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    dispatchDirectBatch(req: any, body: {
        senderId?: string;
        userId?: string;
        items: {
            ingredientId: string;
            quantity: number;
        }[];
        notes?: string;
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
            transferId: string;
        })[];
        sourceLocation: {
            id: string;
            name: string;
            createdAt: Date;
            type: import("@prisma/client").$Enums.LocationType;
        };
        destLocation: {
            id: string;
            name: string;
            createdAt: Date;
            type: import("@prisma/client").$Enums.LocationType;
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
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    rejectTransfer(req: any, id: string, body: {
        rejectedById?: string;
        userId?: string;
        reason?: string;
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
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
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    updateIngredientThresholds(id: string, body: {
        reorderThresholdMain?: number;
        reorderThresholdKitchen?: number;
    }): Promise<{
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        category: string;
        sku: string;
        baseUnitId: string;
        currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
    }>;
    receiveTransfer(req: any, id: string, body: {
        receivedById?: string;
        userId?: string;
        receivedItems?: {
            itemId?: string;
            ingredientId?: string;
            receivedQty: number;
        }[];
        items?: {
            itemId?: string;
            ingredientId?: string;
            receivedQty: number;
        }[];
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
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
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    recordWastage(req: any, body: {
        userId: string;
        ingredientId: string;
        quantity: number;
        reason: string;
        locationType?: LocationType;
    }): Promise<any>;
    recordDishWastage(req: any, body: {
        userId: string;
        menuItemId: string;
        quantity: number;
        reason: string;
    }): Promise<{
        dishName: string;
        quantity: number;
        submittedCount: number;
        pendingApproval: boolean;
        skipped: string[];
    }>;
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
    confirmWastageRequest(req: any, id: string, body: {
        userId: string;
    }): Promise<{
        status: string;
        transaction: {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            ingredientId: string;
            createdAt: Date;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            sourceLocationId: string | null;
            destLocationId: string | null;
            unitCost: import("@prisma/client/runtime/library").Decimal;
            totalCost: import("@prisma/client/runtime/library").Decimal;
            referenceId: string | null;
            reason: string | null;
            userId: string;
        };
    }>;
    rejectWastageRequest(req: any, id: string, body: {
        userId: string;
    }): Promise<{
        status: string;
    }>;
    getLedger(limit?: string, page?: string, type?: string, search?: string, date?: string): Promise<{
        data: {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            ingredientId: string;
            createdAt: Date;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            sourceLocationId: string | null;
            destLocationId: string | null;
            unitCost: import("@prisma/client/runtime/library").Decimal;
            totalCost: import("@prisma/client/runtime/library").Decimal;
            referenceId: string | null;
            reason: string | null;
            userId: string;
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
        address: string | null;
        phone: string | null;
        contactPerson: string | null;
    })[]>;
    createSupplier(body: {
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
        address: string | null;
        phone: string | null;
        contactPerson: string | null;
    }>;
    updateSupplier(id: string, body: {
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
        address: string | null;
        phone: string | null;
        contactPerson: string | null;
    }>;
    deleteSupplier(id: string): Promise<{
        success: boolean;
        id: string;
    }>;
    recordPurchaseReceipt(req: any, body: {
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
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            ingredientId: string;
            unitId: string;
            unitCost: import("@prisma/client/runtime/library").Decimal;
            totalCost: import("@prisma/client/runtime/library").Decimal;
            purchaseOrderId: string;
        })[];
        supplier: {
            id: string;
            name: string;
            createdAt: Date;
            email: string | null;
            address: string | null;
            phone: string | null;
            contactPerson: string | null;
        };
    } & {
        id: string;
        status: import("@prisma/client").$Enums.PurchaseStatus;
        locationId: string;
        createdAt: Date;
        totalAmount: import("@prisma/client/runtime/library").Decimal;
        notes: string | null;
        receivedAt: Date;
        poNumber: string;
        invoiceNumber: string | null;
        createdById: string;
        supplierId: string;
    }>;
    updateRecipe(body: {
        menuItemId: string;
        yieldPortions: number;
        ingredientsList: {
            ingredientId: string;
            quantity: number;
            unitId: string;
        }[];
    }): Promise<{
        menuItem: {
            id: string;
            name: string;
            price: import("@prisma/client/runtime/library").Decimal;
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
        ingredients: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            ingredientId: string;
            unitId: string;
            recipeId: string;
        })[];
    } & {
        id: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        menuItemId: string;
        yieldPortions: import("@prisma/client/runtime/library").Decimal;
        prepInstructions: string | null;
        version: number;
    }>;
    adjustStock(req: any, body: {
        userId?: string;
        locationType: LocationType;
        ingredientId: string;
        deltaQuantity?: number;
        targetQuantity?: number;
        reason: string;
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
            quantity: import("@prisma/client/runtime/library").Decimal;
            reservedQuantity: import("@prisma/client/runtime/library").Decimal;
            lastUpdatedAt: Date;
            locationId: string;
            ingredientId: string;
        };
        transaction: {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            ingredientId: string;
            createdAt: Date;
            transactionType: import("@prisma/client").$Enums.InventoryTransactionType;
            sourceLocationId: string | null;
            destLocationId: string | null;
            unitCost: import("@prisma/client/runtime/library").Decimal;
            totalCost: import("@prisma/client/runtime/library").Decimal;
            referenceId: string | null;
            reason: string | null;
            userId: string;
        };
    }>;
    directDispatch(req: any, body: {
        sentById?: string;
        userId?: string;
        items?: {
            ingredientId: string;
            quantity: number;
        }[];
        ingredientId?: string;
        quantity?: number;
        notes?: string;
    }): Promise<{
        items: ({
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
            ingredient: {
                baseUnit: {
                    symbol: string;
                    id: string;
                    name: string;
                    type: import("@prisma/client").$Enums.UnitType;
                    baseMultiplier: import("@prisma/client/runtime/library").Decimal;
                };
            } & {
                id: string;
                name: string;
                isActive: boolean;
                createdAt: Date;
                updatedAt: Date;
                category: string;
                sku: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            unitId: string;
            requestedQty: import("@prisma/client/runtime/library").Decimal;
            dispatchedQty: import("@prisma/client/runtime/library").Decimal | null;
            receivedQty: import("@prisma/client/runtime/library").Decimal | null;
            transferId: string;
        })[];
        requestedBy: {
            id: string;
            name: string;
            role: import("@prisma/client").$Enums.UserRole;
        };
        approvedBy: {
            id: string;
            name: string;
            role: import("@prisma/client").$Enums.UserRole;
        };
    } & {
        id: string;
        status: import("@prisma/client").$Enums.TransferStatus;
        createdAt: Date;
        updatedAt: Date;
        notes: string | null;
        sourceLocationId: string;
        destLocationId: string;
        requestedById: string;
        transferNumber: string;
        approvedById: string | null;
        dispatchedAt: Date | null;
        receivedAt: Date | null;
    }>;
    getIngredients(): Promise<({
        balances: ({
            location: {
                id: string;
                name: string;
                createdAt: Date;
                type: import("@prisma/client").$Enums.LocationType;
            };
        } & {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            reservedQuantity: import("@prisma/client/runtime/library").Decimal;
            lastUpdatedAt: Date;
            locationId: string;
            ingredientId: string;
        })[];
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        category: string;
        sku: string;
        baseUnitId: string;
        currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
    })[]>;
    getUnits(): Promise<{
        symbol: string;
        id: string;
        name: string;
        type: import("@prisma/client").$Enums.UnitType;
        baseMultiplier: import("@prisma/client/runtime/library").Decimal;
    }[]>;
    createIngredient(body: {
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
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        category: string;
        sku: string;
        baseUnitId: string;
        currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
    }>;
    updateIngredient(id: string, body: {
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
                createdAt: Date;
                type: import("@prisma/client").$Enums.LocationType;
            };
        } & {
            id: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            reservedQuantity: import("@prisma/client/runtime/library").Decimal;
            lastUpdatedAt: Date;
            locationId: string;
            ingredientId: string;
        })[];
        baseUnit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        createdAt: Date;
        updatedAt: Date;
        category: string;
        sku: string;
        baseUnitId: string;
        currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
        reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
    }>;
    deleteIngredient(id: string): Promise<{
        success: boolean;
        id: string;
    }>;
}
