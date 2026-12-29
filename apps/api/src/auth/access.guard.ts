import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../prisma.service';

export type AppPage =
  | 'profit'
  | 'staff'
  | 'products'
  | 'inventory'
  | 'tables'
  | 'pos'
  | 'kds'
  | 'barista'
  | 'waiter';

export type AppCapability = 'cancel_orders' | 'apply_discounts' | 'adjust_stock' | 'reset_pins';

type RoleAccess = { pages: AppPage[]; capabilities: AppCapability[] };

const PAGES_KEY = 'access:pages';
const CAPABILITY_KEY = 'access:capability';

/** The signed-in role needs at least one of these pages. */
export const RequirePage = (...pages: AppPage[]) => SetMetadata(PAGES_KEY, pages);
/** The signed-in role also needs this capability. */
export const RequireCapability = (capability: AppCapability) => SetMetadata(CAPABILITY_KEY, capability);

// Same defaults as apps/web/lib/permissions.ts; the Owner's saved matrix overrides them per role.
const DEFAULT_ACCESS: Record<string, RoleAccess> = {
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
let cachedMatrix: { at: number; value: Record<string, RoleAccess> } | null = null;

export function clearAccessCache() {
  cachedMatrix = null;
}

/** What the signed-in user may do, resolved once per request. */
export class UserAccess {
  constructor(
    readonly userId: string,
    readonly role: string,
    private readonly granted: RoleAccess | undefined,
  ) {}

  hasPage(...pages: AppPage[]) {
    return this.role === 'OWNER' || pages.some((p) => !!this.granted?.pages?.includes(p));
  }

  can(capability: AppCapability) {
    return this.role === 'OWNER' || !!this.granted?.capabilities?.includes(capability);
  }
}

@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;
    if (!user) return false;

    const role = String(user.role || '').toUpperCase();
    const matrix = role === 'OWNER' ? {} : await this.loadMatrix();
    const access = new UserAccess(user.id, role, matrix[role]);
    request.access = access;

    const targets = [context.getHandler(), context.getClass()];
    const pages = this.reflector.getAllAndOverride<AppPage[]>(PAGES_KEY, targets);
    const capability = this.reflector.getAllAndOverride<AppCapability>(CAPABILITY_KEY, targets);
    if ((pages?.length && !access.hasPage(...pages)) || (capability && !access.can(capability))) {
      throw new ForbiddenException('Your role does not have permission for this action. Please ask the Owner or Manager.');
    }
    return true;
  }

  private async loadMatrix(): Promise<Record<string, RoleAccess>> {
    if (cachedMatrix && Date.now() - cachedMatrix.at < CACHE_MS) return cachedMatrix.value;
    const settings =
      (await this.prisma.businessSettings.findUnique({ where: { id: 'default' } })) ||
      (await this.prisma.businessSettings.findFirst());
    const saved = (settings?.rolePermissions as unknown as Record<string, RoleAccess>) || {};
    const value = { ...DEFAULT_ACCESS, ...saved };
    cachedMatrix = { at: Date.now(), value };
    return value;
  }
}
