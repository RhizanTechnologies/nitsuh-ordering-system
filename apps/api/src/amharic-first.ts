import { Logger } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';

const hasAmharic = (text: string) => /[\u1200-\u137F]/.test(text);

/** "Beef Burger / ቢፍ በርገር" becomes "ቢፍ በርገር / Beef Burger". Any other name is returned as typed. */
export function amharicFirst(name: string): string {
  const parts = name.split('/').map((p) => p.trim());
  if (parts.length === 2 && parts[0] && !hasAmharic(parts[0]) && hasAmharic(parts[1])) {
    return `${parts[1]} / ${parts[0]}`;
  }
  return name.trim();
}

const DONE_KEY = 'AMHARIC_FIRST_NAMES';
const logger = new Logger('AmharicFirst');

/** Turns the names of existing products and stock items around once. The old names are kept in the marker row. */
export async function amharicFirstNamesOnce(prisma: PrismaClient) {
  if (process.env.VERCEL_ENV !== 'production') return;
  const done = (db: Prisma.TransactionClient) =>
    db.auditLog.findFirst({ where: { entityName: 'SYSTEM_CONFIG', entityId: DONE_KEY }, select: { id: true } });
  try {
    if (await done(prisma)) return;
    await prisma.$transaction(
      async (tx) => {
        // Several copies of the API can start together; only one may do this
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${DONE_KEY}))`;
        if (await done(tx)) return;
        const owner = await tx.user.findFirstOrThrow({ where: { role: 'OWNER' }, orderBy: { createdAt: 'asc' } });
        const select = { id: true, name: true };
        const changes = (rows: { id: string; name: string }[]) =>
          rows
            .map((r) => ({ id: r.id, old: r.name, new: amharicFirst(r.name) }))
            .filter((r) => r.new !== r.old.trim());
        const products = changes(await tx.menuItem.findMany({ select }));
        const stock = changes(await tx.ingredient.findMany({ select }));
        await tx.$executeRaw`
          UPDATE "MenuItem" m SET "name" = c.new
          FROM jsonb_to_recordset(${JSON.stringify(products)}::jsonb) AS c(id text, old text, new text)
          WHERE m.id = c.id AND m."name" = c.old`;
        await tx.$executeRaw`
          UPDATE "Ingredient" i SET "name" = c.new
          FROM jsonb_to_recordset(${JSON.stringify(stock)}::jsonb) AS c(id text, old text, new text)
          WHERE i.id = c.id AND i."name" = c.old`;
        await tx.auditLog.create({
          data: {
            userId: owner.id,
            action: 'NAMES_AMHARIC_FIRST',
            entityName: 'SYSTEM_CONFIG',
            entityId: DONE_KEY,
            reason: 'Amharic name put first for products and stock items',
            oldValue: { products, stock },
          },
        });
        logger.log(`Amharic first: ${products.length} products, ${stock.length} stock items.`);
      },
      { maxWait: 10_000, timeout: 50_000 },
    );
  } catch (err: any) {
    // The API must start even if this fails; it is tried again on the next start
    logger.error(`Names were not changed: ${err?.message}`);
  }
}
