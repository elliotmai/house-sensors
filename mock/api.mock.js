/*
 * Mock stand-in for src/services/api.js, used ONLY by the mock harness
 * (mock/vite.mock.config.js). It generates synthetic, seeded data so the real
 * components can be screenshot and tested with no network and no real house
 * readings. Nothing here reads or writes Supabase.
 */

const HOUR = 3600;
const DAY = 86400;
const NOW = Math.floor(Date.now() / 1000);

// Deterministic pseudo-random so every run draws the same picture.
let seed = 20261222;
const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const noise = (a) => (rand() - 0.5) * a;

const CONFIG = {
  OriaID4410: { displayName: 'Living room', color: '#F0703F', enabled: true, location: 'Living room', status: 'online', lastSeen: NOW - 120, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4411: { displayName: 'Kitchen', color: '#C2572E', enabled: true, location: 'Kitchen', status: 'online', lastSeen: NOW - 200, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4412: { displayName: 'Bedroom', color: '#8FD9C4', enabled: true, location: 'Bedroom', status: 'online', lastSeen: NOW - 90, comfortMin: 64, comfortMax: 70, comfortGroup: 'house' },
  OriaID4413: { displayName: 'Office', color: '#A7C7B4', enabled: true, location: 'Office', status: 'online', lastSeen: NOW - 300, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4414: { displayName: 'Bath', color: '#D9A08A', enabled: true, location: 'Bath', status: 'online', lastSeen: NOW - 150, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4415: { displayName: 'Nursery', color: '#7FA88B', enabled: true, location: 'Nursery', status: 'online', lastSeen: NOW - 60, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4416: { displayName: 'Garage', color: '#8E8E93', enabled: true, location: 'Garage', status: 'offline', lastSeen: NOW - 4 * HOUR, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  OriaID4417: { displayName: 'Shed', color: '#8E8E93', enabled: false, location: 'Shed', status: 'online', lastSeen: NOW - 500, comfortMin: null, comfortMax: null, comfortGroup: 'house' },
  WaterProbe1: { displayName: 'Pool', color: '#5BB8A6', enabled: true, location: 'Pool', status: 'online', lastSeen: NOW - 100, comfortMin: null, comfortMax: null, comfortGroup: 'pool' },
};

const ROOM_BASE = {
  OriaID4410: [71, 1.6], OriaID4411: [75, 1.8], OriaID4412: [69, 1.4], OriaID4413: [70, 1.2],
  OriaID4414: [73, 1.0], OriaID4415: [66, 1.6], OriaID4416: [58, 2.4], OriaID4417: [62, 2],
  WaterProbe1: [84, 1.0],
};

// Keep the garage and shed quiet for the last hours, so "No signal" shows.
const silentAfter = { OriaID4416: NOW - 4 * HOUR, OriaID4417: NOW - 2 * DAY };

const outsideAt = (t) => 55 + 12 * Math.sin(((t % DAY) / DAY) * 2 * Math.PI - 2) + noise(1);

const rowAt = (t) => {
  const label = new Date(t * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const row = { unix_timestamp: t, timestamp: new Date(t * 1000).toISOString(), time: label, outdoor_temp: outsideAt(t), outdoor_humidity: 45 + noise(6) };
  Object.entries(ROOM_BASE).forEach(([key, [base, amp]]) => {
    if (silentAfter[key] && t > silentAfter[key]) return;
    const diurnal = Math.sin(((t % DAY) / DAY) * 2 * Math.PI - 1.2) * amp;
    row[key] = base + diurnal + noise(0.6);
  });
  return row;
};

const series = (from, to, step) => {
  const out = [];
  for (let t = from; t <= to; t += step) out.push(rowAt(t));
  return out;
};

const RAW_7D = series(NOW - 7 * DAY, NOW, 300);
const HOURLY_30D = series(NOW - 30 * DAY, NOW, HOUR).map((r) => ({ ...r }));
const DAILY_YEAR = [];
for (let d = 0; d < 365; d += 1) {
  const day = NOW - (364 - d) * DAY;
  const row = { unix_timestamp: day };
  Object.keys(ROOM_BASE).forEach((k) => {
    row[k] = ROOM_BASE[k][0];
    row[`${k}_min`] = ROOM_BASE[k][0] - 4 - rand() * 2;
    row[`${k}_max`] = ROOM_BASE[k][0] + 4 + rand() * 2;
  });
  DAILY_YEAR.push(row);
}

const lastRow = (rows) => {
  for (let i = rows.length - 1; i >= 0; i -= 1) if (rows[i].OriaID4410 != null) return rows[i];
  return null;
};

const latestRow = () => {
  const r = lastRow(RAW_7D);
  const out = { unix_timestamp: r.unix_timestamp, timestamp: r.timestamp };
  Object.keys(ROOM_BASE).forEach((k) => { if (typeof r[k] === 'number' && !(silentAfter[k] && r.unix_timestamp > silentAfter[k])) out[k] = r[k]; });
  out.weather = {
    temp_f: Math.round(r.outdoor_temp * 10) / 10,
    humidity: 46,
    description: 'Partly cloudy',
    location: { name: 'Home', region: 'Mock' },
  };
  return out;
};

const comfortStore = { house: { min: 68, max: 74 }, pool: { min: 78, max: 88 } };
const calls = [];
const log = (name, args) => { calls.push({ name, args }); if (typeof window !== 'undefined') window.__mockCalls = calls; };

const CONFIG_COPY = () => JSON.parse(JSON.stringify(CONFIG));

export const SPIKE_F = 18;
export const plausibleF = (f) => f;
export const dropSpikes = (rows) => rows;
export const RANGES = {};
export const fetchSensorConfig = async () => CONFIG_COPY();
export const updateSensorConfig = async (sensorId, config) => {
  log('updateSensorConfig', [sensorId, config]);
  if (!CONFIG[sensorId]) return false;
  const next = { ...config };
  if ('enabled' in next) { CONFIG[sensorId].enabled = next.enabled !== false; delete next.enabled; }
  Object.assign(CONFIG[sensorId], next);
  return true;
};
export const createSensorConfig = async () => true;
export const fetchComfortDefaults = async () => JSON.parse(JSON.stringify(comfortStore));
export const saveComfortDefaults = async (defaults) => {
  log('saveComfortDefaults', [defaults]);
  ['house', 'pool'].forEach((g) => { if (defaults[g]) comfortStore[g] = { ...defaults[g] }; });
  return true;
};
export const fetchLatestData = async () => latestRow();
export const fetchHistoricalData = async (range = '24h') => {
  if (range === '30d') return HOURLY_30D;
  if (range === '6mo' || range === '1y') return DAILY_YEAR;
  return RAW_7D;
};
export const fetchLogs = async () => [
  { timestamp: new Date((NOW - 600) * 1000).toISOString(), unix_timestamp: NOW - 600, level: 'INFO', message: 'Cycle 412 finished. 7 sensors heard.' },
  { timestamp: new Date((NOW - 3700) * 1000).toISOString(), unix_timestamp: NOW - 3700, level: 'WARNING', message: 'Garage sensor (OriaID4416) has not reported for 45 minutes.' },
  { timestamp: new Date((NOW - 9000) * 1000).toISOString(), unix_timestamp: NOW - 9000, level: 'ERROR', message: 'SDR read timed out; reset the receiver to recover.' },
  { timestamp: new Date((NOW - 20000) * 1000).toISOString(), unix_timestamp: NOW - 20000, level: 'INFO', message: 'Sent a 5-minute heartbeat to Home Assistant.' },
  { timestamp: new Date((NOW - 90000) * 1000).toISOString(), unix_timestamp: NOW - 90000, level: 'INFO', message: 'Weather updated: partly cloudy, 55 °F.' },
];
export const fetchSensorEvents = async () => [
  { sensorId: 'OriaID4416', event: 'offline', unix_timestamp: NOW - 4 * HOUR, note: 'No reading for 20 minutes' },
  { sensorId: 'OriaID4411', event: 'renamed', unix_timestamp: NOW - 3 * DAY, from: 'OriaID4411', to: 'Kitchen' },
];
export const fetchRecords = async () => ({
  sensors: {
    OriaID4411: { max: { value: 24.6, unix_timestamp: NOW - 5 * DAY }, min: { value: 19.1, unix_timestamp: NOW - 9 * DAY } },
    WaterProbe1: { max: { value: 30.2, unix_timestamp: NOW - 40 * DAY }, min: { value: 25.0, unix_timestamp: NOW - 100 * DAY } },
  },
  outside: { temp_f: { max: { value: 92, unix_timestamp: NOW - 60 * DAY }, min: { value: 14, unix_timestamp: NOW - 200 * DAY } } },
});
export const cleanRecords = (r) => r;
export const fetchStatsBundle = async () => ({
  raw7d: RAW_7D,
  hourly30d: HOURLY_30D,
  dailyYear: DAILY_YEAR,
  records: await fetchRecords(),
  events: await fetchSensorEvents(),
});
export const fetchDiagnostics = async () => ({ diagnosis: 'ok' });
export const countReportingSensors = (latest, sensorConfig) => Object.keys(latest || {})
  .filter((k) => typeof latest[k] === 'number' && k !== 'unix_timestamp' && sensorConfig?.[k]?.enabled !== false).length;
export const fetchInitialData = async () => ({
  latest: latestRow(),
  sensorConfig: CONFIG_COPY(),
  diagnostics: { diagnosis: 'ok' },
});
export const fetchBackgroundData = async (range = '24h') => ({
  historical: await fetchHistoricalData(range),
  logs: await fetchLogs(),
});
export const logSensorEvent = async () => true;
export const requestPiRestart = async () => { log('requestPiRestart', []); return true; };
export const fetchRestartStatus = async () => null;
export const requestSdrReset = async () => { log('requestSdrReset', []); return true; };
export const fetchSdrResetStatus = async () => null;
