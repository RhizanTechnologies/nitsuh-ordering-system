"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = void 0;
const common_1 = require("@nestjs/common");
const crypto = __importStar(require("crypto"));
const prisma_service_1 = require("../prisma.service");
let NotificationsService = class NotificationsService {
    constructor(prisma) {
        this.prisma = prisma;
        this.vapidReady = false;
        this.cachedPublicKey = null;
        this.webpushModule = null;
    }
    async getWebPush() {
        if (this.webpushModule)
            return this.webpushModule;
        const mod = await Function('return import("web-push")')();
        this.webpushModule = mod?.default || mod;
        return this.webpushModule;
    }
    normalizeRole(role) {
        const r = String(role || '').toUpperCase();
        if (r === 'MAIN_STOREKEEPER')
            return 'MANAGER';
        if (r === 'KITCHEN_STOREKEEPER')
            return 'HEAD_CHEF';
        return r;
    }
    async ensureVapidKeys() {
        const webpush = await this.getWebPush();
        const envPub = process.env.VAPID_PUBLIC_KEY;
        const envPriv = process.env.VAPID_PRIVATE_KEY;
        if (envPub && envPriv) {
            if (!this.vapidReady) {
                webpush.setVapidDetails('mailto:alerts@nitsuhcafe.local', envPub, envPriv);
                this.vapidReady = true;
                this.cachedPublicKey = envPub;
            }
            return { publicKey: envPub, privateKey: envPriv };
        }
        const existing = await this.prisma.auditLog.findFirst({
            where: { entityName: 'SYSTEM_CONFIG', entityId: 'VAPID_KEYS' },
            orderBy: { createdAt: 'desc' },
        });
        const stored = existing?.newValue || {};
        if (stored.publicKey && stored.privateKey) {
            if (!this.vapidReady) {
                webpush.setVapidDetails('mailto:alerts@nitsuhcafe.local', stored.publicKey, stored.privateKey);
                this.vapidReady = true;
                this.cachedPublicKey = stored.publicKey;
            }
            return { publicKey: stored.publicKey, privateKey: stored.privateKey };
        }
        const generated = webpush.generateVAPIDKeys();
        const actor = await this.prisma.user.findFirst({ where: { isActive: true }, select: { id: true } });
        if (actor) {
            await this.prisma.auditLog.create({
                data: {
                    userId: actor.id,
                    action: 'VAPID_GENERATED',
                    entityName: 'SYSTEM_CONFIG',
                    entityId: 'VAPID_KEYS',
                    reason: 'Auto-generated Web Push VAPID keys',
                    newValue: { publicKey: generated.publicKey, privateKey: generated.privateKey },
                },
            }).catch(() => { });
        }
        webpush.setVapidDetails('mailto:alerts@nitsuhcafe.local', generated.publicKey, generated.privateKey);
        this.vapidReady = true;
        this.cachedPublicKey = generated.publicKey;
        return generated;
    }
    async getVapidPublicKey() {
        if (this.cachedPublicKey)
            return { publicKey: this.cachedPublicKey };
        const { publicKey } = await this.ensureVapidKeys();
        return { publicKey };
    }
    hashEndpoint(endpoint) {
        return crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 32);
    }
    async saveSubscription(userId, role, subscription) {
        if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
            return { ok: false };
        }
        const actor = userId
            ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true } })
            : null;
        const resolvedUserId = actor?.id || (await this.prisma.user.findFirst({ where: { isActive: true }, select: { id: true } }))?.id;
        if (!resolvedUserId)
            return { ok: false };
        const endpointHash = this.hashEndpoint(subscription.endpoint);
        const normalizedRole = this.normalizeRole(actor?.role || role);
        await this.prisma.auditLog.deleteMany({
            where: { entityName: 'PUSH_SUBSCRIPTION', entityId: endpointHash },
        }).catch(() => { });
        await this.prisma.auditLog.create({
            data: {
                userId: resolvedUserId,
                action: 'PUSH_SUBSCRIBED',
                entityName: 'PUSH_SUBSCRIPTION',
                entityId: endpointHash,
                reason: `Web Push enabled for ${normalizedRole}`,
                newValue: {
                    userId: resolvedUserId,
                    role: normalizedRole,
                    subscription,
                },
            },
        });
        return { ok: true, role: normalizedRole };
    }
    async removeSubscription(endpoint) {
        if (!endpoint)
            return { ok: true };
        const endpointHash = this.hashEndpoint(endpoint);
        await this.prisma.auditLog.deleteMany({
            where: { entityName: 'PUSH_SUBSCRIPTION', entityId: endpointHash },
        }).catch(() => { });
        return { ok: true };
    }
    async notifyRoles(payload) {
        try {
            const normalizedTargets = Array.from(new Set((payload.targetRoles || []).map((r) => this.normalizeRole(r))));
            if (normalizedTargets.length === 0)
                return;
            const actor = (payload.excludeUserId
                ? await this.prisma.user.findUnique({ where: { id: payload.excludeUserId }, select: { id: true } })
                : null) ||
                (await this.prisma.user.findFirst({ where: { isActive: true }, select: { id: true } }));
            if (actor) {
                await this.prisma.auditLog.create({
                    data: {
                        userId: actor.id,
                        action: payload.type,
                        entityName: 'APP_NOTIFICATION',
                        entityId: payload.dedupKey || `${payload.type}-${Date.now()}`,
                        reason: payload.title,
                        newValue: {
                            type: payload.type,
                            title: payload.title,
                            message: payload.message,
                            url: payload.url || '/',
                            targetRoles: normalizedTargets,
                            orderNumber: payload.orderNumber,
                            tableNumber: payload.tableNumber,
                            dedupKey: payload.dedupKey,
                        },
                    },
                }).catch(() => { });
            }
            const webpush = await this.getWebPush();
            await this.ensureVapidKeys();
            const subs = await this.prisma.auditLog.findMany({
                where: { entityName: 'PUSH_SUBSCRIPTION' },
                orderBy: { createdAt: 'desc' },
            });
            const pushBody = JSON.stringify({
                title: payload.title,
                body: payload.message,
                url: payload.url || '/',
                type: payload.type,
                tag: payload.dedupKey || `${payload.type}-${payload.orderNumber || Date.now()}`,
            });
            const staleIds = [];
            await Promise.all(subs.map(async (row) => {
                const val = row.newValue || {};
                const subRole = this.normalizeRole(val.role);
                if (!normalizedTargets.includes(subRole))
                    return;
                if (!val.subscription?.endpoint)
                    return;
                try {
                    await webpush.sendNotification(val.subscription, pushBody, { TTL: 300 });
                }
                catch (err) {
                    if (err?.statusCode === 404 || err?.statusCode === 410) {
                        staleIds.push(row.id);
                    }
                }
            }));
            if (staleIds.length > 0) {
                await this.prisma.auditLog.deleteMany({
                    where: { id: { in: staleIds } },
                }).catch(() => { });
            }
        }
        catch {
        }
    }
    async getNotificationsForRole(role, _userId, since) {
        const normalizedRole = this.normalizeRole(role);
        const where = { entityName: 'APP_NOTIFICATION' };
        if (since && Number.isFinite(since) && since > 0) {
            where.createdAt = { gt: new Date(since) };
        }
        const logs = await this.prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 60,
        });
        return logs
            .filter((l) => {
            const val = l.newValue || {};
            const targets = Array.isArray(val.targetRoles) ? val.targetRoles : [];
            return targets.includes(normalizedRole);
        })
            .slice(0, 40)
            .map((l) => {
            const val = l.newValue || {};
            return {
                id: l.id,
                dedupKey: val.dedupKey || l.entityId,
                type: val.type || l.action,
                title: val.title || l.reason || 'Notification',
                message: val.message || '',
                url: val.url || '/',
                orderNumber: val.orderNumber,
                tableNumber: val.tableNumber,
                timestamp: l.createdAt.getTime(),
            };
        });
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], NotificationsService);
//# sourceMappingURL=notifications.service.js.map