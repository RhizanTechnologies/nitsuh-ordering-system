"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getClientIp = getClientIp;
exports.registerLoginAttempt = registerLoginAttempt;
exports.clearLoginAttempts = clearLoginAttempts;
const common_1 = require("@nestjs/common");
const ENTITY = 'LOGIN_ATTEMPT';
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_DEVICE = 5;
const MAX_PER_ACCOUNT = 20;
function getClientIp(req) {
    const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
    return forwarded || req?.ip || 'unknown';
}
async function registerLoginAttempt(prisma, userId, ip) {
    const attempt = await prisma.auditLog.create({
        data: { userId, action: 'ATTEMPT', entityName: ENTITY, entityId: userId, newValue: { ip } },
    });
    const recent = await prisma.auditLog.findMany({
        where: { entityName: ENTITY, entityId: userId, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
        select: { newValue: true },
    });
    const fromThisDevice = recent.filter((r) => r.newValue?.ip === ip).length;
    if (fromThisDevice > MAX_PER_DEVICE || recent.length > MAX_PER_ACCOUNT) {
        await prisma.auditLog.deleteMany({ where: { id: attempt.id } });
        throw new common_1.HttpException('Too many wrong attempts. Please wait 15 minutes, or ask the Manager to reset your PIN.', common_1.HttpStatus.TOO_MANY_REQUESTS);
    }
}
async function clearLoginAttempts(prisma, userId, ip) {
    await prisma.auditLog
        .deleteMany({
        where: {
            entityName: ENTITY,
            entityId: userId,
            ...(ip ? { newValue: { path: ['ip'], equals: ip } } : {}),
        },
    })
        .catch(() => { });
}
//# sourceMappingURL=login-attempts.js.map