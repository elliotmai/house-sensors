// Run with: node --test src/config/house.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  roomsFromSensors, layoutRooms, averageOf, roomState, snapshotAt, roomSeries,
  timeInComfortByRoom, hourOfDayAverages, bestAndWorstDay, trendOf, comfortBands,
  poolSensorsOf, houseSummary, shortNames,
} from './house.js';
import { DEFAULT_COMFORT } from './comfort.js';

const sensors = [
  { key: 'a', cfg: { location: 'Kitchen', color: '#f00' } },
  { key: 'b', cfg: { location: 'Living room', comfortMin: 64, comfortMax: 70, color: '#0f0' } },
  { key: 'c', cfg: { location: 'Kitchen', color: '#00f' } },
  { key: 'p', cfg: { displayName: 'Pool probe', comfortGroup: 'pool' } },
  { key: 'g', cfg: { location: 'Garage' } },
];

test('rooms come from location text, pool probes are left out, known rooms come first', () => {
  const rooms = roomsFromSensors(sensors);
  assert.deepEqual(rooms.map((r) => r.name), ['Living room', 'Kitchen', 'Garage']);
  assert.equal(rooms[1].members.length, 2);
  assert.equal(poolSensorsOf(sensors).length, 1);
});

test('a sensor with no location becomes its own room named by the sensor', () => {
  const rooms = roomsFromSensors([{ key: 'OriaID9', cfg: {} }]);
  assert.deepEqual(rooms.map((r) => r.name), ['OriaID9']);
});

test('layout fills rows of three; a short last row stretches to full width', () => {
  const four = layoutRooms(['A', 'B', 'C', 'D']);
  assert.equal(four.rows, 2);
  assert.deepEqual(four.rects.map((r) => [r.name, r.x, r.y, r.w]), [
    ['A', 0, 0, 1], ['B', 1, 0, 1], ['C', 2, 0, 1], ['D', 0, 1, 3],
  ]);
  assert.deepEqual(layoutRooms([]).rects, []);
});

test('averageOf skips missing readings and returns null when none report', () => {
  const members = [{ key: 'a' }, { key: 'c' }];
  assert.equal(averageOf(members, { a: 70, c: 72 }), 71);
  assert.equal(averageOf(members, { a: 70 }), 70);
  assert.equal(averageOf(members, {}), null);
});

test('roomState uses the room range, custom overrides included', () => {
  const rooms = roomsFromSensors(sensors);
  const living = rooms[0];
  assert.equal(roomState(living.members, { b: 71 }, DEFAULT_COMFORT), 'high');
  assert.equal(roomState(living.members, { b: 66 }, DEFAULT_COMFORT), 'ok');
  assert.equal(roomState(living.members, {}, DEFAULT_COMFORT), 'unknown');
});

test('snapshotAt picks the nearest row within the gap, else nothing', () => {
  const rows = [{ unix_timestamp: 1000, a: 1 }, { unix_timestamp: 1300, a: 2 }];
  assert.equal(snapshotAt(rows, 1290).a, 2);
  assert.equal(snapshotAt(rows, 9000), null);
});

test('roomSeries keeps only rows in the window and skips gaps', () => {
  const rows = [
    { unix_timestamp: 100, a: 60 }, { unix_timestamp: 200, c: 62 },
    { unix_timestamp: 300, a: 64 }, { unix_timestamp: 400, a: 66 },
  ];
  const members = [{ key: 'a' }, { key: 'c' }];
  assert.deepEqual(roomSeries(rows, members, 150, 350), [
    { t: 200, v: 62 }, { t: 300, v: 64 },
  ]);
});

test('time in comfort is per room, counted once per averaged row', () => {
  const rows = [
    { unix_timestamp: 1, b: 66 }, // ok (64-70)
    { unix_timestamp: 2, b: 75 }, // high
    { unix_timestamp: 3 },        // no reading, not counted
    { unix_timestamp: 4, b: 70 }, // ok, edge
  ];
  const result = timeInComfortByRoom(rows, roomsFromSensors(sensors), DEFAULT_COMFORT);
  assert.equal(result[0].name, 'Living room');
  assert.equal(result[0].share, 2 / 3);
  assert.equal(result[0].samples, 3);
  assert.equal(result[2].share, null); // garage: no readings
});

test('hour-of-day averages bucket by local hour and leave empty hours null', () => {
  const at = (h) => new Date(2026, 11, 22, h, 30).getTime() / 1000;
  const rows = [{ unix_timestamp: at(7), a: 60 }, { unix_timestamp: at(7) + 600, a: 62 }, { unix_timestamp: at(15), a: 80 }];
  const hours = hourOfDayAverages(rows, 'a');
  assert.equal(hours[7].avg, 61);
  assert.equal(hours[7].n, 2);
  assert.equal(hours[15].avg, 80);
  assert.equal(hours[3].avg, null);
});

