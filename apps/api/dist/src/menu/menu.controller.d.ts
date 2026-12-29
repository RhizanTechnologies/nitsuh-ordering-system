import { MenuService } from './menu.service';
export declare class MenuController {
    private menuService;
    constructor(menuService: MenuService);
    getCategories(): Promise<({
        _count: {
            addons: number;
            menuItems: number;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        displayOrder: number;
        iconName: string | null;
        badgeColor: string | null;
    })[]>;
    createCategory(body: {
        name: string;
        displayOrder?: number;
        iconName?: string;
        badgeColor?: string;
    }): Promise<{
        id: string;
        name: string;
        isActive: boolean;
        displayOrder: number;
        iconName: string | null;
        badgeColor: string | null;
    }>;
    updateCategory(id: string, body: {
        name: string;
        displayOrder?: number;
        iconName?: string;
        badgeColor?: string;
    }): Promise<{
        _count: {
            addons: number;
            menuItems: number;
        };
    } & {
        id: string;
        name: string;
        isActive: boolean;
        displayOrder: number;
        iconName: string | null;
        badgeColor: string | null;
    }>;
    deleteCategory(id: string): Promise<{
        id: string;
        name: string;
        isActive: boolean;
        displayOrder: number;
        iconName: string | null;
        badgeColor: string | null;
    }>;
    getItems(categoryId?: string): Promise<any[]>;
    createMenuItem(body: {
        name: string;
        categoryId: string;
        price: number;
        description?: string;
        prepSection?: string;
        isDirectSale?: boolean;
        imageUrl?: string;
    }): Promise<{
        category: {
            id: string;
            name: string;
            isActive: boolean;
            displayOrder: number;
            iconName: string | null;
            badgeColor: string | null;
        };
    } & {
        description: string | null;
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        categoryId: string;
        price: import("@prisma/client/runtime/library").Decimal;
        isDirectSale: boolean;
        directIngredientId: string | null;
        prepSection: string;
        imageUrl: string | null;
        isAvailable: boolean;
    }>;
    updateMenuItem(id: string, body: {
        name?: string;
        categoryId?: string;
        price?: number;
        description?: string;
        prepSection?: string;
        isDirectSale?: boolean;
        imageUrl?: string;
        isAvailable?: boolean;
    }): Promise<{
        category: {
            id: string;
            name: string;
            isActive: boolean;
            displayOrder: number;
            iconName: string | null;
            badgeColor: string | null;
        };
    } & {
        description: string | null;
        id: string;
        name: string;
        createdAt: Date;
        updatedAt: Date;
        categoryId: string;
        price: import("@prisma/client/runtime/library").Decimal;
        isDirectSale: boolean;
        directIngredientId: string | null;
        prepSection: string;
        imageUrl: string | null;
        isAvailable: boolean;
    }>;
    deleteMenuItem(id: string): Promise<{
        success: boolean;
        message: string;
    }>;
    saveItemRecipe(id: string, body: {
        yieldPortions?: number;
        ingredients?: {
            ingredientId: string;
            quantity: number;
            unitId?: string;
        }[];
        ingredientsList?: {
            ingredientId: string;
            quantity: number;
            unitId?: string;
        }[];
    }): Promise<{
        ingredients: ({
            ingredient: {
                id: string;
                name: string;
                createdAt: Date;
                sku: string;
                category: string;
                baseUnitId: string;
                currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
                reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
                isActive: boolean;
                updatedAt: Date;
            };
            unit: {
                symbol: string;
                id: string;
                name: string;
                type: import("@prisma/client").$Enums.UnitType;
                baseMultiplier: import("@prisma/client/runtime/library").Decimal;
            };
        } & {
            id: string;
            ingredientId: string;
            quantity: import("@prisma/client/runtime/library").Decimal;
            unitId: string;
            recipeId: string;
        })[];
    } & {
        id: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        menuItemId: string;
        yieldPortions: import("@prisma/client/runtime/library").Decimal;
        prepInstructions: string | null;
        version: number;
    }>;
    getTables(): Promise<({
        orders: {
            id: string;
            status: import("@prisma/client").$Enums.OrderStatus;
            totalAmount: import("@prisma/client/runtime/library").Decimal;
            orderNumber: string;
            paymentStatus: import("@prisma/client").$Enums.PaymentStatus;
        }[];
    } & {
        id: string;
        status: import("@prisma/client").$Enums.TableStatus;
        tableNumber: string;
        capacity: number;
    })[]>;
    createTable(body: {
        tableNumber: string;
        capacity?: number;
        status?: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED';
    }): Promise<{
        id: string;
        status: import("@prisma/client").$Enums.TableStatus;
        tableNumber: string;
        capacity: number;
    }>;
    updateTable(id: string, body: {
        tableNumber?: string;
        capacity?: number;
        status?: 'AVAILABLE' | 'OCCUPIED' | 'RESERVED';
    }): Promise<{
        id: string;
        status: import("@prisma/client").$Enums.TableStatus;
        tableNumber: string;
        capacity: number;
    }>;
    deleteTable(id: string): Promise<{
        success: boolean;
        message: string;
    }>;
    getAddons(): Promise<{
        price: number;
        quantity: number;
        costPerAddon: number;
        profitPerAddon: number;
        marginPercent: number;
        category: {
            id: string;
            name: string;
            isActive: boolean;
            displayOrder: number;
            iconName: string | null;
            badgeColor: string | null;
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
            createdAt: Date;
            sku: string;
            category: string;
            baseUnitId: string;
            currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            isActive: boolean;
            updatedAt: Date;
        };
        unit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
        menuItem: {
            description: string | null;
            id: string;
            name: string;
            createdAt: Date;
            updatedAt: Date;
            categoryId: string;
            price: import("@prisma/client/runtime/library").Decimal;
            isDirectSale: boolean;
            directIngredientId: string | null;
            prepSection: string;
            imageUrl: string | null;
            isAvailable: boolean;
        };
        id: string;
        name: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        ingredientId: string | null;
        unitId: string | null;
        categoryId: string | null;
        menuItemId: string | null;
    }[]>;
    createAddon(body: {
        name: string;
        price: number;
        ingredientId?: string;
        quantity?: number;
        unitId?: string;
        categoryId?: string;
        menuItemId?: string;
    }): Promise<{
        category: {
            id: string;
            name: string;
            isActive: boolean;
            displayOrder: number;
            iconName: string | null;
            badgeColor: string | null;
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
            createdAt: Date;
            sku: string;
            category: string;
            baseUnitId: string;
            currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            isActive: boolean;
            updatedAt: Date;
        };
        unit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
        menuItem: {
            description: string | null;
            id: string;
            name: string;
            createdAt: Date;
            updatedAt: Date;
            categoryId: string;
            price: import("@prisma/client/runtime/library").Decimal;
            isDirectSale: boolean;
            directIngredientId: string | null;
            prepSection: string;
            imageUrl: string | null;
            isAvailable: boolean;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        ingredientId: string | null;
        quantity: import("@prisma/client/runtime/library").Decimal;
        unitId: string | null;
        categoryId: string | null;
        price: import("@prisma/client/runtime/library").Decimal;
        menuItemId: string | null;
    }>;
    updateAddon(id: string, body: {
        name?: string;
        price?: number;
        ingredientId?: string | null;
        quantity?: number;
        unitId?: string | null;
        categoryId?: string | null;
        menuItemId?: string | null;
        isActive?: boolean;
    }): Promise<{
        category: {
            id: string;
            name: string;
            isActive: boolean;
            displayOrder: number;
            iconName: string | null;
            badgeColor: string | null;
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
            createdAt: Date;
            sku: string;
            category: string;
            baseUnitId: string;
            currentCostPerBaseUnit: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdMain: import("@prisma/client/runtime/library").Decimal;
            reorderThresholdKitchen: import("@prisma/client/runtime/library").Decimal;
            isActive: boolean;
            updatedAt: Date;
        };
        unit: {
            symbol: string;
            id: string;
            name: string;
            type: import("@prisma/client").$Enums.UnitType;
            baseMultiplier: import("@prisma/client/runtime/library").Decimal;
        };
        menuItem: {
            description: string | null;
            id: string;
            name: string;
            createdAt: Date;
            updatedAt: Date;
            categoryId: string;
            price: import("@prisma/client/runtime/library").Decimal;
            isDirectSale: boolean;
            directIngredientId: string | null;
            prepSection: string;
            imageUrl: string | null;
            isAvailable: boolean;
        };
    } & {
        id: string;
        name: string;
        createdAt: Date;
        isActive: boolean;
        updatedAt: Date;
        ingredientId: string | null;
        quantity: import("@prisma/client/runtime/library").Decimal;
        unitId: string | null;
        categoryId: string | null;
        price: import("@prisma/client/runtime/library").Decimal;
        menuItemId: string | null;
    }>;
    deleteAddon(id: string): Promise<{
        success: boolean;
        message: string;
    }>;
}
