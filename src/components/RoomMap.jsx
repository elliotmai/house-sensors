import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, ButtonBase, Button, Typography } from '@mui/material';
import MapIcon from '@mui/icons-material/Map';
import GridView from '@mui/icons-material/GridView';
import Replay from '@mui/icons-material/Replay';
import RoomSheet from './RoomSheet';
import DetailDialog from './DetailDialog';
import { Glide, LiveDot } from './motion.jsx';
import { breathe, enter, touchable } from './motion.js';
import { CONFIG } from '../config/config';
import HouseCanvas from './HouseCanvas';
import {
  roomsFromSensors, poolSensorsOf, averageOf, roomRange, toneOf, houseGeometry, snapshotAt, trendOf, houseSummary, shortNames,
} from '../config/house';
import { C, MOTION, RADIUS, SHADOW, TYPE, tileFor } from '../config/theme.js';

/**
 * Home's one overview: a heading that says how the house is doing, then either
 * the sensor cards (passed in as children) or the house map.
 *
 * The map is drawn from the real sensors: a cutaway plan with one room per
 * location text, colored like the cards, a pool to the right, the outside sky
 * above, and a scrubber to replay the last week. Tap a room to open its closer
 * view (DetailDialog), which grows out of what was tapped.
 *
 * Nothing is invented: a room exists only if a sensor reports a location for
 * it, and the pool only if a sensor is in the pool group.
 */

const TONE_WORD = { cold: 'Too cold', warm: 'Too warm', ok: 'In range', none: 'No signal' };
const TONE_STATE = { cold: 'low', warm: 'high', ok: 'ok', none: 'unknown' };
const WORDS_CLOUDY = /cloud|overcast|rain|drizzle|snow|fog|mist/i;

const fmtReplay = (unix) => new Date(unix * 1000).toLocaleString('en-US', {
  weekday: 'short', hour: 'numeric', minute: '2-digit',
});

