// Run with: node --test src/config/comfort.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COMFORT, resolveComfort, comfortState, describeComfort,
  countInheriting, timeInComfort, parseComfortDefaults, isValidRange,
} from './comfort.js';

test('a sensor with no override inherits its group default', () => {
  const r = resolveComfort({}, DEFAULT_COMFORT);
  assert.deepEqual(r, { min: 68, max: 74, source: 'house' });
  assert.equal(describeComfort(r), 'Uses house range 68–74');
});

test('pool sensors inherit the pool default', () => {
  const r = resolveComfort({ comfortGroup: 'pool' }, DEFAULT_COMFORT);
  assert.equal(r.source, 'pool');
  assert.equal(describeComfort(r), 'Uses pool range 78–88');
});

test('a valid override wins over the group default', () => {
  const r = resolveComfort({ comfortMin: 64, comfortMax: 70 }, DEFAULT_COMFORT);
  assert.equal(r.source, 'custom');
  assert.equal(describeComfort(r), 'Custom 64–70');
});

test('a broken override (min not below max, or missing) is ignored', () => {
  assert.equal(resolveComfort({ comfortMin: 75, comfortMax: 70 }).source, 'house');
  assert.equal(resolveComfort({ comfortMin: 70 }).source, 'house');
  assert.equal(isValidRange(70, 70), false);
  assert.equal(isValidRange(-500, 70), false);
});

test('comfortState: edges are comfortable, outside is low or high, no reading is unknown', () => {
  const range = { min: 68, max: 74 };
  assert.equal(comfortState(68, range), 'ok');
  assert.equal(comfortState(74, range), 'ok');
  assert.equal(comfortState(67.9, range), 'low');
  assert.equal(comfortState(74.1, range), 'high');
  assert.equal(comfortState(null, range), 'unknown');
  assert.equal(comfortState(NaN, range), 'unknown');
});

test('countInheriting counts only enabled sensors on that default', () => {
  const cfg = {
    a: {},
    b: { comfortMin: 60, comfortMax: 65 },
    c: { enabled: false },
    d: { comfortGroup: 'pool' },
  };
  assert.equal(countInheriting(cfg, 'house'), 1);
  assert.equal(countInheriting(cfg, 'pool'), 1);
});

test('timeInComfort is the share of readings inside the range', () => {
  const range = { min: 68, max: 74 };
  assert.equal(timeInComfort([70, 72, 60, 80, null], range), 0.5);
  assert.equal(timeInComfort([null], range), null);
});

test('parseComfortDefaults falls back per group when stored data is bad', () => {
  assert.deepEqual(parseComfortDefaults({ house: { min: 70, max: 72 }, pool: 'x' }), {
    house: { min: 70, max: 72 },
    pool: { min: 78, max: 88 },
  });
  assert.deepEqual(parseComfortDefaults(null), DEFAULT_COMFORT);
});
