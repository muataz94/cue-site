import type { D1Database, D1PreparedStatement } from '../../worker/src/db';

export function countD1(inner: D1Database) {
  const counts = { prepare: 0, first: 0, all: 0, run: 0, batch: 0, batchStatements: 0 };
  const originals = new WeakMap<D1PreparedStatement, D1PreparedStatement>();
  const wrap = (statement: D1PreparedStatement): D1PreparedStatement => {
    const wrapped: D1PreparedStatement = {
      bind: (...values) => wrap(statement.bind(...values)),
      first<T>() { counts.first += 1; return statement.first<T>(); },
      all<T>() { counts.all += 1; return statement.all<T>(); },
      run() { counts.run += 1; return statement.run(); },
    };
    originals.set(wrapped, statement);
    return wrapped;
  };
  const db: D1Database = {
    prepare(sql) { counts.prepare += 1; return wrap(inner.prepare(sql)); },
    batch<T>(statements: D1PreparedStatement[]) {
      counts.batch += 1;
      counts.batchStatements += statements.length;
      return inner.batch<T>(statements.map((statement) => originals.get(statement) ?? statement));
    },
    exec: (sql) => inner.exec(sql),
  };
  return {
    db, counts,
    queries: () => counts.first + counts.all + counts.run + counts.batch,
    reset: () => { Object.assign(counts, { prepare: 0, first: 0, all: 0, run: 0, batch: 0, batchStatements: 0 }); },
  };
}
