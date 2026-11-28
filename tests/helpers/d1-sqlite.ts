import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import type { D1Database, D1PreparedStatement, D1Result, D1Value } from '../../worker/src/db';

const migrationsDir = fileURLToPath(new URL('../../worker/migrations/', import.meta.url));

const resultValue = (value: unknown): unknown =>
  value instanceof Uint8Array ? [...value] : value;

const resultRow = <T>(row: Record<string, unknown>): T =>
  Object.fromEntries(Object.entries(row).map(([key, value]) => [key, resultValue(value)])) as T;

const bindValue = (value: D1Value): string | number | null | Uint8Array => {
  if (
    value === null ||
    typeof value === 'string' ||
    (typeof value === 'number' && Number.isFinite(value)) ||
    value instanceof Uint8Array
  ) {
    return value;
  }
  throw new TypeError('Unsupported D1 bind value');
};

class SqliteStatement implements D1PreparedStatement {
  constructor(
    private readonly statement: StatementSync,
    private readonly values: D1Value[] = [],
  ) {}

  bind(...values: D1Value[]): D1PreparedStatement {
    return new SqliteStatement(this.statement, values.map(bindValue));
  }

  first<T>(): T | null {
    const row = this.statement.get(...this.values) as Record<string, unknown> | undefined;
    return row === undefined ? null : resultRow<T>(row);
  }

  all<T>(): D1Result<T> {
    const results = this.statement.all(...this.values).map((row) => resultRow<T>(row));
    return { success: true, results, meta: { changes: 0, last_row_id: 0 } };
  }

  run(): D1Result<never> {
    const result = this.statement.run(...this.values);
    return {
      success: true,
      results: [],
      meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) },
    };
  }
}

class SqliteD1 implements D1Database {
  constructor(readonly sqlite: DatabaseSync) {}

  prepare(sql: string): D1PreparedStatement {
    return new SqliteStatement(this.sqlite.prepare(sql));
  }

  batch<T>(statements: D1PreparedStatement[]): D1Result<T>[] {
    this.sqlite.exec('BEGIN');
    try {
      const results = statements.map((statement) => statement.run() as D1Result<T>);
      this.sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      this.sqlite.exec('ROLLBACK');
      throw error;
    }
  }

  exec(sql: string): void {
    this.sqlite.exec(sql);
  }
}

export function openTestD1(): { db: D1Database; close(): void } {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  const db = new SqliteD1(sqlite);
  return { db, close: () => sqlite.close() };
}

export function applyMigrations(db: D1Database): void {
  const files = readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort();
  for (const file of files) {
    if (!/^\d{4}_[a-z0-9_-]+\.sql$/.test(file)) throw new Error('Bad migration file name');
    const sql = readFileSync(fileURLToPath(new URL(file, new URL('../../worker/migrations/', import.meta.url))), 'utf8');
    if (sql.includes('\r')) throw new Error('Migration must be LF-only');
    db.exec(sql);
  }
}
