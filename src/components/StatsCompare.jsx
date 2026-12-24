import React from 'react';
import { Box, Typography } from '@mui/material';
import LocalFireDepartment from '@mui/icons-material/LocalFireDepartment';
import AcUnit from '@mui/icons-material/AcUnit';
import Whatshot from '@mui/icons-material/Whatshot';
import SwapVert from '@mui/icons-material/SwapVert';
import Sensors from '@mui/icons-material/Sensors';
import { Figure, Panel } from './StatsPieces.jsx';
import { Count, Key, Row, Seen, Span, Tick, Track, scaleOf } from './StatsParts.jsx';
import { COMFORT_WORD, comfortState, resolveComfort } from '../config/comfort';
import { averageOf, roomRange, shortNames } from '../config/house';
import { C } from '../config/theme.js';

/** The top of Stats: what stands out, then the rooms side by side. */

const COLD = '#8CC7BA';
const WARM = '#DD9273';
const BAND = 'rgba(30, 107, 82, 0.22)';
const STATE_COLOR = { low: C.cool, ok: C.accent, high: C.warn, unknown: C.mute };

export const deg = (n) => (n == null ? '—' : `${n.toFixed(1)}°`);
export const day = (u) => (u ? new Date(u * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '');
const pct = (share) => (share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`);

/** How much of the week each room was too cold, comfortable and too warm, from its raw readings. */
export const weekOf = (rows, rooms, defaults) => {
  const names = shortNames(rooms.map((r) => r.name));
  return rooms.map(({ name, members }) => {
    const range = roomRange(members, defaults);
    const n = { low: 0, ok: 0, high: 0 };
    rows.forEach((r) => {
      const v = averageOf(members, r);
      if (v != null) n[comfortState(v, range)] += 1;
    });
    const samples = n.low + n.ok + n.high;
    return { name, short: names[name], range, samples, ...n, share: samples ? n.ok / samples : null };
  });
};

export const Findings = ({ week, rooms, fun, nameOf }) => {
  const counted = week.filter((r) => r.samples);
  const samples = counted.reduce((a, r) => a + r.samples, 0);
  const overall = samples ? counted.reduce((a, r) => a + r.ok, 0) / samples : null;
  const ranked = [...counted].sort((a, b) => b.share - a.share);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  const live = rooms.filter((r) => r.live);
  const warmest = live[0];
  const coldest = live[live.length - 1];

  let headline = 'Here is how your house has been';
  if (overall === 0) headline = 'No room was comfortable this past week';
  else if (overall != null) headline = `Your rooms were comfortable ${pct(overall)} of the past week`;

  const figures = [
    warmest && { icon: <Whatshot />, color: C.warn, label: 'Warmest right now', value: <Count value={warmest.current} digits={1} suffix="°" />, sub: nameOf(warmest.name) },
    coldest && live.length > 1 && { icon: <AcUnit />, color: C.cool, label: 'Coldest right now', value: <Count value={coldest.current} digits={1} suffix="°" />, sub: nameOf(coldest.name) },
    { icon: <SwapVert />, color: C.warn, label: 'Biggest 24h swing', value: fun.swing ? <Count value={fun.swing.range} digits={1} suffix="°" /> : '—', sub: fun.swing ? nameOf(fun.swing.name) : '' },
    { icon: <LocalFireDepartment />, color: C.alert, label: 'Hottest day', value: fun.hot ? <Count value={fun.hot.temp} digits={1} suffix="°" /> : '—', sub: day(fun.hot?.unix) },
    { icon: <AcUnit />, color: C.cool, label: 'Coldest day', value: fun.cold ? <Count value={fun.cold.temp} digits={1} suffix="°" /> : '—', sub: day(fun.cold?.unix) },
    { icon: <Sensors />, color: C.accent, label: 'Devices seen', value: <Count value={fun.devices} />, sub: `${fun.readings7d} readings / 7d` },
  ].filter(Boolean);

  return (
    <Panel i={1} sx={{ mb: 2 }}>
      <Typography component="p" sx={{ fontSize: { xs: 22, md: 28 }, fontWeight: 700, lineHeight: 1.2, color: C.ink, textWrap: 'balance' }}>{headline}</Typography>
      {best && worst && best !== worst && best.share !== worst.share && (
        <Typography sx={{ mt: 1, fontSize: 15, lineHeight: 1.5, color: C.mute }}>
          {`${best.short} did best (${pct(best.share)} of the time in range). ${worst.short} did worst (${pct(worst.share)}).`}
        </Typography>
      )}
      <Box sx={{ mt: 2.5, display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(3, minmax(0, 1fr))' } }}>
        {figures.map((f) => <Figure key={f.label} {...f} />)}
      </Box>
    </Panel>
  );
};

export const RightNow = ({ rooms, outdoorNow, sensorConfig, comfortDefaults, nameOf }) => {
  const list = rooms.map((r) => ({ ...r, range: resolveComfort(sensorConfig?.[r.name], comfortDefaults) }));
  const at = scaleOf([outdoorNow, ...list.flatMap((r) => [r.current, r.range.min, r.range.max])]);
  return (
    <Panel i={2} title="Rooms right now" note={`${outdoorNow != null ? `Outside is ${deg(outdoorNow)}. ` : ''}Every bar uses the same scale. Tap a room for more.`}>
      <Key items={[{ color: BAND, text: 'Comfort range' }, ...(outdoorNow != null ? [{ color: C.ink, text: 'Outside', line: true }] : [])]} />
      <Seen>
        {(seen) => list.map((r) => {
          const state = comfortState(r.current, r.range);
          return (
            <Row key={r.name} name={nameOf(r.name)} value={deg(r.current)}
              spoken={`${nameOf(r.name)}: ${deg(r.current)}, ${COMFORT_WORD[state]}`}
              detail={(
                <>
                  <div>{`${COMFORT_WORD[state]}. Comfort range ${r.range.min}–${r.range.max}°.`}</div>
                  {r.delta != null && <div>{`${deg(Math.abs(r.delta))} ${r.delta >= 0 ? 'warmer' : 'colder'} than outside.`}</div>}
                  {r.avg7 != null && <div>{`7 day average ${deg(r.avg7)}.`}</div>}
                  {!r.live && <div>Not reporting now. This is its last reading.</div>}
                </>
              )}>
              <Track>
                <Span seen={seen} from={at(r.range.min)} to={at(r.range.max)} color={BAND} />
                <Span seen={seen} to={at(r.current)} color={STATE_COLOR[state]} />
                {outdoorNow != null && <Tick at={at(outdoorNow)} />}
              </Track>
              <Box component="span" sx={{ display: 'block', mt: 0.75, fontSize: 13, color: C.mute }}>
                {`${COMFORT_WORD[state]}${r.live ? '' : ' · last reading'}`}
              </Box>
            </Row>
          );
        })}
      </Seen>
    </Panel>
  );
};

export const Week = ({ week, extremes }) => (
  <Panel i={3} title="Time in comfort" note="The past 7 days, each room against its own comfort range.">
    <Key items={[{ color: COLD, text: 'Too cold' }, { color: C.accent, text: 'Comfortable' }, { color: WARM, text: 'Too warm' }]} />
    <Seen>
      {(seen) => week.map((r) => {
        const part = (n) => (r.samples ? (n / r.samples) * 100 : 0);
        const value = r.share == null ? 'No readings' : `${Math.round(r.share * 100)}%`;
        return (
          <Row key={r.name} name={r.short} value={value}
            spoken={r.share == null ? `${r.short}: no readings` : `${r.short}: ${Math.round(r.share * 100)} percent of readings in range`}
            detail={(
              <>
                {r.short !== r.name && <div>{r.name}</div>}
                <div>{`Comfort range ${r.range.min}–${r.range.max}°.`}</div>
                {r.samples > 0 && <div>{`${r.samples} readings: ${pct(r.low / r.samples)} too cold, ${pct(r.share)} comfortable, ${pct(r.high / r.samples)} too warm.`}</div>}
              </>
            )}>
            <Track>
              <Span seen={seen} to={part(r.low)} color={COLD} />
              <Span seen={seen} from={part(r.low)} to={part(r.low + r.ok)} color={C.accent} />
              <Span seen={seen} from={part(r.low + r.ok)} to={part(r.samples)} color={WARM} />
            </Track>
          </Row>
        );
      })}
    </Seen>
    {extremes && (
      <Box sx={{ mt: 2, display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <Figure label="Best day" value={<Count value={extremes.best.share * 100} suffix="%" />} sub={`in range · ${day(extremes.best.unix)}`} />
        <Figure label="Worst day" value={<Count value={extremes.worst.share * 100} suffix="%" />} sub={`in range · ${day(extremes.worst.unix)}`} />
      </Box>
    )}
  </Panel>
);
