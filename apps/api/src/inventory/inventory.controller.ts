import { Controller, Get, Post, Patch, Delete, Body, Param, Query, UseGuards, Request, ForbiddenException } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessGuard, RequireCapability, RequirePage } from '../auth/access.guard';
import { InventoryService } from './inventory.service';
import { ResellDelivery, ResellService, ResellSetup } from './resell.service';
import { LocationType } from '@cafe/shared-types';

@UseGuards(AuthGuard('jwt'), AccessGuard)
@RequirePage('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(
    private inventoryService: InventoryService,
    private resellService: ResellService,
  ) {}

  @RequireCapability('adjust_stock')
  @Post('resell/:menuItemId')
  async setupResellItem(@Request() req: any, @Param('menuItemId') menuItemId: string, @Body() body: ResellSetup) {
    return this.resellService.setup(menuItemId, body, req.user);
  }

  @RequireCapability('adjust_stock')
  @Post('resell/:menuItemId/delivery')
  async receiveResellItem(@Request() req: any, @Param('menuItemId') menuItemId: string, @Body() body: ResellDelivery) {
    return this.resellService.receive(menuItemId, body, req.user);
  }

  @Get('balances')
  async getBalances(@Query('location') location?: LocationType, @Query('role') role?: string) {
    if (role === 'HEAD_CHEF' || role === 'KITCHEN_STOREKEEPER' || role === 'KITCHEN_STAFF') {
      return this.inventoryService.getStockBalances(LocationType.KITCHEN_STORE);
    }
    return this.inventoryService.getStockBalances(location);
  }

  @Post('sync-catalog')
  async syncCatalog(@Request() req: any) {
    // Rewrites names, prices and recipes from the built-in catalog, so only the Owner may run it
    if (req.user.role !== 'OWNER') {
      throw new ForbiddenException('Only the Owner can restore the built-in menu catalog');
    }
    await this.inventoryService.syncNitsuhCatalogSafely();
    return { success: true };
  }

  @RequirePage('inventory', 'products')
  @Get('categories')
  async getStockCategories() {
    return this.inventoryService.getStockCategories();
  }

  @Post('categories')
  async createStockCategory(@Request() req: any, @Body() body: { name: string; userId?: string }) {
    return this.inventoryService.createStockCategory(body.name, req.user.id);
  }

  @Patch('categories')
  async renameStockCategory(@Request() req: any, @Body() body: { oldName: string; newName: string; userId?: string }) {
    return this.inventoryService.renameStockCategory(body.oldName, body.newName, req.user.id);
  }

  @Delete('categories')
  async deleteStockCategory(@Request() req: any, @Body() body: { name: string; userId?: string }, @Query('name') queryName?: string) {
    return this.inventoryService.deleteStockCategory(body?.name || queryName || '', req.user.id);
  }

  @Post('ingredients/:id/flag-low-stock')
  async flagLowStock(@Request() req: any, @Param('id') id: string, @Body() body: { userId?: string }) {
    return this.inventoryService.flagIngredientLowStock(id, req.user.id);
  }

  @Post('ingredients/:id/give-kitchen')
  async giveNonCountableToKitchen(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { quantity: number; userId?: string; notes?: string },
  ) {
    return this.inventoryService.giveNonCountableToKitchen(id, body.quantity, req.user.id, body?.notes);
  }

  @Patch('ingredients/:id/meta')
  async updateIngredientMeta(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: { isCountable?: boolean; manualLowStockFlag?: boolean; userId?: string },
  ) {
    return this.inventoryService.setIngredientMeta(id, body, req.user.id);
  }

  @RequirePage('inventory', 'products')
  @Get('ingredients/meta')
  async getIngredientsMeta() {
    const map = await this.inventoryService.getIngredientMetaMap();
    return Object.fromEntries(map.entries());
  }

  @Get('stock-add-requests')
  async getStockAddRequests() {
    return this.inventoryService.getStockAddRequests();
  }

  @RequireCapability('adjust_stock')
  @Post('stock-add-requests')
  async createStockAddRequest(
    @Request() req: any,
    @Body() body: { userId: string; items: { ingredientId: string; quantity: number; notes?: string }[]; notes?: string },
  ) {
    return this.inventoryService.createStockAddRequest(req.user.id, body.items, body.notes);
  }

  @Post('stock-add-requests/:id/approve')
  async approveStockAddRequest(@Request() req: any, @Param('id') id: string, @Body() body: { userId: string }) {
    return this.inventoryService.reviewStockAddRequest(id, req.user.id, true);
  }

  @Post('stock-add-requests/:id/reject')
  async rejectStockAddRequest(@Request() req: any, @Param('id') id: string, @Body() body: { userId: string }) {
    return this.inventoryService.reviewStockAddRequest(id, req.user.id, false);
  }

  @Get('alerts')
  async getAlerts(@Query('role') role?: string) {
    const loc = (role === 'HEAD_CHEF' || role === 'KITCHEN_STOREKEEPER' || role === 'KITCHEN_STAFF')
      ? LocationType.KITCHEN_STORE
      : undefined;
    return this.inventoryService.getLowStockAlerts(loc);
  }

  @Get('transfers')
  async getTransfers() {
    return this.inventoryService.getTransfers();
  }

  @Post('transfers/request')
  async requestTransfer(
    @Request() req: any,
    @Body()
    body: {
      requestedById: string;
      items: { ingredientId: string; requestedQty: number; unitId: string }[];
      notes?: string;
    },
  ) {
    return this.inventoryService.requestTransfer(req.user.id, body.items, body.notes);
  }

  @Post('transfers/:id/dispatch')
  async dispatchTransfer(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      approvedById: string;
      dispatchedItems: { itemId: string; dispatchedQty: number }[];
    },
  ) {
    return this.inventoryService.dispatchTransfer(id, req.user.id, body.dispatchedItems);
  }

  @Post('transfers/dispatch-batch')
  async dispatchDirectBatch(
    @Request() req: any,
    @Body()
    body: {
      senderId?: string;
      userId?: string;
      items: { ingredientId: string; quantity: number }[];
      notes?: string;
    },
  ) {
    const sender = req.user.id;
    return this.inventoryService.dispatchDirectBatch(sender, body.items, body.notes);
  }

  @Post('transfers/:id/reject')
  async rejectTransfer(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      rejectedById?: string;
      userId?: string;
      reason?: string;
    },
  ) {
    const rejector = req.user.id;
    return this.inventoryService.rejectTransfer(id, rejector, body.reason);
  }

  @Patch('ingredients/:id/thresholds')
  async updateIngredientThresholds(
    @Param('id') id: string,
    @Body()
    body: {
      reorderThresholdMain?: number;
      reorderThresholdKitchen?: number;
    },
  ) {
    return this.inventoryService.updateIngredientThresholds(id, body);
  }

  @Post('transfers/:id/receive')
  async receiveTransfer(
    @Request() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      receivedById?: string;
      userId?: string;
      receivedItems?: { itemId?: string; ingredientId?: string; receivedQty: number }[];
      items?: { itemId?: string; ingredientId?: string; receivedQty: number }[];
    },
  ) {
    const receiverId = req.user.id;
    const items = body.receivedItems || body.items || [];
    return this.inventoryService.receiveTransfer(id, receiverId, items);
  }

  @Post('wastage')
  async recordWastage(
    @Request() req: any,
    @Body()
    body: {
      userId: string;
      ingredientId: string;
      quantity: number;
      reason: string;
      locationType?: LocationType;
    },
  ) {
    return this.inventoryService.recordWastage(
      req.user.id,
      body.ingredientId,
      body.quantity,
      body.reason,
      body.locationType,
    );
  }

  @Post('wastage/dish')
  async recordDishWastage(
    @Request() req: any,
    @Body()
    body: {
      userId: string;
      menuItemId: string;
      quantity: number;
      reason: string;
    },
  ) {
    return this.inventoryService.recordDishWastage(
      req.user.id,
      body.menuItemId,
      body.quantity,
      body.reason,
    );
  }

  @Get('wastage/requests')
  async getWastageRequests() {
    return this.inventoryService.getWastageRequests();
  }

  @Post('wastage/:id/confirm')
  async confirmWastageRequest(@Request() req: any, @Param('id') id: string, @Body() body: { userId: string }) {
    return this.inventoryService.confirmWastageRequest(id, req.user.id);
  }

  @Post('wastage/:id/reject')
  async rejectWastageRequest(@Request() req: any, @Param('id') id: string, @Body() body: { userId: string }) {
    return this.inventoryService.rejectWastageRequest(id, req.user.id);
  }

  @Get('ledger')
  async getLedger(
    @Query('limit') limit?: string,
    @Query('page') page?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('date') date?: string,
  ) {
    const lim = limit !== undefined ? parseInt(limit, 10) : undefined;
    const pg = page ? parseInt(page, 10) : 1;
    return this.inventoryService.getLedger(lim, pg, type, search, date);
  }

  @Get('suppliers')
  async getSuppliers() {
    return this.inventoryService.getSuppliers();
  }

  @Post('suppliers')
  async createSupplier(@Body() body: { name: string; contactPerson?: string; phone?: string; email?: string; address?: string }) {
    return this.inventoryService.createSupplier(body);
  }

  @Patch('suppliers/:id')
  async updateSupplier(
    @Param('id') id: string,
    @Body() body: { name?: string; contactPerson?: string; phone?: string; email?: string; address?: string },
  ) {
    return this.inventoryService.updateSupplier(id, body);
  }

  @Delete('suppliers/:id')
  async deleteSupplier(@Param('id') id: string) {
    return this.inventoryService.deleteSupplier(id);
  }

  @RequireCapability('adjust_stock')
  @Post('purchases')
  async recordPurchaseReceipt(
    @Request() req: any,
    @Body()
    body: {
      supplierId: string;
      invoiceNumber?: string;
      createdById: string;
      notes?: string;
      destinationLocationType?: 'MAIN_STORE' | 'KITCHEN_STORE';
      items: { ingredientId: string; quantity: number; totalCost: number; unitId: string }[];
    },
  ) {
    return this.inventoryService.recordPurchaseReceipt({ ...body, createdById: req.user.id });
  }

  @RequirePage('inventory', 'products')
  @Post('recipes')
  async updateRecipe(
    @Body()
    body: {
      menuItemId: string;
      yieldPortions: number;
      ingredientsList: { ingredientId: string; quantity: number; unitId: string }[];
    },
  ) {
    return this.inventoryService.updateRecipe(body.menuItemId, body.yieldPortions, body.ingredientsList);
  }

  @RequireCapability('adjust_stock')
  @Post('adjust')
  async adjustStock(
    @Request() req: any,
    @Body()
    body: {
      userId?: string;
      locationType: LocationType;
      ingredientId: string;
      deltaQuantity?: number;
      targetQuantity?: number;
      reason: string;
    },
  ) {
    const actorId = req.user.id;
    return this.inventoryService.adjustStock(
      actorId,
      body.locationType,
      body.ingredientId,
      body.deltaQuantity,
      body.reason,
      {
        targetQuantity: body.targetQuantity,
        actorRole: req.user?.role,
      },
    );
  }

  @Post('transfers/direct-dispatch')
  async directDispatch(
    @Request() req: any,
    @Body()
    body: {
      sentById?: string;
      userId?: string;
      items?: { ingredientId: string; quantity: number }[];
      ingredientId?: string;
      quantity?: number;
      notes?: string;
    },
  ) {
    const senderId = req.user.id;
    const items = body.items || (body.ingredientId && body.quantity ? [{ ingredientId: body.ingredientId, quantity: Number(body.quantity) }] : []);
    return this.inventoryService.directDispatchTransfer(senderId, items, body.notes);
  }

  @RequirePage('inventory', 'products')
  @Get('ingredients')
  async getIngredients() {
    return this.inventoryService.getIngredients();
  }

  @RequirePage('inventory', 'products')
  @Get('units')
  async getUnits() {
    return this.inventoryService.getUnits();
  }

  @RequireCapability('adjust_stock')
  @Post('ingredients')
  async createIngredient(
    @Body()
    body: {
      name: string;
      sku?: string;
      category?: string;
      baseUnitId: string;
      currentCostPerBaseUnit: number;
      reorderThresholdMain?: number;
      reorderThresholdKitchen?: number;
      initialMainStock?: number;
      initialKitchenStock?: number;
    },
  ) {
    return this.inventoryService.createIngredient(body);
  }

  @RequireCapability('adjust_stock')
  @Patch('ingredients/:id')
  async updateIngredient(
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      sku?: string;
      category?: string;
      baseUnitId?: string;
      currentCostPerBaseUnit?: number;
      reorderThresholdMain?: number;
      reorderThresholdKitchen?: number;
      isActive?: boolean;
    },
  ) {
    return this.inventoryService.updateIngredient(id, body);
  }

  @RequireCapability('adjust_stock')
  @Delete('ingredients/:id')
  async deleteIngredient(@Param('id') id: string) {
    return this.inventoryService.deleteIngredient(id);
  }
}
