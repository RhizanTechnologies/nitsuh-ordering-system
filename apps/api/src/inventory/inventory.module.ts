import { Module } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { ResellService } from './resell.service';
import { InventoryController } from './inventory.controller';
import { PrismaService } from '../prisma.service';
import { EventsGateway } from '../events/events.gateway';

@Module({
  controllers: [InventoryController],
  providers: [InventoryService, ResellService, PrismaService, EventsGateway],
  exports: [InventoryService],
})
export class InventoryModule {}
