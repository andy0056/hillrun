import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng, hashString, rngStream } from '../src/sim/rng.ts';

test('the generator is fixed by its seed', () => {
  const a = new Rng(12345);
  const b = new Rng(12345);
  for (let i = 0; i < 1000; i++) assert.equal(a.next(), b.next());
});

test('known values never change (phones must agree on them)', () => {
  assert.equal(hashString(''), 0x811c9dc5);
  assert.equal(hashString('hillrun'), hashString('hillrun'));
  const r = new Rng(1);
  const first = [r.next(), r.next(), r.next()];
  assert.deepEqual(first, GOLDEN_RNG_1);
});

test('draws stay in range and cover it', () => {
  const r = new Rng(99);
  const ints = new Set<number>();
  for (let i = 0; i < 5000; i++) {
    const x = r.next();
    assert.ok(x >= 0 && x < 1);
    const n = r.int(3, 7);
    assert.ok(n >= 3 && n <= 7 && Number.isInteger(n));
    ints.add(n);
    const f = r.range(2, 4);
    assert.ok(f >= 2 && f < 4);
  }
  assert.deepEqual([...ints].sort(), [3, 4, 5, 6, 7]);
});

test('streams for different systems are independent', () => {
  const a = rngStream('seed', 'obstacles');
  const b = rngStream('seed', 'pickups');
  assert.notEqual(a.next(), b.next());
  // Each stream is fixed by seed and system alone
  const x = rngStream('seed', 'pickups');
  const y = rngStream('seed', 'pickups');
  for (let i = 0; i < 50; i++) rngStream('seed', 'obstacles').next();
  for (let i = 0; i < 20; i++) assert.equal(x.next(), y.next());
});

// Recorded on 15 Dec 2026; see "known values never change".
const GOLDEN_RNG_1: number[] = [0.6270739405881613, 0.002735721180215478, 0.5274470399599522];
