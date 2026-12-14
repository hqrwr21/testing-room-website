import postgres from 'postgres';
import { requiredEnv } from './env';

const globalForDb = globalThis as unknown as { sql?: postgres.Sql };

export function getSql(): postgres.Sql {
  if (!globalForDb.sql) {
    const url = requiredEnv('DATABASE_URL');
    const disableSsl = /sslmode=disable/i.test(url);
    globalForDb.sql = postgres(url, {
      max: 3,
      idle_timeout: 20,
      connect_timeout: 15,
      prepare: false,
      ssl: disableSsl ? false : { rejectUnauthorized: false },
      connection: { application_name: 'testing-room' },
    });
  }
  return globalForDb.sql;
}

export type Tx = postgres.TransactionSql<Record<string, never>>;
