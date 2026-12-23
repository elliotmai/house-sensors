import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, ButtonBase, Button, Typography, useMediaQuery } from '@mui/material';
import AcUnit from '@mui/icons-material/AcUnit';
import Whatshot from '@mui/icons-material/Whatshot';
import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import HelpOutline from '@mui/icons-material/HelpOutline';
import MapIcon from '@mui/icons-material/Map';
import FormatListBulleted from '@mui/icons-material/FormatListBulleted';
import KeyboardArrowUp from '@mui/icons-material/KeyboardArrowUp';
import KeyboardArrowDown from '@mui/icons-material/KeyboardArrowDown';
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
import { PALETTE } from './houseCanvas';
import HouseScale from './HouseScale';
import { resolveComfort } from '../config/comfort';
import { HOME_SPLIT, MOTION, PAGE, RADIUS, SPACE, TYPE } from '../config/theme.js';

/**
 * Home's opening section: the house in one sentence, its average, and its
 * warmest and coldest rooms, beside the map.
 *
 * The house, from the real sensors: a cutaway plan with one room per location
 * text, glowing by temperature, a pool to the right, the outside sky above,
 * and a scrubber to replay the last week. Tap a room to open its closer view
 * (DetailDialog), which grows out of what was tapped. A list view gives the same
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

const RoomMap = ({ sensors, latest, historical, historyReady = true, defaults, onOpenChart = () => {}, onRefresh }) => {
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
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2, py: 1.5, borderTop: `1px solid ${PALETTE.line}` }}>
      <Typography component="span" sx={{ ...TYPE.title, fontSize: 16, color: PALETTE.plaster, minWidth: 128, whiteSpace: 'nowrap' }}>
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

  const hero = rooms.length ? rooms : [pool];
  const summary = houseSummary(hero);
  const reporting = hero.filter((r) => r.avg != null).sort((x, y) => x.avg - y.avg);
  const houseAvg = reporting.length ? reporting.reduce((sum, r) => sum + r.avg, 0) / reporting.length : null;
  const versus = houseAvg == null || outsideF == null ? null : Math.round(houseAvg - outsideF);
  const versusText = versus == null ? null
    : versus === 0 ? 'About the same as outside'
      : `${Math.abs(versus)}° ${versus > 0 ? 'warmer' : 'cooler'} than outside`;
  // The backdrop leans the way the house does.
  const lean = summary.cold > summary.warm ? 'rgba(143, 217, 196, 0.17)'
    : summary.warm > summary.cold ? 'rgba(240, 112, 63, 0.2)' : 'rgba(239, 232, 218, 0.07)';
  const labels = shortNames(order.map((r) => r.name));

  const extreme = (label, r, Icon, color) => (
    <ButtonBase onClick={(e) => open(r.name, e)} aria-label={`${label}: ${r.name}, ${r.avg.toFixed(1)} °F. Open details`}
      sx={{ width: '100%', minHeight: 60, px: 1.5, mx: -1.5, boxSizing: 'content-box', display: 'flex', alignItems: 'center', gap: 1.5, textAlign: 'left', borderRadius: RADIUS.control,
        maxWidth: '100%', ...touchable(PALETTE.hover), '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, bgcolor: PALETTE.hover } }}>
      <Icon aria-hidden="true" sx={{ fontSize: 22, color }} />
      <Box component="span" sx={{ flex: 1, minWidth: 0 }}>
        <Box component="span" sx={{ display: 'block', fontSize: 13, color: PALETTE.mute }}>{label}</Box>
        <Box component="span" sx={{ display: 'block', fontSize: 15, fontWeight: 600, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{labels[r.name]}</Box>
      </Box>
      <Box component="span" sx={{ ...TYPE.number, fontSize: 26 }}><Glide key={r.name} value={r.avg} />°</Box>
    </ButtonBase>
  );

  const stamp = replaying ? `Replaying ${fmtReplay(scrubT)}`
    : latest?.timestamp ? `Updated ${new Date(latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
      : 'No readings yet';

  // Signs of life only while the Pi is still sending: old readings stand still.
  const fresh = !!latest?.unix_timestamp && Date.now() / 1000 - latest.unix_timestamp <= CONFIG.PI_SILENT_AFTER_MINS * 60;
  const live = fresh && !replaying;

  return (
    <Box component="section" aria-label="House" sx={{ bgcolor: PALETTE.night, backgroundImage: `radial-gradient(90% 85% at 0% 0%, ${lean}, transparent 70%)`, color: PALETTE.plaster }}>
      <Box sx={{ ...PAGE, pt: { xs: 3, md: 5 }, pb: { xs: 2.5, md: 5 },
        display: 'grid', gridTemplateColumns: wide ? HOME_SPLIT : 'minmax(0, 1fr)', gap: wide ? SPACE.xl : SPACE.lg, alignItems: 'start' }}>

          <Box sx={{ minWidth: 0, display: 'grid', gridTemplateColumns: wide ? 'minmax(0, 1fr)' : { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, columnGap: SPACE.xl, alignItems: 'end' }}>
            <Box>
              <Typography component="h1" sx={{ ...TYPE.headline, fontSize: { xs: 36, md: 44 }, ...enter(0) }}>{summary.text}</Typography>
              {houseAvg != null && (
                <Box sx={{ mt: { xs: 2.5, md: 4 }, ...enter(1) }}>
                  <Typography component="p" sx={{ ...TYPE.number, fontSize: { xs: 84, md: 112 }, letterSpacing: '-0.045em' }}>
                    <Glide value={houseAvg} />
                    <Box component="span" sx={{ fontSize: { xs: 26, md: 32 }, fontWeight: 500, letterSpacing: 0, color: PALETTE.mute, ml: '6px' }}>°F</Box>
                  </Typography>
                  <Typography sx={{ mt: 1, fontSize: 15, fontWeight: 600 }}>{rooms.length ? 'House average' : labels[pool.name]}</Typography>
                  {versusText && <Typography sx={{ fontSize: 14, color: PALETTE.mute }}>{versusText}</Typography>}
                </Box>
              )}
              {rooms.length > 0 && <Box sx={enter(2)}><HouseScale rooms={rooms} range={resolveComfort(null, defaults)} outsideF={outsideF} /></Box>}
              {summary.silent > 0 && summary.total > 0 && (
                <Typography sx={{ mt: 1, fontSize: 14, color: PALETTE.mute }}>
                  {`${summary.silent} room${summary.silent === 1 ? ' has' : 's have'} no signal`}
                </Typography>
              )}
            </Box>
            {reporting.length > 1 && (
              <Box sx={{ mt: { xs: 2, md: 3 }, minWidth: 0, ...enter(3) }}>
                {extreme('Warmest', reporting[reporting.length - 1], KeyboardArrowUp, PALETTE.ember)}
                {extreme('Coldest', reporting[0], KeyboardArrowDown, PALETTE.frost)}
              </Box>
            )}
          </Box>

        <Box sx={{ minWidth: 0, ...enter(2) }}>
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1.5, mb: 1.5 }}>
            <Typography sx={{ fontSize: 13, color: PALETTE.mute, fontVariantNumeric: 'tabular-nums' }}>{live && <LiveDot />}{stamp}</Typography>
            <Box role="group" aria-label="House view" sx={{ display: 'inline-flex', flex: 'none', bgcolor: PALETTE.wall, borderRadius: RADIUS.pill, p: '3px' }}>
              {[
                { key: 'map', label: 'Map', Icon: MapIcon },
                { key: 'list', label: 'List', Icon: FormatListBulleted },
              ].map(({ key, label, Icon }) => (
                <ButtonBase key={key} onClick={() => setView(key)} aria-pressed={view === key}
                  sx={{ minHeight: 44, px: 1.75, gap: 0.75, borderRadius: RADIUS.pill, fontSize: 14, fontWeight: 600,
                    bgcolor: view === key ? PALETTE.plaster : 'transparent', color: view === key ? PALETTE.night : PALETTE.plaster,
                    transition: `background-color ${MOTION.fast} ${MOTION.ease}`,
                    '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.frost}`, outlineOffset: 2 } }}>
                  <Icon sx={{ fontSize: 18 }} aria-hidden="true" />
                  {label}
                </ButtonBase>
              ))}
            </Box>
          </Box>
          <Box sx={{ bgcolor: PALETTE.deep, borderRadius: RADIUS.panel, overflow: 'hidden', border: `1px solid ${PALETTE.line}`, boxShadow: '0 24px 48px -28px rgba(0, 0, 0, 0.8)' }}>
          {view === 'map' ? (
            <>
              <Box sx={{ position: 'relative', width: '100%', aspectRatio: geometry.rooms.length > 6 ? { xs: '5 / 6', sm: '1 / 1', md: '4 / 3' } : { xs: '1 / 1', sm: '4 / 3', md: '3 / 2' }, minHeight: 0 }}>
                <HouseCanvas scene={scene} />
                {geometry.rooms.map((box, i) => {
                  const r = rooms.find((x) => x.name === box.name);
                  const word = TONE_WORD[r?.tone || 'none'];
                  return (
                    <ButtonBase key={box.name} onClick={(e) => open(box.name, e)}
                      aria-label={`${box.name}: ${r?.avg == null ? 'no reading' : `${r.avg.toFixed(1)} °F`}, ${word}. Open details`}
                      sx={{ position: 'absolute', left: `${box.left * 100}%`, top: `${box.top * 100}%`,
                        width: `${box.width * 100}%`, height: `${box.height * 100}%`, boxSizing: 'border-box',
                        p: { xs: '8px 9px', md: '10px 14px' }, display: 'flex', flexDirection: 'column', alignItems: 'flex-start',
                        justifyContent: 'space-between', textAlign: 'left', minHeight: 44, overflow: 'hidden',
                        borderRadius: '10px', ...touchable('rgba(239, 232, 218, 0.1)', 'inset 0 0 0 2px rgba(239, 232, 218, 0.55)'),
                        '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: -4, bgcolor: 'rgba(239, 232, 218, 0.1)' },
                        ...enter(3 + i), ...(fresh ? breathe(r?.tone, r?.strength) : {}) }}>
                      <Typography component="span" sx={{ fontSize: { xs: 12, sm: 13.5, md: 15 }, fontWeight: 600, lineHeight: 1.2, color: PALETTE.plaster, overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden', flexShrink: 0 }}>
                        {labels[box.name]}
                      </Typography>
                      <Typography component="span" sx={{ ...TYPE.number, fontSize: { xs: 24, md: 30 }, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                        {r?.avg == null ? '--' : <><Glide value={r.avg} digits={0} />°</>}
                      </Typography>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: PALETTE.plaster }}>
                        {word}
                      </Typography>
                    </ButtonBase>
                  );
                })}
                {geometry.pool && pool && (
                  <ButtonBase onClick={(e) => open(pool.name, e)}
                    aria-label={`${pool.name}: ${pool.avg == null ? 'no reading' : `${pool.avg.toFixed(1)} °F`}, ${TONE_WORD[pool.tone]}. Open details`}
                    sx={{ position: 'absolute', left: `${geometry.pool.left * 100}%`, top: `${geometry.pool.top * 100}%`,
                      width: `${geometry.pool.width * 100}%`, height: `${geometry.pool.height * 100}%`,
                      alignItems: 'flex-end', justifyContent: 'flex-start', p: 0, borderRadius: '14px', minHeight: 44,
                      ...touchable('rgba(239, 232, 218, 0.1)', 'inset 0 0 0 2px rgba(239, 232, 218, 0.55)'),
                      '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, outlineOffset: 2 },
                      ...(fresh ? breathe(pool.tone, pool.strength) : {}) }}>
                    <Box sx={{ position: 'absolute', left: 8, right: 8, top: '28%', bottom: 8, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', textAlign: 'left' }}>
                      <Typography component="span" sx={{ fontSize: 12.5, fontWeight: 600, color: PALETTE.plaster }}>{pool.name}</Typography>
                      <Typography component="span" sx={{ ...TYPE.number, fontSize: { xs: 24, md: 30 }, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                        {pool.avg == null ? '--' : <><Glide value={pool.avg} digits={0} />°</>}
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
                  <Box component="li" key={r.name} sx={enter(order.indexOf(r))}>
                    <ButtonBase onClick={(e) => open(r.name, e)} aria-label={`${r.name}, ${r.avg == null ? 'no reading' : `${r.avg.toFixed(1)} °F`}, ${TONE_WORD[r.tone]}`}
                      sx={{ width: '100%', textAlign: 'left', display: 'block', px: 1.5, py: 1.25, minHeight: 56, borderRadius: '12px',
                        ...touchable(PALETTE.hover), '&.Mui-focusVisible': { outline: `2px solid ${PALETTE.plaster}`, bgcolor: PALETTE.hover } }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography sx={{ fontSize: 15, fontWeight: 600, color: PALETTE.plaster, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.name}</Typography>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, color: TONE_COLOR[r.tone] }}>
                            <Icon aria-hidden="true" sx={{ fontSize: 15 }} />
                            <Typography sx={{ fontSize: 12.5, color: TONE_COLOR[r.tone] }}>{TONE_WORD[r.tone]}{r.range ? ` · ${r.range.min}–${r.range.max}°F` : ''}</Typography>
                          </Box>
                        </Box>
                        <Typography sx={{ ...TYPE.number, fontSize: 26, color: PALETTE.plaster, fontVariantNumeric: 'tabular-nums' }}>
                          {r.avg == null ? '--' : <><Glide value={r.avg} />°</>}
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
        </Box>
      </Box>

      <DetailDialog open={!!selected} onClose={() => setSelectedName(null)} originRef={originRef}>
        {sheet}
      </DetailDialog>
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
        <Box sx={{ position: 'absolute', top: -3, left: `calc(${pct(avg)} - 6px)`, width: 12, height: 12, borderRadius: '50%', bgcolor: TONE_COLOR[tone], border: `2px solid ${PALETTE.night}`, transition: `left ${MOTION.slow} ${MOTION.ease}, background-color ${MOTION.slow} ${MOTION.ease}` }} />
      )}
    </Box>
  );
};

export default RoomMap;
