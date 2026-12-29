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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsersController = void 0;
const common_1 = require("@nestjs/common");
const passport_1 = require("@nestjs/passport");
const users_service_1 = require("./users.service");
let UsersController = class UsersController {
    constructor(usersService) {
        this.usersService = usersService;
    }
    async getStaffDirectory() {
        return this.usersService.getStaffDirectory();
    }
    async getAllUsers(req) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can access User Management');
        }
        return this.usersService.getAllUsers(req.user.role);
    }
    async createUser(req, dto) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can register staff');
        }
        return this.usersService.createUser(dto, req.user.id);
    }
    async getRolePermissions() {
        return this.usersService.getRolePermissions();
    }
    async updateRolePermissions(req, body) {
        if (req.user.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can customize role permissions and station access');
        }
        return this.usersService.updateRolePermissions(body.permissions, req.user.id);
    }
    async getResetRequests(req) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can view reset requests');
        }
        return this.usersService.getResetRequests(req.user.role);
    }
    async createResetRequest(body) {
        return this.usersService.createResetRequest(body);
    }
    async resolveResetRequest(req, id, body) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can resolve reset requests');
        }
        return this.usersService.resolveResetRequest(id, body.action, {
            id: req.user.id,
            name: req.user.name,
            role: req.user.role,
        });
    }
    async selfChangeCredentials(req, body) {
        return this.usersService.selfChangeCredentials(req.user.id, body);
    }
    async getUserById(req, id) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER' && req.user.id !== id) {
            throw new common_1.ForbiddenException('Unauthorized to view this user');
        }
        return this.usersService.getUserById(id, req.user.role);
    }
    async updateUser(req, id, dto) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can modify staff profiles');
        }
        return this.usersService.updateUser(id, dto, req.user.id, req.user.role);
    }
    async resetPin(req, id, body) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can reset staff PIN codes');
        }
        return this.usersService.resetPin(id, body.pinCode, req.user.id, req.user.role);
    }
    async resetPassword(req, id, body) {
        if (req.user.role !== 'OWNER') {
            throw new common_1.ForbiddenException('Only the Owner can reset management passwords');
        }
        return this.usersService.resetPassword(id, body.password, req.user.id);
    }
    async toggleStatus(req, id) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can toggle staff status');
        }
        return this.usersService.toggleStatus(id, req.user.id, req.user.role);
    }
    async deleteUser(req, id) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can delete or archive staff');
        }
        return this.usersService.deleteUser(id, req.user.id, req.user.role);
    }
    async generatePinForUser(req, id) {
        if (req.user.role !== 'OWNER' && req.user.role !== 'MANAGER') {
            throw new common_1.ForbiddenException('Only Owner and General Manager can generate staff PINs');
        }
        return this.usersService.generateRandomPinForUser(id, {
            id: req.user.id,
            name: req.user.name,
            role: req.user.role,
        });
    }
};
exports.UsersController = UsersController;
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Get)('staff-directory'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getStaffDirectory", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getAllUsers", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Post)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "createUser", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Get)('permissions'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getRolePermissions", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)('permissions'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "updateRolePermissions", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Get)('reset-requests'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getResetRequests", null);
__decorate([
    (0, common_1.Post)('reset-request'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "createResetRequest", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Post)('resolve-reset-request/:id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "resolveResetRequest", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)('profile/change-credentials'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "selfChangeCredentials", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "getUserById", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "updateUser", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)(':id/pin'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "resetPin", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)(':id/password'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "resetPassword", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Patch)(':id/toggle-status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "toggleStatus", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "deleteUser", null);
__decorate([
    (0, common_1.UseGuards)((0, passport_1.AuthGuard)('jwt')),
    (0, common_1.Post)(':id/generate-pin'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], UsersController.prototype, "generatePinForUser", null);
exports.UsersController = UsersController = __decorate([
    (0, common_1.Controller)('users'),
    __metadata("design:paramtypes", [users_service_1.UsersService])
], UsersController);
//# sourceMappingURL=users.controller.js.map