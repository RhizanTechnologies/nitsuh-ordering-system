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
var UsersService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsersService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma.service");
const events_gateway_1 = require("../events/events.gateway");
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const crypto_1 = require("crypto");
const access_guard_1 = require("../auth/access.guard");
const login_attempts_1 = require("../auth/login-attempts");
const auth_service_1 = require("../auth/auth.service");
let UsersService = UsersService_1 = class UsersService {
    constructor(prisma, eventsGateway) {
        this.prisma = prisma;
        this.eventsGateway = eventsGateway;
        this.logger = new common_1.Logger(UsersService_1.name);
    }
    async getStaffDirectory() {
        return this.prisma.user.findMany({
            where: { isActive: true },
            select: {
                id: true,
                name: true,
                role: true,
                isActive: true,
            },
            orderBy: { name: 'asc' },
        });
    }
    async getAllUsers(requesterRole) {
        const where = {};
        if (requesterRole === 'MANAGER') {
            where.role = { not: client_1.UserRole.OWNER };
        }
        const users = await this.prisma.user.findMany({
            where,
            select: {
                id: true,
                name: true,
                employeeCode: true,
                email: true,
                role: true,
                customRole: true,
                pinCode: true,
                isActive: true,
                avatarUrl: true,
                createdAt: true,
                updatedAt: true,
                _count: {
                    select: {
                        ordersCreated: true,
                        ordersWaitered: true,
                        shifts: true,
                    },
                },
            },
            orderBy: [{ role: 'asc' }, { name: 'asc' }],
        });
        return users.map((u) => ({
            ...u,
            role: (u.customRole || u.role),
        }));
    }
    async getUserById(id, requesterRole) {
        const user = await this.prisma.user.findUnique({
            where: { id },
            select: {
                id: true,
                name: true,
                employeeCode: true,
                email: true,
                role: true,
                customRole: true,
                pinCode: true,
                isActive: true,
                avatarUrl: true,
                createdAt: true,
                updatedAt: true,
            },
        });
        if (!user) {
            throw new common_1.NotFoundException(`User with ID ${id} not found`);
        }
        if (requesterRole === 'MANAGER' && user.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot view Owner account details');
        }
        return {
            ...user,
            role: (user.customRole || user.role),
        };
    }
    async createUser(dto, creatorId) {
        if (dto.role === client_1.UserRole.OWNER) {
            throw new common_1.BadRequestException('Owner accounts cannot be created via staff registration. Owner is system reserved.');
        }
        const trimmedName = dto.name?.trim();
        if (!trimmedName) {
            throw new common_1.BadRequestException('Employee name is required');
        }
        let trimmedPin = dto.pinCode?.trim();
        if (dto.role === client_1.UserRole.MANAGER && !trimmedPin) {
            trimmedPin = String(Math.floor(100000 + Math.random() * 900000));
        }
        if (!trimmedPin || !/^\d{4,6}$/.test(trimmedPin)) {
            throw new common_1.BadRequestException('PIN code must be 4 to 6 digits');
        }
        const existingPinUser = await this.prisma.user.findFirst({
            where: { pinCode: trimmedPin, isActive: true },
        });
        if (existingPinUser) {
            throw new common_1.BadRequestException(`PIN code is already assigned to "${existingPinUser.name}". Each active staff must have a unique PIN.`);
        }
        let code = dto.employeeCode?.trim()?.toUpperCase();
        if (!code) {
            code = await this.generateNextEmployeeCode();
        }
        else {
            const existingCode = await this.prisma.user.findUnique({
                where: { employeeCode: code },
            });
            if (existingCode) {
                throw new common_1.BadRequestException(`Employee Code "${code}" is already taken`);
            }
        }
        const internalEmail = `${code.toLowerCase().replace(/[^a-z0-9]/g, '')}@nitsuh.local`;
        const chosenPass = dto.password?.trim();
        if (dto.role === client_1.UserRole.MANAGER && !chosenPass) {
            throw new common_1.BadRequestException('A password is required for Manager accounts');
        }
        if (chosenPass && auth_service_1.DEFAULT_PASSWORDS.includes(chosenPass)) {
            throw new common_1.BadRequestException('This password is too well known. Please choose a different one.');
        }
        const rawPass = chosenPass || (0, crypto_1.randomBytes)(24).toString('hex');
        const passwordHash = await bcrypt.hash(rawPass, 10);
        const isCustomRole = !Object.values(client_1.UserRole).includes(dto.role);
        const dbRole = isCustomRole ? client_1.UserRole.CASHIER : dto.role;
        const customRoleValue = isCustomRole ? String(dto.role).toUpperCase().trim() : null;
        const user = await this.prisma.user.create({
            data: {
                name: trimmedName,
                employeeCode: code,
                email: internalEmail,
                pinCode: trimmedPin,
                passwordHash,
                role: dbRole,
                customRole: customRoleValue,
                isActive: dto.isActive !== undefined ? dto.isActive : true,
                avatarUrl: dto.avatarUrl || null,
            },
            select: {
                id: true,
                name: true,
                employeeCode: true,
                email: true,
                role: true,
                customRole: true,
                pinCode: true,
                isActive: true,
                avatarUrl: true,
                createdAt: true,
            },
        });
        const effectiveRole = user.customRole || user.role;
        if (creatorId) {
            await this.prisma.auditLog
                .create({
                data: {
                    userId: creatorId,
                    action: 'CREATE_USER',
                    entityName: 'User',
                    entityId: user.id,
                    newValue: { name: user.name, role: effectiveRole, code: user.employeeCode },
                    reason: `Registered new employee ${user.name} (${effectiveRole})`,
                },
            })
                .catch(() => { });
        }
        return {
            ...user,
            role: effectiveRole,
        };
    }
    async updateUser(id, dto, updaterId, updaterRole) {
        const existing = await this.getUserById(id, updaterRole);
        if (updaterRole === 'MANAGER' && existing.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot modify Owner accounts');
        }
        const updateData = {};
        if (dto.name !== undefined) {
            const trimmed = dto.name.trim();
            if (!trimmed)
                throw new common_1.BadRequestException('Name cannot be empty');
            updateData.name = trimmed;
        }
        if (dto.role !== undefined) {
            if (dto.role === client_1.UserRole.OWNER && existing.role !== client_1.UserRole.OWNER) {
                throw new common_1.BadRequestException('Staff roles cannot be changed to Owner');
            }
            const isCustomRole = !Object.values(client_1.UserRole).includes(dto.role);
            updateData.role = isCustomRole ? client_1.UserRole.CASHIER : dto.role;
            updateData.customRole = isCustomRole ? String(dto.role).toUpperCase().trim() : null;
        }
        if (dto.avatarUrl !== undefined) {
            updateData.avatarUrl = dto.avatarUrl;
        }
        if (dto.isActive !== undefined) {
            updateData.isActive = dto.isActive;
        }
        if (dto.employeeCode !== undefined) {
            const code = dto.employeeCode.trim().toUpperCase();
            if (code !== existing.employeeCode) {
                const conflict = await this.prisma.user.findUnique({
                    where: { employeeCode: code },
                });
                if (conflict && conflict.id !== id) {
                    throw new common_1.BadRequestException(`Employee Code "${code}" is already taken`);
                }
                updateData.employeeCode = code;
            }
        }
        const updated = await this.prisma.user.update({
            where: { id },
            data: updateData,
            select: {
                id: true,
                name: true,
                employeeCode: true,
                email: true,
                role: true,
                customRole: true,
                pinCode: true,
                isActive: true,
                avatarUrl: true,
                updatedAt: true,
            },
        });
        return {
            ...updated,
            role: (updated.customRole || updated.role),
        };
    }
    async resetPin(id, newPin, modifierId, modifierRole) {
        const existing = await this.getUserById(id, modifierRole);
        if (modifierRole === 'MANAGER' && existing.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot reset Owner PIN');
        }
        const trimmedPin = newPin?.trim();
        if (!trimmedPin || !/^\d{4,6}$/.test(trimmedPin)) {
            throw new common_1.BadRequestException('PIN code must be between 4 and 6 digits');
        }
        const conflict = await this.prisma.user.findFirst({
            where: { pinCode: trimmedPin, isActive: true, NOT: { id } },
        });
        if (conflict) {
            throw new common_1.BadRequestException(`PIN is already assigned to "${conflict.name}". Choose a distinct PIN code.`);
        }
        const updated = await this.prisma.user.update({
            where: { id },
            data: { pinCode: trimmedPin },
            select: {
                id: true,
                name: true,
                employeeCode: true,
                role: true,
                pinCode: true,
                updatedAt: true,
            },
        });
        await (0, login_attempts_1.clearLoginAttempts)(this.prisma, id);
        if (modifierId) {
            await this.prisma.auditLog
                .create({
                data: {
                    userId: modifierId,
                    action: 'RESET_USER_PIN',
                    entityName: 'User',
                    entityId: id,
                    reason: `PIN reset for ${updated.name}`,
                },
            })
                .catch(() => { });
        }
        return updated;
    }
    async resetPassword(id, newPass, modifierId) {
        const trimmed = newPass?.trim();
        if (!trimmed || trimmed.length < 6) {
            throw new common_1.BadRequestException('Password must be at least 6 characters');
        }
        if (auth_service_1.DEFAULT_PASSWORDS.includes(trimmed)) {
            throw new common_1.BadRequestException('This password is too well known. Please choose a different one.');
        }
        const passwordHash = await bcrypt.hash(trimmed, 10);
        const updated = await this.prisma.user.update({
            where: { id },
            data: { passwordHash },
            select: { id: true, name: true, employeeCode: true, role: true },
        });
        await (0, login_attempts_1.clearLoginAttempts)(this.prisma, id);
        return { message: `Password successfully updated for ${updated.name}` };
    }
    async toggleStatus(id, requesterId, requesterRole) {
        if (id === requesterId) {
            throw new common_1.BadRequestException('You cannot disable your own active account while logged in');
        }
        const user = await this.getUserById(id, requesterRole);
        if (requesterRole === 'MANAGER' && user.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot alter Owner status');
        }
        if (requesterRole === 'MANAGER' && user.role === client_1.UserRole.MANAGER) {
            throw new common_1.ForbiddenException('Managers cannot disable other Managers. Only the Owner can manage management accounts.');
        }
        const newStatus = !user.isActive;
        const updated = await this.prisma.user.update({
            where: { id },
            data: { isActive: newStatus },
            select: {
                id: true,
                name: true,
                employeeCode: true,
                role: true,
                isActive: true,
            },
        });
        this.eventsGateway.broadcastUserStatus(id, newStatus);
        return updated;
    }
    async deleteUser(id, requesterId, requesterRole) {
        if (id === requesterId) {
            throw new common_1.BadRequestException('You cannot delete or archive your own account');
        }
        const user = await this.getUserById(id, requesterRole);
        if (user.role === client_1.UserRole.OWNER) {
            throw new common_1.BadRequestException('Owner account cannot be deleted or archived');
        }
        const personalLogs = {
            userId: id,
            OR: [
                { entityName: { in: ['LOGIN_ATTEMPT', 'PUSH_SUBSCRIPTION'] } },
                { entityName: 'User', entityId: id, action: { in: ['CREDENTIAL_RESET_REQUEST', 'SELF_CHANGE_CREDENTIALS'] } },
            ],
        };
        const sharedLogs = ['SYSTEM_CONFIG', 'BusinessSettings', 'STOCK_CATEGORY', 'INGREDIENT_META', 'APP_NOTIFICATION'];
        const [orderCount, shiftCount, txCount, transferCount, expenseCount, activityCount] = await Promise.all([
            this.prisma.order.count({ where: { OR: [{ waiterId: id }, { cashierId: id }] } }),
            this.prisma.cashierShift.count({ where: { cashierId: id } }),
            this.prisma.inventoryTransaction.count({ where: { userId: id } }),
            this.prisma.stockTransfer.count({ where: { OR: [{ requestedById: id }, { approvedById: id }] } }),
            this.prisma.expense.count({ where: { recordedById: id } }),
            this.prisma.auditLog.count({
                where: { userId: id, entityName: { notIn: sharedLogs }, NOT: personalLogs },
            }),
        ]);
        if (orderCount + shiftCount + txCount + transferCount + expenseCount + activityCount > 0) {
            return this.archiveUser(user);
        }
        try {
            await this.prisma.$transaction([
                this.prisma.auditLog.deleteMany({ where: personalLogs }),
                this.prisma.$executeRaw `
          UPDATE "AuditLog"
          SET "userId" = ${requesterId}, "reason" = CONCAT_WS(' ', "reason", ${`(by ${user.name})`}::text)
          WHERE "userId" = ${id} AND "entityName" IN (${client_1.Prisma.join(sharedLogs)})`,
                this.prisma.user.delete({ where: { id } }),
            ]);
        }
        catch (err) {
            if (err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === 'P2003') {
                return this.archiveUser(user);
            }
            throw err;
        }
        return { message: `Staff member ${user.name} was permanently removed.` };
    }
    async archiveUser(user) {
        await this.prisma.user.update({
            where: { id: user.id },
            data: {
                isActive: false,
                pinCode: `ARC-${Date.now().toString().slice(-4)}`,
            },
        });
        return { message: `Staff member ${user.name} has existing transaction history and was archived safely.` };
    }
    async createResetRequest(dto) {
        let user = null;
        if (dto.userId) {
            user = await this.prisma.user.findUnique({ where: { id: dto.userId } });
        }
        else if (dto.identifier) {
            const trimmed = dto.identifier.trim();
            user = await this.prisma.user.findFirst({
                where: {
                    OR: [
                        { employeeCode: trimmed.toUpperCase() },
                        { name: { equals: trimmed, mode: 'insensitive' } },
                        { email: trimmed.toLowerCase() },
                    ],
                },
            });
        }
        if (!user || !user.isActive) {
            throw new common_1.NotFoundException('Active employee profile not found. Please verify your name or employee code.');
        }
        const existing = await this.prisma.auditLog.findFirst({
            where: {
                entityName: 'User',
                entityId: user.id,
                action: 'CREDENTIAL_RESET_REQUEST',
                newValue: { equals: client_1.Prisma.AnyNull },
            },
            orderBy: { createdAt: 'desc' },
        });
        if (existing) {
            return {
                success: true,
                alreadyPending: true,
                message: `A reset request for ${user.name} is already logged and pending. Please inform your Shift Manager or Owner.`,
            };
        }
        await this.prisma.auditLog.create({
            data: {
                userId: user.id,
                action: 'CREDENTIAL_RESET_REQUEST',
                entityName: 'User',
                entityId: user.id,
                oldValue: {
                    status: 'PENDING',
                    requestedAt: new Date().toISOString(),
                    employeeName: user.name,
                    employeeCode: user.employeeCode,
                    role: user.role,
                    note: dto.note?.trim() || 'Forgot credentials / PIN',
                },
                newValue: client_1.Prisma.DbNull,
                reason: `Credential reset requested for ${user.name} (${user.role})`,
            },
        });
        return {
            success: true,
            message: `Reset request logged for ${user.name}. Your Shift Manager or Owner can generate your new credentials in Staff Management.`,
        };
    }
    async getResetRequests(requesterRole) {
        const where = {
            action: 'CREDENTIAL_RESET_REQUEST',
        };
        if (requesterRole === 'MANAGER') {
            where.user = { role: { not: client_1.UserRole.OWNER } };
        }
        const logs = await this.prisma.auditLog.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 40,
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        employeeCode: true,
                        role: true,
                        avatarUrl: true,
                        isActive: true,
                        pinCode: true,
                    },
                },
            },
        });
        return logs.map((log) => {
            const oldVal = log.oldValue || {};
            const newVal = log.newValue || null;
            return {
                id: log.id,
                userId: log.entityId,
                user: log.user,
                status: newVal ? newVal.status || 'RESOLVED' : 'PENDING',
                requestedAt: oldVal.requestedAt || log.createdAt,
                note: oldVal.note || log.reason,
                role: log.user?.role || oldVal.role,
                employeeCode: log.user?.employeeCode || oldVal.employeeCode,
                employeeName: log.user?.name || oldVal.employeeName,
                resolvedAt: newVal?.resolvedAt || null,
                resolvedBy: newVal?.resolvedBy || null,
                generatedCredential: newVal?.generatedCredential || null,
                credentialType: newVal?.credentialType || null,
            };
        });
    }
    async resolveResetRequest(requestId, action, resolver) {
        const log = await this.prisma.auditLog.findUnique({
            where: { id: requestId },
            include: { user: true },
        });
        if (!log || log.action !== 'CREDENTIAL_RESET_REQUEST') {
            throw new common_1.NotFoundException('Reset request not found');
        }
        if (action === 'DISMISS') {
            await this.prisma.auditLog.update({
                where: { id: requestId },
                data: {
                    newValue: {
                        status: 'DISMISSED',
                        resolvedAt: new Date().toISOString(),
                        resolvedBy: resolver.name,
                    },
                },
            });
            return { success: true, message: 'Request dismissed' };
        }
        const targetUser = log.user;
        if (!targetUser) {
            throw new common_1.NotFoundException('Associated staff member not found');
        }
        if (resolver.role === 'MANAGER' && targetUser.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot resolve Owner credentials');
        }
        if (action === 'GENERATE_PIN') {
            let genPin = '';
            let isUnique = false;
            let attempts = 0;
            while (!isUnique && attempts < 30) {
                genPin = Math.floor(1000 + Math.random() * 9000).toString();
                const conflict = await this.prisma.user.findFirst({
                    where: { pinCode: genPin, isActive: true, NOT: { id: targetUser.id } },
                });
                if (!conflict)
                    isUnique = true;
                attempts++;
            }
            await this.prisma.user.update({
                where: { id: targetUser.id },
                data: { pinCode: genPin },
            });
            await (0, login_attempts_1.clearLoginAttempts)(this.prisma, targetUser.id);
            await this.prisma.auditLog.update({
                where: { id: requestId },
                data: {
                    newValue: {
                        status: 'RESOLVED',
                        resolvedAt: new Date().toISOString(),
                        resolvedBy: resolver.name,
                        generatedCredential: genPin,
                        credentialType: 'PIN',
                    },
                },
            });
            return {
                success: true,
                type: 'PIN',
                credential: genPin,
                message: `New PIN for ${targetUser.name} generated: ${genPin}`,
            };
        }
        else {
            const randomDigits = Math.floor(1000 + Math.random() * 9000);
            const generatedPass = `Nitsuh#${randomDigits}`;
            const passwordHash = await bcrypt.hash(generatedPass, 10);
            await this.prisma.user.update({
                where: { id: targetUser.id },
                data: { passwordHash },
            });
            await (0, login_attempts_1.clearLoginAttempts)(this.prisma, targetUser.id);
            await this.prisma.auditLog.update({
                where: { id: requestId },
                data: {
                    newValue: {
                        status: 'RESOLVED',
                        resolvedAt: new Date().toISOString(),
                        resolvedBy: resolver.name,
                        generatedCredential: generatedPass,
                        credentialType: 'PASSWORD',
                    },
                },
            });
            return {
                success: true,
                type: 'PASSWORD',
                credential: generatedPass,
                message: `New temporary password for ${targetUser.name} generated: ${generatedPass}`,
            };
        }
    }
    async generateRandomPinForUser(userId, resolver) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new common_1.NotFoundException('Staff member not found');
        if (resolver.role === 'MANAGER' && user.role === client_1.UserRole.OWNER) {
            throw new common_1.ForbiddenException('Managers cannot generate PINs for Owner accounts');
        }
        let genPin = '';
        let isUnique = false;
        let attempts = 0;
        while (!isUnique && attempts < 30) {
            genPin = Math.floor(1000 + Math.random() * 9000).toString();
            const conflict = await this.prisma.user.findFirst({
                where: { pinCode: genPin, isActive: true, NOT: { id: userId } },
            });
            if (!conflict)
                isUnique = true;
            attempts++;
        }
        await this.prisma.user.update({
            where: { id: userId },
            data: { pinCode: genPin },
        });
        await (0, login_attempts_1.clearLoginAttempts)(this.prisma, userId);
        await this.prisma.auditLog.create({
            data: {
                userId: resolver.id,
                action: 'GENERATE_USER_PIN',
                entityName: 'User',
                entityId: userId,
                reason: `${resolver.name} generated new PIN for ${user.name}`,
            },
        }).catch(() => { });
        return {
            success: true,
            pinCode: genPin,
            message: `Generated PIN ${genPin} for ${user.name}`,
        };
    }
    async selfChangeCredentials(userId, dto) {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });
        if (!user)
            throw new common_1.NotFoundException('User profile not found');
        const updateData = {};
        const updatedItems = [];
        if (dto.newPin) {
            const trimmedPin = dto.newPin.trim();
            if (!/^\d{4,6}$/.test(trimmedPin)) {
                throw new common_1.BadRequestException('New PIN must be 4 to 6 numeric digits');
            }
            if (user.role !== client_1.UserRole.OWNER) {
                if (!dto.currentPin || dto.currentPin.trim() !== user.pinCode) {
                    throw new common_1.UnauthorizedException('Current PIN is incorrect');
                }
            }
            const conflict = await this.prisma.user.findFirst({
                where: { pinCode: trimmedPin, isActive: true, NOT: { id: userId } },
            });
            if (conflict) {
                throw new common_1.BadRequestException('This PIN is already in use by another staff member.');
            }
            updateData.pinCode = trimmedPin;
            updatedItems.push('PIN');
        }
        if (dto.newPassword) {
            const trimmedPass = dto.newPassword.trim();
            if (trimmedPass.length < 6) {
                throw new common_1.BadRequestException('New password must be at least 6 characters');
            }
            if (auth_service_1.DEFAULT_PASSWORDS.includes(trimmedPass)) {
                throw new common_1.BadRequestException('This password is too well known. Please choose a different one.');
            }
            if (!dto.currentPassword) {
                throw new common_1.UnauthorizedException('Current password is required');
            }
            const match = await bcrypt.compare(dto.currentPassword, user.passwordHash);
            if (!match) {
                throw new common_1.UnauthorizedException('Current password is incorrect');
            }
            updateData.passwordHash = await bcrypt.hash(trimmedPass, 10);
            updatedItems.push('Password');
        }
        if (updatedItems.length === 0) {
            throw new common_1.BadRequestException('No new PIN or password provided');
        }
        const updatedUser = await this.prisma.user.update({
            where: { id: userId },
            data: updateData,
            select: {
                id: true,
                name: true,
                employeeCode: true,
                email: true,
                role: true,
                avatarUrl: true,
            },
        });
        await this.prisma.auditLog.create({
            data: {
                userId,
                action: 'SELF_CHANGE_CREDENTIALS',
                entityName: 'User',
                entityId: userId,
                reason: `Employee changed their own ${updatedItems.join(' & ')}`,
            },
        }).catch(() => { });
        return {
            success: true,
            message: `${updatedItems.join(' & ')} changed successfully!`,
            user: updatedUser,
        };
    }
    async getRolePermissions() {
        try {
            const settings = (await this.prisma.businessSettings.findUnique({ where: { id: 'default' } })) ||
                (await this.prisma.businessSettings.findFirst());
            return settings?.rolePermissions || null;
        }
        catch (e) {
            this.logger.warn?.('Failed to get role permissions from businessSettings:', e?.message);
            return null;
        }
    }
    async updateRolePermissions(permissions, actorUserId) {
        try {
            const existing = await this.prisma.businessSettings.findUnique({ where: { id: 'default' } });
            if (existing) {
                await this.prisma.businessSettings.update({
                    where: { id: 'default' },
                    data: { rolePermissions: permissions },
                });
            }
            else {
                await this.prisma.businessSettings.create({
                    data: { id: 'default', rolePermissions: permissions },
                });
            }
        }
        catch (e) {
            try {
                await this.prisma.$executeRawUnsafe(`INSERT INTO "BusinessSettings" ("id", "rolePermissions", "updatedAt") VALUES ('default', $1::jsonb, NOW()) ON CONFLICT ("id") DO UPDATE SET "rolePermissions" = $1::jsonb, "updatedAt" = NOW()`, JSON.stringify(permissions));
            }
            catch (err) {
                this.logger.warn?.('Unable to persist rolePermissions to DB:', err?.message);
            }
        }
        (0, access_guard_1.clearAccessCache)();
        this.eventsGateway.broadcastPermissionsUpdated(permissions);
        await this.prisma.auditLog.create({
            data: {
                userId: actorUserId,
                action: 'UPDATE_ROLE_PERMISSIONS',
                entityName: 'BusinessSettings',
                entityId: 'default',
                newValue: permissions,
                reason: 'Owner updated role permissions and page access matrix',
            },
        }).catch(() => { });
        return {
            success: true,
            message: 'Role permissions updated successfully across all stations',
            permissions,
        };
    }
    async generateNextEmployeeCode() {
        const users = await this.prisma.user.findMany({
            where: { employeeCode: { startsWith: 'EMP-' } },
            select: { employeeCode: true },
        });
        let maxNum = 0;
        for (const u of users) {
            if (u.employeeCode) {
                const match = u.employeeCode.match(/EMP-(\d+)/);
                if (match) {
                    const num = parseInt(match[1], 10);
                    if (!isNaN(num) && num > maxNum) {
                        maxNum = num;
                    }
                }
            }
        }
        const nextNum = maxNum + 1;
        return `EMP-${String(nextNum).padStart(3, '0')}`;
    }
};
exports.UsersService = UsersService;
exports.UsersService = UsersService = UsersService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        events_gateway_1.EventsGateway])
], UsersService);
//# sourceMappingURL=users.service.js.map