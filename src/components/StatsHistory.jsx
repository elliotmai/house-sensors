import React, { useState } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { Panel, Segmented } from './StatsPieces.jsx';
import { Dot, Key, Row, Seen, Span, Track, scaleOf, FOCUS } from './StatsParts.jsx';
import { deg, day } from './StatsCompare.jsx';
import { C } from '../config/theme.js';

/** How far rooms have ranged, how reliably they report, and what has happened to them. */

const when = (u) => (u ? new Date(u * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const PERIODS = [{ key: 's24', label: '24 hours' }, { key: 's7', label: '7 days' }, { key: 's30', label: '30 days' }];
const relColor = (u) => (u >= 0.8 ? C.accent : u >= 0.4 ? C.warn : C.alert);

const Ends = ({ low, high }) => (
  <Box component="span" sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.75, fontSize: 13, color: C.mute }}>
    <span>{`Low ${deg(low)}`}</span>
    <span>{`High ${deg(high)}`}</span>
  </Box>
);

export const Spread = ({ perSensor, nameOf, colorOf }) => {
  const [period, setPeriod] = useState('s24');
  const at = scaleOf(perSensor.flatMap((p) => PERIODS.flatMap(({ key }) => (p[key] ? [p[key].min, p[key].max] : []))));
  return (
    <Panel i={5} title="Highs and lows" note="The bar runs from low to high; the dot is the average."
      action={<Segmented label="Period" options={PERIODS} value={period} onChange={setPeriod} />}>
      <Seen>
        {(seen) => perSensor.map((p) => {
          const s = p[period];
          return (
            <Row key={p.name} name={nameOf(p.name)} value={s ? deg(s.avg) : '—'}
              spoken={`${nameOf(p.name)}: ${s ? `average ${deg(s.avg)}, low ${deg(s.min)}, high ${deg(s.max)}` : 'no readings'}`}
              detail={PERIODS.map(({ key, label }) => (
                <div key={key}>{p[key] ? `${label}: low ${deg(p[key].min)}, average ${deg(p[key].avg)}, high ${deg(p[key].max)}` : `${label}: no readings`}</div>
              ))}>
              <Track>
                {s && <Span seen={seen} from={at(s.min)} to={at(s.max)} color="rgba(30, 107, 82, 0.35)" />}
                {s && <Dot seen={seen} at={at(s.avg)} color={colorOf(p.name)} />}
              </Track>
              <Ends low={s?.min} high={s?.max} />
            </Row>
          );
        })}
      </Seen>
    </Panel>
  );
};

export const Records = ({ list }) => {
  const at = scaleOf(list.flatMap((r) => [r.lo?.value, r.hi?.value]));
  return (
    <Panel i={6} title="All-time records" note="The coldest and hottest ever recorded. Tap for the dates.">
      {!list.length && <Typography sx={{ fontSize: 14, color: C.mute }}>No records yet — they build from the daily rollups.</Typography>}
      <Seen>
        {(seen) => list.map((r) => {
          const lo = r.lo?.value;
          const hi = r.hi?.value;
          return (
            <Row key={r.id} name={r.name} dot={r.color} value={deg(hi)}
              spoken={`${r.name}: record high ${deg(hi)}, record low ${deg(lo)}`}
              detail={(
                <>
                  <div>{hi != null ? `High ${deg(hi)} on ${day(r.hi.unix_timestamp)}` : 'No record high'}</div>
                  <div>{lo != null ? `Low ${deg(lo)} on ${day(r.lo.unix_timestamp)}` : 'No record low'}</div>
                </>
              )}>
              <Track>{lo != null && hi != null && <Span seen={seen} from={at(lo)} to={at(hi)} color={r.color} />}</Track>
              <Ends low={lo} high={hi} />
            </Row>
          );
        })}
      </Seen>
    </Panel>
  );
};

export const Reliability = ({ pi, sensors, nameOf, colorOf }) => {
  const rows = [
    ...(pi ? [{ key: 'pi', name: 'Pi Gateway', color: C.ink, uptime: pi.uptime, detail: `${pi.actualCycles} of ~${pi.expectedCycles} expected cycles · last ${when(pi.lastTs)}` }] : []),
    ...sensors.map((r) => ({ key: `s-${r.name}`, name: nameOf(r.name), color: colorOf(r.name), uptime: r.uptime, detail: `${r.present} readings · last ${when(r.lastTs)}` })),
  ];
  return (
    <Panel i={7} title="Reliability" note="The past 7 days. The Pi is the little computer that collects readings; each sensor is measured while the Pi was on.">
      <Key items={[{ color: C.accent, text: '80% or more' }, { color: C.warn, text: '40 to 79%' }, { color: C.alert, text: 'Under 40%' }]} />
      <Seen>
        {(seen) => rows.map((r) => {
          const share = Math.min(100, Math.round(r.uptime * 100));
          return (
            <Row key={r.key} name={r.name} dot={r.color} value={`${share}%`} spoken={`${r.name}: reported ${share} percent of the time`} detail={r.detail}>
              <Track><Span seen={seen} to={share} color={relColor(r.uptime)} /></Track>
            </Row>
          );
        })}
      </Seen>
    </Panel>
  );
};

const FIRST = 6;

export const Timeline = ({ events, meta, describe, nameOf }) => {
  const [all, setAll] = useState(false);
  const shown = all ? events : events.slice(0, FIRST);
  return (
    <Panel i={8} title="Sensor timeline">
      {!events.length && (
        <Typography sx={{ fontSize: 14, color: C.mute }}>
          No events yet. Renaming, moving, enabling/disabling a sensor — or a sensor going offline — shows up here.
        </Typography>
      )}
      <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {shown.map((e, i) => {
          const m = meta[e.event] || { label: e.event, color: C.mute, icon: null };
          const detail = describe(e);
          return (
            <Box component="li" key={i} sx={{ display: 'flex', gap: 1.5, py: 1.25, borderTop: i ? `1px solid ${C.line}` : 0 }}>
              <Box aria-hidden="true" sx={{ width: 32, height: 32, flex: 'none', borderRadius: '50%', display: 'grid', placeItems: 'center', bgcolor: m.color, color: C.surface }}>{m.icon}</Box>
              <Box sx={{ minWidth: 0, fontSize: 14, lineHeight: 1.5, color: C.mute, overflowWrap: 'anywhere' }}>
                <Box sx={{ color: C.ink }}><b>{nameOf(e.sensorId)}</b> · {m.label}</Box>
                {detail && <div>{detail}</div>}
                <div>{when(e.unix_timestamp)}</div>
              </Box>
            </Box>
          );
        })}
      </Box>
      {events.length > FIRST && (
        <Button onClick={() => setAll((v) => !v)} aria-expanded={all} fullWidth sx={{ mt: 1, textTransform: 'none', fontWeight: 700, color: C.accent, ...FOCUS }}>
          {all ? 'Show fewer events' : `Show all ${events.length} events`}
        </Button>
      )}
    </Panel>
  );
};
