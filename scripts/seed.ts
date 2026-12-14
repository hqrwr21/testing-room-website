import { existsSync, readFileSync } from 'node:fs';
import postgres from 'postgres';

function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator === -1) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set. Copy .env.example to .env.local and fill it in.');
  process.exit(1);
}

const names = [
  'AURELIA VANCE',
  'MARCUS THORNE',
  'ELENA ROSTOVA',
  'JULIAN MERCER',
  'VICTOR KAEL',
];

const sql = postgres(databaseUrl, {
  ssl: /sslmode=disable/i.test(databaseUrl) ? false : { rejectUnauthorized: false },
  prepare: false,
  max: 1,
});

try {
  const inserted: { code: string; sponsor_name: string }[] = [];
  for (const name of names) {
    const rows = await sql<{ code: string; sponsor_name: string }[]>`
      INSERT INTO sponsor_keys (sponsor_name)
      SELECT ${name}
      WHERE NOT EXISTS (
        SELECT 1 FROM sponsor_keys s WHERE upper(s.sponsor_name) = ${name}
      )
      RETURNING code, sponsor_name
    `;
    inserted.push(...rows);
  }

  const rows = await sql<{ code: string; sponsor_name: string; access_minutes: number; status: string }[]>`
    SELECT code, sponsor_name, access_minutes, status
    FROM sponsor_keys
    WHERE upper(sponsor_name) IN ${sql(names)}
    ORDER BY sponsor_name ASC
  `;

  console.log(inserted.length ? `Inserted ${inserted.length} sponsor key(s).` : 'Sample sponsors already exist.');
  console.log('These are full-length standby keys (access_minutes defaults to 7200).');
  console.log('For a 2-minute test key, insert a row in the Table Editor with access_minutes = 2.');
  console.log('');
  for (const row of rows) {
    console.log(`${row.code}  ${row.sponsor_name}  ${row.access_minutes} min  ${row.status}`);
  }
} finally {
  await sql.end();
}
