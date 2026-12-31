import { Controller, Get, Post, Put, Body, Param, Query, Patch, BadRequestException, ForbiddenException, HttpException, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AccessGuard, RequirePage } from '../auth/access.guard';
import { OrderItemInput, OrdersService } from './orders.service';
import { OrderStatus, OrderType, PaymentMethod } from '@cafe/shared-types';

@UseGuards(AuthGuard('jwt'), AccessGuard)
@Controller('orders')
export class OrdersController {
  constructor(private ordersService: OrdersService) {}

  @RequirePage('pos', 'kds', 'barista', 'waiter', 'tables')
  @Get()
  async getOrders(
    @Req() req: any,
    @Query('statuses') statuses?: string,
    @Query('tableId') tableId?: string,
    @Query('waiterId') waiterId?: string,
    @Query('limit') limit?: string,
  ) {
    const statusArray = statuses ? (statuses.split(',') as OrderStatus[]) : undefined;
    const parsedLimit = limit ? parseInt(limit, 10) : undefined;
    return this.ordersService.getOrders({
      statuses: statusArray,
      tableId,
      waiterId,
      limit: parsedLimit,
      includeBatch: req.access.role === 'OWNER',
    });
  }

  @RequirePage('pos')
  @Post('batch')
  async createBatchOrder(
    @Req() req: any,
    @Body()
    body: {
      day: string;
      countRevenue: boolean;
      clientRequestId?: string;
      items: { menuItemId: string; quantity: number }[];
    },
  ) {
    if (req.access.role !== 'OWNER') {
      throw new ForbiddenException('Only the Owner can record a batch order.');
    }
    return this.ordersService.createBatchOrder({ ...body, userId: req.user.id });
  }

  @RequirePage('kds', 'pos')
  @Post('beu')
  async createBeuOrder(
    @Req() req: any,
    @Body()
    body: {
      userId: string;
      customerName?: string;
      externalRef?: string;
      notes?: string;
      items: { menuItemId: string; quantity: number; notes?: string }[];
    },
  ) {
    return this.ordersService.createBeuOrder({ ...body, userId: req.user.id });
  }

  @RequirePage('profit')
  @Get('beu')
  async getBeuOrders(
    @Query('timeframe') timeframe?: 'day' | 'week' | 'month' | 'year',
  ) {
    return this.ordersService.getBeuOrders(timeframe);
  }

  @RequirePage('profit', 'kds', 'pos')
  @Get('beu-settings')
  async getBeuSettings() {
    return this.ordersService.getBeuSettings();
  }

  @RequirePage('profit')
  @Patch('beu-settings')
  async updateBeuSettings(
    @Req() req: any,
    @Body() body: { discountPercent: number; userId?: string },
  ) {
    if (req.access.role !== 'OWNER') {
      throw new ForbiddenException('Only the Owner can change the beU discount.');
    }
    return this.ordersService.updateBeuSettings(body.discountPercent, req.user.id);
  }

  @RequirePage('pos', 'waiter')
  @Get('waiter-slips')
  async getWaiterSlips() {
    return this.ordersService.getWaiterDraftSlips();
  }

  @RequirePage('waiter', 'pos')
  @Post('waiter-note')
  async createWaiterDraftNote(
    @Req() req: any,
    @Body()
    body: {
      tableId?: string;
      customerName?: string;
      clientRequestId?: string;
      waiterId: string;
      orderType?: OrderType;
      notes?: string;
      discount?: number;
      discountPercent?: number;
      items: OrderItemInput[];
    },
  ) {
    try {
      return await this.ordersService.createWaiterDraftNote({
        ...body,
        // A waiter always files orders under their own name
        waiterId: req.access.hasPage('pos') ? body.waiterId : req.user.id,
        access: req.access,
      });
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      console.error('ERROR in createWaiterDraftNote:', err);
      throw new BadRequestException(err?.message || 'Failed to create waiter draft note');
    }
  }

  @RequirePage('waiter', 'pos')
  @Put(':id/draft-note')
  async updateWaiterDraftNotePut(
    @Param('id') id: string,
    @Body()
    body: {
      waiterId?: string;
      tableId?: string;
      customerName?: string;
      notes?: string;
      items: OrderItemInput[];
    },
  ) {
    try {
      return await this.ordersService.updateWaiterDraftNote(id, body);
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      console.error('ERROR in updateWaiterDraftNotePut:', err);
      throw new BadRequestException(err?.message || 'Failed to update waiter draft note');
    }
  }

