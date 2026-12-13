import { expect, it } from 'vitest';
import { countD1 } from '../../tests/helpers/d1-count';
import { openTestD1 } from '../../tests/helpers/d1-sqlite';

it('counts first, all and run, including a call that throws', async () => {
  const opened = openTestD1();
  try {
    const counted = countD1(opened.db);
    await counted.db.prepare('SELECT 1').first();
    await counted.db.prepare('SELECT 1').all();
    await counted.db.prepare('CREATE TABLE counted(id INTEGER PRIMARY KEY)').run();
    expect(counted.queries()).toBe(3);
    await counted.db.prepare('INSERT INTO counted VALUES(?)').bind(1).run();
    expect(() => counted.db.prepare('INSERT INTO counted VALUES(?)').bind(1).run()).toThrow();
    expect(counted.queries()).toBe(5);
    expect(counted.counts.prepare).toBe(5);
  } finally {
    opened.close();
  }
});

it('counts five batch statements as one query without double counting', async () => {
  const opened = openTestD1();
  try {
    const counted = countD1(opened.db);
    counted.db.exec('CREATE TABLE counted(id INTEGER PRIMARY KEY)');
    const statements = Array.from({ length: 5 }, (_, id) => counted.db.prepare('INSERT INTO counted VALUES(?)').bind(id));
    expect(counted.queries()).toBe(0);
    expect(counted.counts.prepare).toBe(5);
    await counted.db.batch(statements);
    expect(counted.queries()).toBe(1);
    expect(counted.counts.batchStatements).toBe(5);
    expect(counted.counts.run).toBe(0);
    expect(() => counted.db.batch([counted.db.prepare('INSERT INTO counted VALUES(0)')])).toThrow();
    expect(counted.queries()).toBe(2);
    expect(counted.counts.batchStatements).toBe(6);
    counted.reset();
    expect(counted.counts).toEqual({ prepare: 0, first: 0, all: 0, run: 0, batch: 0, batchStatements: 0 });
    expect(counted.queries()).toBe(0);
  } finally {
    opened.close();
  }
});
