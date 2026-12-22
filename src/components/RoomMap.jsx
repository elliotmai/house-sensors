import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, ButtonBase, Button, Drawer, Typography, useMediaQuery } from '@mui/material';
import { AcUnit, Whatshot, CheckCircleOutline, HelpOutline, Map as MapIcon, FormatListBulleted, Replay } from '@mui/icons-material';
import RoomSheet from './RoomSheet';
import HouseCanvas from './HouseCanvas';
import {
  roomsFromSensors, poolSensorsOf, averageOf, roomRange, toneOf, houseGeometry, snapshotAt, trendOf,
} from '../config/house';
import { PALETTE } from './houseCanvas';
import { C } from '../config/theme.js';

/**
 * The house, from the real sensors: a cutaway plan with one room per location
 * text, glowing by temperature, a pool to the right, the outside sky above,
 * and a scrubber to replay the last week. Tap a room to see its detail (a
 * bottom sheet on phones, a side panel on laptops). A list view gives the same
 * rooms as rows with their comfort range.
 *
 * Nothing is invented: a room exists only if a sensor reports a location for
 * it, and the pool only if a sensor is in the pool group.
 */

const TONE_WORD = { cold: 'Too cold', warm: 'Too warm', ok: 'In range', none: 'No signal' };
const TONE_ICON = { cold: AcUnit, warm: Whatshot, ok: CheckCircleOutline, none: HelpOutline };
const TONE_COLOR = { cold: PALETTE.frost, warm: PALETTE.ember, ok: PALETTE.plaster, none: PALETTE.mute };
const WORDS_CLOUDY = /cloud|overcast|rain|drizzle|snow|fog|mist/i;

const fmtReplay = (unix) => new Date(unix * 1000).toLocaleString('en-US', {
  weekday: 'short', hour: 'numeric', minute: '2-digit',
});

