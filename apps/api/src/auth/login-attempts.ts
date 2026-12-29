import { HttpException, HttpStatus } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

const ENTITY = 'LOGIN_ATTEMPT';
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PER_DEVICE = 5;
const MAX_PER_ACCOUNT = 20;

export function getClientIp(req: any): string {
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || req?.ip || 'unknown';
}

/**
 * Counts this attempt before the PIN or password is checked, so parallel guesses cannot slip through.
 * Stored in the database because serverless instances do not share memory.
 */
export async function registerLoginAttempt(prisma: PrismaService, userId: string, ip: string) {
  const attempt = await prisma.auditLog.create({
    data: { userId, action: 'ATTEMPT', entityName: ENTITY, entityId: userId, newValue: { ip } },
  });
  const recent = await prisma.auditLog.findMany({
    where: { entityName: ENTITY, entityId: userId, createdAt: { gte: new Date(Date.now() - WINDOW_MS) } },
    select: { newValue: true },
  });
  const fromThisDevice = recent.filter((r) => (r.newValue as any)?.ip === ip).length;
  if (fromThisDevice > MAX_PER_DEVICE || recent.length > MAX_PER_ACCOUNT) {
    await prisma.auditLog.deleteMany({ where: { id: attempt.id } });
    throw new HttpException(
      'Too many wrong attempts. Please wait 15 minutes, or ask the Manager to reset your PIN.',
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Clears attempts after a correct login (that device only) or a credential reset (all devices). */
export async function clearLoginAttempts(prisma: PrismaService, userId: string, ip?: string) {
  await prisma.auditLog
    .deleteMany({
      where: {
        entityName: ENTITY,
        entityId: userId,
        ...(ip ? { newValue: { path: ['ip'], equals: ip } } : {}),
      },
    })
    .catch(() => {});
}
