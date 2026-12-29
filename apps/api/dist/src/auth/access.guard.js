"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessGuard = exports.UserAccess = exports.RequireCapability = exports.RequirePage = void 0;
exports.clearAccessCache = clearAccessCache;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const prisma_service_1 = require("../prisma.service");
const PAGES_KEY = 'access:pages';
const CAPABILITY_KEY = 'access:capability';
const RequirePage = (...pages) => (0, common_1.SetMetadata)(PAGES_KEY, pages);
exports.RequirePage = RequirePage;
const RequireCapability = (capability) => (0, common_1.SetMetadata)(CAPABILITY_KEY, capability);
exports.RequireCapability = RequireCapability;
const DEFAULT_ACCESS = {
    MANAGER: {
        pages: ['profit', 'staff', 'products', 'inventory', 'tables', 'pos', 'kds', 'barista', 'waiter'],
        capabilities: ['cancel_orders', 'apply_discounts', 'adjust_stock', 'reset_pins'],
    },
    HEAD_CHEF: { pages: ['kds', 'barista', 'products', 'inventory'], capabilities: ['adjust_stock'] },
    CASHIER: { pages: ['pos'], capabilities: ['apply_discounts'] },
    WAITER: { pages: ['waiter'], capabilities: [] },
    MAIN_STOREKEEPER: { pages: ['inventory', 'products', 'profit'], capabilities: ['adjust_stock'] },
    KITCHEN_STOREKEEPER: { pages: ['inventory', 'kds', 'products'], capabilities: ['adjust_stock'] },
    KITCHEN_STAFF: { pages: ['kds'], capabilities: [] },
    BARISTA: { pages: ['barista'], capabilities: [] },
};
const CACHE_MS = 5000;
let cachedMatrix = null;
function clearAccessCache() {
    cachedMatrix = null;
}
class UserAccess {
    constructor(userId, role, granted) {
        this.userId = userId;
        this.role = role;
        this.granted = granted;
    }
    hasPage(...pages) {
        return this.role === 'OWNER' || pages.some((p) => !!this.granted?.pages?.includes(p));
    }
    can(capability) {
        return this.role === 'OWNER' || !!this.granted?.capabilities?.includes(capability);
    }
}
exports.UserAccess = UserAccess;
let AccessGuard = class AccessGuard {
    constructor(reflector, prisma) {
        this.reflector = reflector;
        this.prisma = prisma;
    }
    async canActivate(context) {
        const request = context.switchToHttp().getRequest();
        const user = request.user;
        if (!user)
            return false;
        const role = String(user.role || '').toUpperCase();
        const matrix = role === 'OWNER' ? {} : await this.loadMatrix();
        const access = new UserAccess(user.id, role, matrix[role]);
        request.access = access;
        const targets = [context.getHandler(), context.getClass()];
        const pages = this.reflector.getAllAndOverride(PAGES_KEY, targets);
        const capability = this.reflector.getAllAndOverride(CAPABILITY_KEY, targets);
        if ((pages?.length && !access.hasPage(...pages)) || (capability && !access.can(capability))) {
            throw new common_1.ForbiddenException('Your role does not have permission for this action. Please ask the Owner or Manager.');
        }
        return true;
    }
    async loadMatrix() {
        if (cachedMatrix && Date.now() - cachedMatrix.at < CACHE_MS)
            return cachedMatrix.value;
        const settings = (await this.prisma.businessSettings.findUnique({ where: { id: 'default' } })) ||
            (await this.prisma.businessSettings.findFirst());
        const saved = settings?.rolePermissions || {};
        const value = { ...DEFAULT_ACCESS, ...saved };
        cachedMatrix = { at: Date.now(), value };
        return value;
    }
};
exports.AccessGuard = AccessGuard;
exports.AccessGuard = AccessGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector,
        prisma_service_1.PrismaService])
], AccessGuard);
//# sourceMappingURL=access.guard.js.map