const RoomMap = ({ sensors, latest, historical, historyReady = true, defaults, onOpenChart = () => {}, onRefresh, reporting, actions, children }) => {
  const [view, setView] = useState('cards');
  const [scrubT, setScrubT] = useState(null); // null = live
  const [selectedName, setSelectedName] = useState(null);

  const nowSec = latest?.unix_timestamp ?? Math.floor(Date.now() / 1000);
  const replaying = scrubT != null;
  const oldest = historical?.length ? historical[0].unix_timestamp : null;

  // What the map shows: the latest snapshot, or the nearest reading to the scrub point.
  const values = useMemo(() => {
    if (!replaying) return latest || {};
    return snapshotAt(historical, scrubT) || {};
  }, [replaying, scrubT, latest, historical]);

  const roomList = useMemo(() => roomsFromSensors(sensors), [sensors]);
  const poolMembers = useMemo(() => poolSensorsOf(sensors), [sensors]);

  const toItem = (name, members, isPool) => {
    const avg = averageOf(members, values);
    const range = roomRange(members, defaults);
    const { tone, strength } = toneOf(avg, range);
    return { name, members, isPool, avg, range, tone, strength };
  };
  const rooms = useMemo(
    () => roomList.map(({ name, members }) => toItem(name, members, false)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomList, values, defaults],
  );
  const pool = useMemo(() => {
    if (!poolMembers.length) return null;
    const name = (poolMembers[0].cfg.displayName || 'Pool');
    const item = toItem(name, poolMembers, true);
    return { ...item, trend: trendOf(historical || [], poolMembers[0].key, nowSec) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poolMembers, values, defaults, historical, nowSec]);

  const geometry = useMemo(
    () => houseGeometry({ names: rooms.map((r) => r.name), hasPool: !!pool }),
    [rooms, pool],
  );

  // Outside: the live weather when live, the replayed reading when scrubbing.
  const weather = latest?.weather;
  const outsideF = replaying
    ? (typeof values.outdoor_temp === 'number' ? values.outdoor_temp : null)
    : (typeof weather?.temp_f === 'number' && weather.temp_f !== -100 ? weather.temp_f : null);
  const description = !replaying && weather?.description && weather.description !== 'None' ? weather.description : null;
  const cloudy = !!description && WORDS_CLOUDY.test(description);

  const scene = useMemo(() => ({
    sky: { ...geometry.sky, cloudy },
    rooms: geometry.rooms.map((box) => {
      const r = rooms.find((x) => x.name === box.name);
      return { ...box, tone: r?.tone || 'none', strength: r?.strength || 0 };
    }),
    pool: geometry.pool && pool ? { ...geometry.pool, tone: pool.tone, strength: pool.strength } : null,
  }), [geometry, rooms, pool, cloudy]);

  // Sheet order: rooms, then the pool.
  const order = useMemo(() => (pool ? [...rooms, pool] : rooms), [rooms, pool]);
  const selectedIndex = selectedName ? order.findIndex((r) => r.name === selectedName) : -1;
  const selected = selectedIndex >= 0 ? order[selectedIndex] : null;
  const originRef = useRef(null);
  const open = (name, e) => {
    originRef.current = e.currentTarget.getBoundingClientRect();
    setSelectedName(name);
  };
  const step = (dir) => {
    if (!order.length) return;
    originRef.current = null; // it no longer matches what was tapped, so closing just fades
    const next = (selectedIndex + dir + order.length) % order.length;
    setSelectedName(order[next].name);
  };

  // Keep the sheet's room in step when a poll changes the list.
  useEffect(() => {
    if (selectedName && !order.some((r) => r.name === selectedName)) setSelectedName(null);
  }, [order, selectedName]);

  if (!rooms.length && !pool) return null;

  const sheet = selected ? (
    <RoomSheet
      item={selected}
      position={{ index: selectedIndex + 1, total: order.length }}
      historical={historical || []}
      historyReady={historyReady}
      nowSec={nowSec}
      defaults={defaults}
      onOpenChart={onOpenChart}
      onRefresh={onRefresh}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
      onClose={() => setSelectedName(null)}
      replayAt={replaying ? fmtReplay(scrubT) : null}
    />
  ) : null;

  const scrubber = oldest != null && (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5, borderTop: `1px solid ${C.line}` }}>
      <Typography component="span" sx={{ ...TYPE.title, fontSize: 16, color: C.ink, minWidth: 128, whiteSpace: 'nowrap' }}>
        {replaying ? fmtReplay(scrubT) : 'Live'}
      </Typography>
      <Box component="input"
        type="range"
        min={oldest}
        max={nowSec}
        step={300}
        value={replaying ? scrubT : nowSec}
        onChange={(e) => {
          const v = Number(e.target.value);
          setScrubT(v >= nowSec - 300 ? null : v);
        }}
        aria-label="Replay the last week"
        aria-valuetext={replaying ? fmtReplay(scrubT) : 'Live'}
        sx={{ flex: 1, minHeight: 44, accentColor: C.accent, cursor: 'pointer' }}
      />
      {replaying && (
        <Button onClick={() => setScrubT(null)} startIcon={<Replay />}
          sx={{ minHeight: 44, color: C.ink, textTransform: 'none', whiteSpace: 'nowrap' }}>
          Live
        </Button>
      )}
    </Box>
  );

  const hero = rooms.length ? rooms : [pool];
  const summary = houseSummary(hero);
  const read = hero.filter((r) => r.avg != null);
  const houseAvg = read.length ? read.reduce((sum, r) => sum + r.avg, 0) / read.length : null;
  const versus = houseAvg == null || outsideF == null ? null : Math.round(houseAvg - outsideF);
  const versusText = versus == null ? null
    : versus === 0 ? 'About the same as outside'
      : `${Math.abs(versus)}° ${versus > 0 ? 'warmer' : 'cooler'} than outside`;
  const labels = shortNames(order.map((r) => r.name));
  const showView = (key) => {
    setView(key);
    if (key === 'cards') setScrubT(null); // the cards are always live
  };

  const stamp = replaying ? `Replaying ${fmtReplay(scrubT)}`
    : latest?.timestamp ? `Updated ${new Date(latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      : 'No readings yet';

  // Signs of life only while the Pi is still sending: old readings stand still.
  const fresh = !!latest?.unix_timestamp && Date.now() / 1000 - latest.unix_timestamp <= CONFIG.PI_SILENT_AFTER_MINS * 60;
  const live = fresh && !replaying;

  return (
    <Box component="section" aria-labelledby="sensors-title">
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2.5, ...enter(0) }}>
        <Box sx={{ minWidth: 0, flex: '1 1 320px' }}>
          <Typography id="sensors-title" component="h1" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>
            Temperature sensors
          </Typography>
          <Typography sx={{ mt: 1, fontSize: 17, fontWeight: 700, lineHeight: 1.4, color: C.ink }}>{summary.text}</Typography>
          {houseAvg != null && (
            <Typography sx={{ fontSize: 15, lineHeight: 1.5, color: C.inkSoft, fontVariantNumeric: 'tabular-nums' }}>
              {rooms.length ? 'House average' : labels[pool.name]} <b><Glide value={houseAvg} />°F</b>
              {versusText && ` · ${versusText}`}
            </Typography>
          )}
          <Typography sx={{ mt: 0.5, fontSize: 14, lineHeight: 1.45, color: C.mute }}>{live && <LiveDot color={C.accent} />}{stamp} · {reporting}</Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5 }}>
          <Box role="group" aria-label="House view" sx={{ display: 'inline-flex', flex: 'none', bgcolor: C.surface, boxShadow: SHADOW.rest, borderRadius: RADIUS.pill, p: '3px' }}>
            {[
              { key: 'cards', label: 'Cards', Icon: GridView },
              { key: 'map', label: 'Map', Icon: MapIcon },
            ].map(({ key, label, Icon }) => (
              <ButtonBase key={key} onClick={() => showView(key)} aria-pressed={view === key}
                sx={{ minHeight: 44, px: 1.75, gap: 0.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
                  bgcolor: view === key ? C.accent : 'transparent', color: view === key ? C.surface : C.inkSoft,
                  transition: `background-color ${MOTION.fast} ${MOTION.ease}`,
                  '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } }}>
                <Icon sx={{ fontSize: 18 }} aria-hidden="true" />
                {label}
              </ButtonBase>
            ))}
          </Box>
          {actions}
        </Box>
      </Box>

      {view === 'cards' ? children : (
        <Box sx={{ bgcolor: C.surface, borderRadius: RADIUS.panel, overflow: 'hidden', boxShadow: SHADOW.rest, ...enter(1) }}>
              <Box sx={{ position: 'relative', width: '100%', aspectRatio: geometry.rooms.length > 6 ? { xs: '5 / 6', sm: '1 / 1', md: '3 / 2' } : { xs: '1 / 1', sm: '4 / 3', md: '2 / 1' }, minHeight: 0 }}>
                <HouseCanvas scene={scene} />
                {geometry.rooms.map((box, i) => {
                  const r = rooms.find((x) => x.name === box.name);
                  const word = TONE_WORD[r?.tone || 'none'];
                  const ink = tileFor(TONE_STATE[r?.tone || 'none'], r?.strength).text;
                  return (
                    <ButtonBase key={box.name} onClick={(e) => open(box.name, e)}
                      aria-label={`${box.name}. Open details`}
                      aria-describedby={`map-reading-${i}`}
                      sx={{ position: 'absolute', left: `${box.left * 100}%`, top: `${box.top * 100}%`,
                        width: `${box.width * 100}%`, height: `${box.height * 100}%`, boxSizing: 'border-box',
                        p: { xs: '8px 9px', md: '10px 14px' }, display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                        justifyContent: 'space-between', textAlign: 'left', minHeight: 44, overflow: 'hidden',
                        borderRadius: '10px', ...touchable('rgba(255, 255, 255, 0.12)', `inset 0 0 0 2px ${C.ink}`),
                        '&.Mui-focusVisible': { outline: `3px solid ${C.ink}`, outlineOffset: -5 },
                        ...enter(3 + i), ...(fresh ? breathe(r?.tone, r?.strength) : {}) }}>
                      <span id={`map-reading-${i}`} hidden>{`${r?.avg == null ? 'no reading' : `${r.avg.toFixed(1)} °F`}, ${word}`}</span>
                      <Typography component="span" sx={{ fontSize: { xs: 12, sm: 13.5, md: 15 }, fontWeight: 600, lineHeight: 1.2, color: ink, overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', flexShrink: 0 }}>
                        {labels[box.name]}
                      </Typography>
                      <Typography component="span" sx={{ ...TYPE.number, fontSize: { xs: 24, md: 30 }, color: ink, fontVariantNumeric: 'tabular-nums' }}>
                        {r?.avg == null ? '--' : <><Glide value={r.avg} digits={0} />°</>}
                      </Typography>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: ink }}>
                        {word}
                      </Typography>
                    </ButtonBase>
                  );
                })}
                {geometry.pool && pool && (
                  <ButtonBase onClick={(e) => open(pool.name, e)}
                    aria-label={`${pool.name}. Open details`}
                    aria-describedby="map-reading-pool"
                    sx={{ position: 'absolute', left: `${geometry.pool.left * 100}%`, top: `${geometry.pool.top * 100}%`,
                      width: `${geometry.pool.width * 100}%`, height: `${geometry.pool.height * 100}%`,
                      alignItems: 'flex-end', justifyContent: 'flex-start', p: 0, borderRadius: '14px', minHeight: 44,
                      ...touchable('rgba(255, 255, 255, 0.12)', `inset 0 0 0 2px ${C.ink}`),
                      '&.Mui-focusVisible': { outline: `3px solid ${C.ink}`, outlineOffset: 2 },
                      ...(fresh ? breathe(pool.tone, pool.strength) : {}) }}>
                    <span id="map-reading-pool" hidden>{`${pool.avg == null ? 'no reading' : `${pool.avg.toFixed(1)} °F`}, ${TONE_WORD[pool.tone]}`}</span>
                    <Box sx={{ position: 'absolute', left: 8, right: 8, top: '28%', bottom: 8, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: tileFor(TONE_STATE[pool.tone], pool.strength).text }}>{pool.name}</Typography>
                      <Typography component="span" sx={{ ...TYPE.number, fontSize: { xs: 24, md: 30 }, color: tileFor(TONE_STATE[pool.tone], pool.strength).text, fontVariantNumeric: 'tabular-nums' }}>
                        {pool.avg == null ? '--' : <><Glide value={pool.avg} digits={0} />°</>}
                      </Typography>
                      <Typography component="span" sx={{ fontSize: 12, color: tileFor(TONE_STATE[pool.tone], pool.strength).soft }}>
                        {pool.trend ? `${pool.trend[0].toUpperCase()}${pool.trend.slice(1)}` : TONE_WORD[pool.tone]}
                      </Typography>
                    </Box>
                  </ButtonBase>
                )}
                <Box sx={{ position: 'absolute', left: `${(geometry.sky.left + geometry.sky.width) * 100}%`, top: `${(geometry.sky.top + geometry.sky.height - 0.035) * 100}%`, transform: 'translateX(-100%)', pointerEvents: 'none' }}>
                  <Typography component="span" sx={{ fontSize: 12, color: C.ink, whiteSpace: 'nowrap' }}>
                    {outsideF == null ? 'Outside --' : `Outside ${Math.round(outsideF)}°F`}{description ? ` · ${description.toLowerCase()}` : ''}
                  </Typography>
                </Box>
              </Box>
          {scrubber}
        </Box>
      )}

      <DetailDialog open={!!selected} onClose={() => setSelectedName(null)} originRef={originRef}>
        {sheet}
      </DetailDialog>
    </Box>
  );
};

export default RoomMap;