  @RequirePage('waiter', 'pos')
  @Patch(':id/draft-note')
  async updateWaiterDraftNotePatch(
    @Param('id') id: string,
    @Body()
    body: {
      waiterId?: string;
      tableId?: string;
      customerName?: string;
      notes?: string;
      items: OrderItemInput[];
    },
  ) {
    try {
      return await this.ordersService.updateWaiterDraftNote(id, body);
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      console.error('ERROR in updateWaiterDraftNotePatch:', err);
      throw new BadRequestException(err?.message || 'Failed to update waiter draft note');
    }
  }

  @RequirePage('pos')
  @Post('pos')
  async createPosOrder(
    @Req() req: any,
    @Body()
    body: {
      cashierId: string;
      confirm?: boolean;
      tableId?: string;
      customerName?: string;
      clientRequestId?: string;
      waiterId?: string;
      orderType: OrderType;
      discount?: number;
      discountPercent?: number;
      items: { menuItemId: string; quantity: number; specialInstructions?: string }[];
    },
  ) {
    return this.ordersService.createPosOrder({ ...body, cashierId: req.user.id }, req.access);
  }

  @RequirePage('pos')
  @Post(':id/confirm')
  async confirmOrder(
    @Req() req: any,
    @Param('id') id: string,
  ) {
    return this.ordersService.confirmOrder(id, req.user.id);
  }

  @RequirePage('pos')
  @Put(':id/update-and-confirm')
  async updateAndConfirmOrderPut(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      cashierId: string;
      confirm?: boolean;
      tableId?: string;
      customerName?: string;
      orderType?: OrderType;
      discount?: number;
      discountPercent?: number;
      items: OrderItemInput[];
    },
  ) {
    try {
      return await this.ordersService.updateAndConfirmDraftNote(id, { ...body, cashierId: req.user.id }, req.access);
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      console.error('ERROR in updateAndConfirmOrderPut:', err);
      throw new BadRequestException(err?.message || 'Failed to update and confirm order');
    }
  }

  @RequirePage('pos')
  @Post(':id/update-and-confirm')
  async updateAndConfirmOrderPost(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      cashierId: string;
      confirm?: boolean;
      tableId?: string;
      customerName?: string;
      orderType?: OrderType;
      discount?: number;
      discountPercent?: number;
      items: OrderItemInput[];
    },
  ) {
    try {
      return await this.ordersService.updateAndConfirmDraftNote(id, { ...body, cashierId: req.user.id }, req.access);
    } catch (err: any) {
      if (err instanceof HttpException) throw err;
      console.error('ERROR in updateAndConfirmOrderPost:', err);
      throw new BadRequestException(err?.message || 'Failed to update and confirm order');
    }
  }

  @RequirePage('pos', 'waiter')
  @Post(':id/append-items')
  async appendItems(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      cashierId?: string;
      items: { menuItemId: string; quantity: number; specialInstructions?: string }[];
    },
  ) {
    return this.ordersService.appendItemsToOrder(id, {
      ...body,
      cashierId: req.user.id,
      fromPos: req.access.hasPage('pos'),
    });
  }

  @RequirePage('pos', 'kds', 'barista', 'waiter')
  @Patch(':id/status')
  async updateStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: OrderStatus; actorUserId?: string; reason?: string },
  ) {
    return this.ordersService.updateOrderStatus(id, body.status, req.user.id, req.access, body.reason);
  }

  @RequirePage('kds', 'barista')
  @Patch(':id/station-status')
  async updateStationStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { station: 'KITCHEN' | 'BARISTA'; status: 'PENDING' | 'PREPARING' | 'READY' | 'SERVED'; actorUserId?: string },
  ) {
    if (!req.access.hasPage(body.station === 'BARISTA' ? 'barista' : 'kds')) {
      throw new ForbiddenException('Your role does not run this station.');
    }
    return this.ordersService.updateStationOrderStatus(id, body.station, body.status, req.user.id);
  }

  @RequirePage('kds')
  @Post(':id/cooking-waste')
  async recordCookingWaste(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      userId?: string;
      orderItemId: string;
      quantity: number;
      reason?: string;
      removeFromCooking?: boolean;
    },
  ) {
    return this.ordersService.recordCookingStageWaste(id, { ...body, userId: req.user.id });
  }

  @RequirePage('pos')
  @Post(':id/payment')
  async recordPayment(
    @Param('id') id: string,
    @Body() body: { amount: number; paymentMethod: PaymentMethod; transactionRef?: string },
  ) {
    return this.ordersService.recordPayment(id, body);
  }
}