const RoomMap = ({ sensors, latest, historical, defaults, onOpenChart = () => {}, onRefresh }) => {
  const wide = useMediaQuery('(min-width:1024px)');
  const [view, setView] = useState('map');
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
  const step = (dir) => {
    if (!order.length) return;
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
      nowSec={nowSec}
      defaults={defaults}
      onOpenChart={onOpenChart}
      onRefresh={onRefresh}
      onPrev={() => step(-1)}
      onNext={() => step(1)}
      onClose={() => setSelectedName(null)}
    />
  ) : null;

  const scrubber = oldest != null && (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5, borderTop: `1px solid rgba(239, 232, 218, 0.14)` }}>
      <Typography component="span" sx={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 19, color: PALETTE.plaster, minWidth: 128, whiteSpace: 'nowrap' }}>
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
        sx={{ flex: 1, minHeight: 44, accentColor: PALETTE.ember, cursor: 'pointer' }}
      />
      {replaying && (
        <Button onClick={() => setScrubT(null)} startIcon={<Replay />}
          sx={{ minHeight: 44, color: PALETTE.plaster, textTransform: 'none', whiteSpace: 'nowrap' }}>
          Live
        </Button>
      )}
    </Box>
  );

  return (
    <Box sx={{ mb: 2 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="h6" sx={{ fontSize: '17px', fontWeight: 600, color: C.ink }}>
          House
        </Typography>
        <Box role="group" aria-label="House view" sx={{ display: 'inline-flex', border: '1px solid rgba(0, 0, 0, 0.12)', borderRadius: '999px', p: 0.25 }}>
          {[
            { key: 'map', label: 'Map', Icon: MapIcon },
            { key: 'list', label: 'List', Icon: FormatListBulleted },
          ].map(({ key, label, Icon }) => (
            <ButtonBase key={key} onClick={() => setView(key)} aria-pressed={view === key}
              sx={{ minHeight: 44, px: 1.5, gap: 0.75, borderRadius: '999px', fontSize: 14, fontWeight: 600,
                bgcolor: view === key ? PALETTE.plaster : 'transparent', color: view === key ? PALETTE.night : C.inkSoft,
                '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 } }}>
              <Icon sx={{ fontSize: 18 }} aria-hidden="true" />
              {label}
            </ButtonBase>
          ))}
        </Box>
      </Box>

      <Box sx={{ display: wide ? 'grid' : 'block', gridTemplateColumns: wide ? 'minmax(0, 1fr) 360px' : undefined, gap: 2, alignItems: 'start' }}>
        <Box sx={{ bgcolor: PALETTE.night, color: PALETTE.plaster, borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(239, 232, 218, 0.14)' }}>
          {view === 'map' ? (
            <>
              <Box sx={{ position: 'relative', width: '100%', aspectRatio: '5 / 4', minHeight: 0 }}>
                <HouseCanvas scene={scene} />
                {geometry.rooms.map((box) => {
                  const r = rooms.find((x) => x.name === box.name);
                  const word = TONE_WORD[r?.tone || 'none'];
                  const temp = r?.avg == null ? '--' : `${Math.round(r.avg)}°`;
                  return (
                    <ButtonBase key={box.name} onClick={() => setSelectedName(box.name)}
                      aria-label={`${box.name}: ${r?.avg == null ? 'no reading' : `${r.avg.toFixed(1)} °F`}, ${word}. Open details`}
                      sx={{ position: 'absolute', left: `${box.left * 100}%`, top: `${box.top * 100}%`,
                        width: `${box.width * 100}%`, height: `${box.height * 100}%`, boxSizing: 'border-box',
                        p: '8px 9px', display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                        justifyContent: 'space-between', textAlign: 'left', minHeight: 44, overflow: 'hidden',
                        '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: -4 } }}>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.2, color: PALETTE.plaster, overflowWrap: 'anywhere' }}>
                        {box.name}
                      </Typography>
                      <Typography component="span" sx={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 24, lineHeight: 1, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                        {temp}
                      </Typography>
                      <Typography component="span" sx={{ fontSize: 12, fontWeight: 600, color: TONE_COLOR[r?.tone || 'none'] }}>
                        {word}
                      </Typography>
                    </ButtonBase>
                  );
                })}
                {geometry.pool && pool && (
                  <ButtonBase onClick={() => setSelectedName(pool.name)}
                    aria-label={`${pool.name}: ${pool.avg == null ? 'no reading' : `${pool.avg.toFixed(1)} °F`}, ${TONE_WORD[pool.tone]}. Open details`}
                    sx={{ position: 'absolute', left: `${geometry.pool.left * 100}%`, top: `${geometry.pool.top * 100}%`,
                      width: `${geometry.pool.width * 100}%`, height: `${geometry.pool.height * 100}%`,
                      alignItems: 'flex-end', justifyContent: 'flex-start', p: 0, borderRadius: '14px', minHeight: 44,
                      '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: 2 } }}>
                    <Box sx={{ position: 'absolute', left: 8, right: 8, top: '28%', bottom: 8, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: PALETTE.plaster }}>{pool.name}</Typography>
                      <Typography component="span" sx={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 24, lineHeight: 1, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                        {pool.avg == null ? '--' : `${Math.round(pool.avg)}°`}
                      </Typography>
                      <Typography component="span" sx={{ fontSize: 12, color: PALETTE.mute }}>
                        {pool.trend ? `${pool.trend[0].toUpperCase()}${pool.trend.slice(1)}` : TONE_WORD[pool.tone]}
                      </Typography>
                    </Box>
                  </ButtonBase>
                )}
                <Box sx={{ position: 'absolute', left: `${(geometry.sky.left + geometry.sky.width) * 100}%`, top: `${(geometry.sky.top + geometry.sky.height - 0.035) * 100}%`, transform: 'translateX(-100%)', pointerEvents: 'none' }}>
                  <Typography component="span" sx={{ fontSize: 12, color: PALETTE.plaster, whiteSpace: 'nowrap' }}>
                    {outsideF == null ? 'Outside --' : `Outside ${Math.round(outsideF)}°F`}{description ? ` · ${description.toLowerCase()}` : ''}
                  </Typography>
                </Box>
              </Box>
            </>
          ) : (
            <Box component="ul" aria-label="Rooms" sx={{ listStyle: 'none', m: 0, p: 1 }}>
              {order.map((r) => {
                const Icon = TONE_ICON[r.tone];
                return (
                  <Box component="li" key={r.name}>
                    <ButtonBase onClick={() => setSelectedName(r.name)} aria-label={`${r.name}, ${r.avg == null ? 'no reading' : `${r.avg.toFixed(1)} °F`}, ${TONE_WORD[r.tone]}`}
                      sx={{ width: '100%', textAlign: 'left', display: 'block', px: 1.5, py: 1.25, minHeight: 56, borderRadius: '12px',
                        '&:hover': { bgcolor: 'rgba(239, 232, 218, 0.06)' }, '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}` } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography sx={{ fontSize: 15, fontWeight: 600, color: PALETTE.plaster, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: TONE_COLOR[r.tone] }}>
                            <Icon aria-hidden="true" sx={{ fontSize: 15 }} />
                            <Typography sx={{ fontSize: 12.5, color: TONE_COLOR[r.tone] }}>{TONE_WORD[r.tone]}{r.range ? ` · ${r.range.min}–${r.range.max}°F` : ''}</Typography>
                          </Box>
                        </Box>
                        <Typography sx={{ fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 24, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                          {r.avg == null ? '--' : `${r.avg.toFixed(1)}°`}
                        </Typography>
                      </Box>
                      <RangeTrack avg={r.avg} range={r.range} tone={r.tone} />
                    </ButtonBase>
                  </Box>
                );
              })}
            </Box>
          )}
          {scrubber}
        </Box>

        {wide && sheet && (
          <Box component="aside" aria-label="Room details" sx={{ bgcolor: PALETTE.wall, color: PALETTE.plaster, borderRadius: '16px', border: '1px solid rgba(239, 232, 218, 0.14)', position: 'sticky', top: 72 }}>
            {sheet}
          </Box>
        )}
      </Box>

      {!wide && (
        <Drawer anchor="bottom" open={!!selected} onClose={() => setSelectedName(null)}
          slotProps={{ paper: { sx: { bgcolor: PALETTE.wall, color: PALETTE.plaster, maxHeight: '88dvh', borderTopLeftRadius: 20, borderTopRightRadius: 20 } } }}>
          {sheet}
        </Drawer>
      )}
    </Box>
  );
};

/** A thin track showing where the reading sits against its comfort band (45–90 °F scale). */
const RangeTrack = ({ avg, range, tone }) => {
  const lo = 45;
  const hi = 90;
  const pct = (v) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100))}%`;
  return (
    <Box aria-hidden="true" sx={{ position: 'relative', height: 6, mt: 1, borderRadius: 3, bgcolor: 'rgba(239, 232, 218, 0.12)' }}>
      {range && (
        <Box sx={{ position: 'absolute', top: 0, bottom: 0, left: pct(range.min), width: `calc(${pct(range.max)} - ${pct(range.min)})`, bgcolor: 'rgba(143, 217, 196, 0.35)', borderRadius: 3 }} />
      )}
      {avg != null && (
        <Box sx={{ position: 'absolute', top: -3, left: `calc(${pct(avg)} - 6px)`, width: 12, height: 12, borderRadius: '50%', bgcolor: TONE_COLOR[tone], border: `2px solid ${PALETTE.night}` }} />
      )}
    </Box>
  );
};

export default RoomMap;
