import { PrismaClient } from '@prisma/client';
export declare const LAST_TRIAL_ORDER: Date;
export declare function clearTrialOrdersOnce(prisma: PrismaClient): Promise<void>;
