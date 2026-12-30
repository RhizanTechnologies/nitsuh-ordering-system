"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var PrismaService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.PrismaService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const clean_test_data_1 = require("./clean-test-data");
const clear_trial_orders_1 = require("./clear-trial-orders");
const add_extra_stock_1 = require("./add-extra-stock");
const amharic_first_1 = require("./amharic-first");
let PrismaService = PrismaService_1 = class PrismaService extends client_1.PrismaClient {
    constructor() {
        super(...arguments);
        this.logger = new common_1.Logger(PrismaService_1.name);
    }
    async onModuleInit() {
        try {
            await this.$connect();
            this.logger.log('Prisma successfully connected to database');
            try {
                await this.$executeRawUnsafe(`ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "notes" TEXT;`);
                this.logger.log('Auto-migration: Ensured "notes" column exists on Order table.');
            }
            catch (colErr) {
                this.logger.warn(`Could not run notes column migration: ${colErr?.message}`);
            }
            try {
                await this.$executeRawUnsafe(`DROP INDEX IF EXISTS "Order_orderNumber_key";`);
                await this.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "Order_orderNumber_idx" ON "Order"("orderNumber");`);
                this.logger.log('Auto-migration: Ensured Order_orderNumber_key unique constraint is relaxed for daily resets.');
            }
            catch (idxErr) {
                this.logger.warn(`Could not update orderNumber index: ${idxErr?.message}`);
            }
            await (0, clean_test_data_1.cleanTestDataOnce)(this);
            await (0, add_extra_stock_1.addExtraStockOnce)(this);
            await (0, amharic_first_1.amharicFirstNamesOnce)(this);
            await (0, clear_trial_orders_1.clearTrialOrdersOnce)(this);
        }
        catch (err) {
            this.logger.error('Database connection error on boot:', err?.message || err);
        }
    }
    async onModuleDestroy() {
        await this.$disconnect();
    }
};
exports.PrismaService = PrismaService;
exports.PrismaService = PrismaService = PrismaService_1 = __decorate([
    (0, common_1.Injectable)()
], PrismaService);
//# sourceMappingURL=prisma.service.js.map