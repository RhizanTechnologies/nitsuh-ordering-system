"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const app_controller_1 = require("./app.controller");
const prisma_service_1 = require("./prisma.service");
const events_gateway_1 = require("./events/events.gateway");
const auth_module_1 = require("./auth/auth.module");
const users_module_1 = require("./users/users.module");
const menu_module_1 = require("./menu/menu.module");
const photo_links_1 = require("./menu/photo-links");
const inventory_module_1 = require("./inventory/inventory.module");
const orders_module_1 = require("./orders/orders.module");
const analytics_module_1 = require("./analytics/analytics.module");
const notifications_module_1 = require("./notifications/notifications.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            menu_module_1.MenuModule,
            inventory_module_1.InventoryModule,
            orders_module_1.OrdersModule,
            analytics_module_1.AnalyticsModule,
            notifications_module_1.NotificationsModule,
        ],
        controllers: [app_controller_1.AppController],
        providers: [prisma_service_1.PrismaService, events_gateway_1.EventsGateway, { provide: core_1.APP_INTERCEPTOR, useClass: photo_links_1.PhotoLinksInterceptor }],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map