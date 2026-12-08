import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../generated/prisma/client';

export type Db = PrismaClient;

/** Prisma client over node-postgres (Prisma 7 driver adapter). */
export function createDb(url = process.env['DATABASE_URL']): Db {
  if (!url) throw new Error('DATABASE_URL is not set (see .env.example)');
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}