test('best and worst day use time in comfort and skip days with too few samples', () => {
  const rooms = [{ name: 'R', members: [{ key: 'a', cfg: {} }] }];
  const day = (d, temps) => temps.map((t, i) => ({
    unix_timestamp: new Date(2026, 11, d, i).getTime() / 1000, a: t,
  }));
  const good = day(1, Array(12).fill(70));                 // 100% ok
  const bad = day(2, [...Array(6).fill(60), ...Array(6).fill(70)]); // 50%
  const thin = day(3, [80, 80]);                            // too few samples, ignored
  const result = bestAndWorstDay([...good, ...bad, ...thin], rooms, DEFAULT_COMFORT);
  assert.equal(result.best.share, 1);
  assert.equal(result.worst.share, 0.5);
  assert.equal(bestAndWorstDay(good, rooms, DEFAULT_COMFORT), null);
});

test('trend compares the last hour with the hour before', () => {
  const now = 10000;
  const rows = [];
  for (let t = now - 7200; t <= now; t += 300) rows.push({ unix_timestamp: t, p: t < now - 3600 ? 80 : 82 });
  assert.equal(trendOf(rows, 'p', now), 'rising');
  assert.equal(trendOf([], 'p', now), null);
});

test('comfort bands: one per visible sensor, each with its own range and colour', () => {
  const cfg = {
    a: { color: '#f00' },
    b: { comfortMin: 64, comfortMax: 70, color: '#0f0' },
    z: { color: '#00f' },
  };
  assert.deepEqual(comfortBands(['a', 'b', 'missing'], cfg, DEFAULT_COMFORT), [
    { key: 'a', min: 68, max: 74, color: '#f00', source: 'house' },
    { key: 'b', min: 64, max: 70, color: '#0f0', source: 'custom' },
  ]);
});

import { toneOf, houseGeometry } from './house.js';

test('toneOf: outside the range is cold or warm, edges and inside are ok, no reading is none', () => {
  const range = { min: 68, max: 74 };
  assert.deepEqual(toneOf(68, range), { tone: 'ok', strength: 0 });
  assert.deepEqual(toneOf(60, range), { tone: 'cold', strength: 1 });
  assert.deepEqual(toneOf(72, range), { tone: 'ok', strength: 0 });
  assert.equal(toneOf(76, range).tone, 'warm');
  assert.equal(toneOf(76, range).strength, 0.25);
  assert.deepEqual(toneOf(null, range), { tone: 'none', strength: 0 });
});

test('houseGeometry: rooms stay inside the house box and the pool moves in only when present', () => {
  const g = houseGeometry({ names: ['Living room', 'Kitchen'], hasPool: true });
  assert.equal(g.rooms.length, 2);
  g.rooms.forEach((r) => {
    assert.ok(r.left >= g.house.left - 1e-9 && r.left + r.width <= g.house.left + g.house.width + 1e-9);
    assert.ok(r.top >= g.house.top - 1e-9 && r.top + r.height <= g.house.top + g.house.height + 1e-9);
  });
  assert.ok(g.pool && g.pool.left > g.house.left + g.house.width);
  assert.equal(houseGeometry({ names: [] }).rooms.length, 0);
  assert.equal(houseGeometry({ names: ['A'] }).pool, null);
});

test('houseSummary: counts what is wrong and never calls a quiet room comfortable', () => {
  const of = (...tones) => houseSummary(tones.map((tone) => ({ tone }))).text;
  assert.equal(of('cold', 'cold'), 'Every room is too cold');
  assert.equal(of('cold', 'ok'), '1 room is too cold');
  assert.equal(of('cold', 'warm', 'warm'), '1 room too cold, 2 too warm');
  assert.equal(of('ok', 'ok'), 'Every room is comfortable');
  assert.equal(of('ok', 'none'), '1 room comfortable, 1 quiet');
  assert.equal(of('cold', 'cold', 'none'), '2 rooms are too cold');
  assert.equal(of('none'), 'No rooms are reporting');
});

test('shortNames: drops the spot unless two rooms would read the same', () => {
  assert.deepEqual(shortNames(['Office - shelf', 'Bath - sink', 'Bath - window', 'Den']), {
    'Office - shelf': 'Office', 'Bath - sink': 'Bath - sink', 'Bath - window': 'Bath - window', Den: 'Den',
  });
});
