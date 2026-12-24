import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, ButtonBase, InputAdornment, TextField, Typography } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import Close from '@mui/icons-material/Close';
import ExportButton from './ExportButton';
import LogEntry, { LEVEL_STYLE } from './LogEntry';
import { PageHead, ease, focusRing, page, panel, pill } from './pageParts.jsx';
import { groupByDay, dayName, levelOf, sliceTime } from './logsData.js';
import { Glide } from './motion.jsx';
import { enter, useEntering } from './motion.js';
import { C, MOTION, RADIUS, TYPE } from '../config/theme.js';

const LOG_COLUMNS = [
  { key: 'timestamp', label: 'Timestamp' },
  { key: 'unix_timestamp', label: 'Unix Timestamp' },
  { key: 'level', label: 'Level' },
  { key: 'message', label: 'Message' },
];

const LEVELS = [
  { key: 'all', label: 'All', color: C.ink },
  { key: 'error', label: 'Error', color: C.alert },
  { key: 'warning', label: 'Warning', color: C.warn },
  { key: 'info', label: 'Info', color: C.cool },
];

const RANGES = [
  { key: '1h', label: 'Last hour', hours: 1, words: 'in the last hour' },
  { key: '6h', label: 'Last 6 hours', hours: 6, words: 'in the last 6 hours' },
  { key: '24h', label: 'Last 24 hours', hours: 24, words: 'in the last 24 hours' },
  { key: '7d', label: 'Last 7 days', hours: 24 * 7, words: 'in the last 7 days' },
  { key: 'all', label: 'All time', hours: null, words: 'on record' },
];

const PAGE_SIZE = 60;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The headline: the worst of what happened, in words. */
const headline = (errors, warnings, total, words) => {
  if (!total) return `Nothing logged ${words}`;
  if (errors && warnings) return `${plural(errors, 'error')} and ${plural(warnings, 'warning')} ${words}`;
  if (errors) return `${plural(errors, 'error')} ${words}`;
  if (warnings) return `${plural(warnings, 'warning')} ${words}`;
  return `No errors or warnings ${words}`;
};

/** When things happened: one bar for each slice of time, and tapping one shows only that slice. */
const Activity = ({ slices, selected, onSelect }) => {
  const scroller = useRef(null);
  const max = Math.max(1, ...slices.map((s) => s.total));
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth; // start at the newest
  }, [slices.length]);
  return (
    <Box ref={scroller} role="group" aria-label="When it happened" sx={{ display: 'flex', gap: '2px', overflowX: 'auto', py: '4px', px: '4px' }}>
      {slices.map((s, i) => {
        const on = selected === s.start;
        return (
          <ButtonBase key={s.start} onClick={() => onSelect(on ? null : s.start)} aria-pressed={on}
            aria-label={`${s.long}: ${s.total} ${s.total === 1 ? 'entry' : 'entries'}${s.ERROR ? `, ${plural(s.ERROR, 'error')}` : ''}${s.WARNING ? `, ${plural(s.WARNING, 'warning')}` : ''}`}
            sx={{ flex: '1 0 44px', flexDirection: 'column', justifyContent: 'flex-end', borderRadius: RADIUS.control, pt: 1, pb: 0.5, fontFamily: 'inherit', bgcolor: on ? C.accentSoft : 'transparent', boxShadow: on ? `inset 0 0 0 2px ${C.accent}` : 'none', opacity: selected && !on ? 0.5 : 1, transition: `${ease}, opacity ${MOTION.base} ${MOTION.ease}`, '@media (hover: hover)': { '&:hover': { bgcolor: C.accentSoft } }, ...focusRing }}>
            <Box component="span" aria-hidden="true" sx={{ height: 64, width: '62%', maxWidth: 34, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: '1px', ...enter(Math.min(i, 8)) }}>
              {s.total === 0 && <Box component="span" sx={{ height: 3, borderRadius: 2, bgcolor: C.line }} />}
              {['ERROR', 'WARNING', 'INFO'].map((level) => (s[level] > 0 ? (
                <Box component="span" key={level} sx={{ height: `${Math.max(5, (s[level] / max) * 64)}px`, flexShrink: 1, borderRadius: '3px', bgcolor: level === 'INFO' ? '#A9CDBE' : LEVEL_STYLE[level].color, transition: `height ${MOTION.slow} ${MOTION.ease}` }} />
              ) : null))}
            </Box>
            <Box component="span" sx={{ mt: 0.5, fontSize: 12, color: C.mute, whiteSpace: 'nowrap' }}>{s.label}</Box>
          </ButtonBase>
        );
      })}
    </Box>
  );
};

const Message = ({ title, children, action }) => (
  <Box sx={{ ...panel, textAlign: 'center', px: 3, py: 6, ...enter(0) }}>
    <Typography component="h2" sx={{ ...TYPE.title, fontSize: 20, color: C.ink }}>{title}</Typography>
    <Typography sx={{ mt: 1, fontSize: 15, color: C.mute }}>{children}</Typography>
    {action}
  </Box>
);

const Logs = ({ logs = [], loading = false, onRetry }) => {
  const [query, setQuery] = useState('');
  const [level, setLevel] = useState('all');
  const [rangeKey, setRangeKey] = useState('7d');
  const [slot, setSlot] = useState(null); // start of the tapped bar
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [retrying, setRetrying] = useState(false);
  const range = RANGES.find((r) => r.key === rangeKey);

  // Time range, then the search words (every word must match).
  const inRange = useMemo(() => {
    let list = logs || [];
    if (range.hours) {
      const cutoff = Date.now() - range.hours * 3600000;
      list = list.filter((log) => new Date(log.timestamp).getTime() >= cutoff);
    }
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) list = list.filter((log) => words.every((w) => log.message.toLowerCase().includes(w)));
    return list;
  }, [logs, query, range]);

  const byLevel = useMemo(
    () => (level === 'all' ? inRange : inRange.filter((log) => levelOf(log) === level.toUpperCase())),
    [inRange, level],
  );
  const slices = useMemo(() => sliceTime(byLevel, range.key, range.hours), [byLevel, range]);
  const picked = slices.find((s) => s.start === slot) || null;
  const within = (list) => (picked ? list.filter((log) => { const t = new Date(log.timestamp).getTime(); return t >= picked.start && t < picked.end; }) : list);
  const filtered = within(byLevel);
  const scoped = within(inRange);
  const counts = { all: scoped.length, error: 0, warning: 0, info: 0 };
  scoped.forEach((log) => { const k = levelOf(log).toLowerCase(); if (k !== 'all' && k in counts) counts[k] += 1; });

  const days = groupByDay(filtered);
  let room = limit;
  const shown = [];
  days.forEach((day) => {
    if (room <= 0) return;
    shown.push({ ...day, runs: day.runs.slice(0, room) });
    room -= day.runs.length;
  });
  const hidden = days.reduce((n, d) => n + d.runs.length, 0) - shown.reduce((n, d) => n + d.runs.length, 0);
  const entering = useEntering(filtered.length > 0);

  // Export what the filters are showing, not the whole buffer.
  const exportRows = filtered.map((log) => ({
    timestamp: log.timestamp,
    unix_timestamp: log.unix_timestamp ?? '',
    level: levelOf(log),
    message: log.message,
  }));

  const change = (setter) => (value) => { setter(value); setLimit(PAGE_SIZE); };
  const pickRange = (key) => { change(setRangeKey)(key); setSlot(null); };
  const clear = () => { setQuery(''); setLevel('all'); setSlot(null); setRangeKey('all'); };
  const retry = async () => { setRetrying(true); await onRetry?.(); setRetrying(false); };

  const failed = !!logs?.failed;
  const none = !logs || logs.length === 0;

  return (
    <Box sx={page(920)}>
      <PageHead title="Logs" action={(
        <ExportButton filename="house-weather-logs" columns={LOG_COLUMNS} rows={exportRows} disabled={exportRows.length === 0} sx={{ fontSize: '14px' }} />
      )}>
        {loading && none ? 'Getting the monitor’s diary…' : failed ? 'The monitor’s diary didn’t load.' : headline(counts.error, counts.warning, counts.all, picked ? `from ${picked.long}` : range.words)}
      </PageHead>

      <Box sx={{ ...panel, p: { xs: 1.25, sm: 2.5 }, mb: 2, ...enter(1) }}>
        <TextField
          fullWidth
          size="small"
          placeholder="Search logs..."
          value={query}
          onChange={(e) => change(setQuery)(e.target.value)}
          slotProps={{
            htmlInput: { 'aria-label': 'Search logs' },
            input: {
              startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 20, color: C.mute }} /></InputAdornment>,
              endAdornment: query ? (
                <InputAdornment position="end">
                  <ButtonBase onClick={() => change(setQuery)('')} aria-label="Clear search" sx={{ width: 44, height: 44, mr: -1.5, borderRadius: '50%', ...focusRing }}><Close sx={{ fontSize: 18 }} /></ButtonBase>
                </InputAdornment>
              ) : null,
              // under 16px, iOS zooms the page in when the field is focused
              sx: { fontSize: '16px', borderRadius: RADIUS.control, '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(0, 0, 0, 0.12)' } },
            },
          }}
        />

        <Box role="group" aria-label="Filter by level" sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: { xs: 0.75, sm: 1.5 }, mt: 1.5 }}>
          {LEVELS.map(({ key, label, color }) => {
            const on = level === key;
            return (
              <ButtonBase key={key} onClick={() => change(setLevel)(key)} aria-pressed={on} aria-label={label} aria-describedby={`log-count-${key}`}
                sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', minHeight: 64, p: { xs: 1, sm: 1.5 }, borderRadius: RADIUS.control, fontFamily: 'inherit', bgcolor: on ? color : C.page, color: on ? '#fff' : C.ink, transition: ease, '&:active': { transform: 'scale(0.96)' }, ...focusRing }}>
                <Box component="span" id={`log-count-${key}`} sx={{ ...TYPE.number, fontSize: { xs: 22, sm: 30 }, color: on ? '#fff' : counts[key] ? color : C.mute }}>
                  <Glide value={counts[key]} digits={0} />
                </Box>
                <Box component="span" sx={{ mt: 0.5, fontSize: { xs: 12, sm: 14 }, fontWeight: 600 }}>{label}</Box>
              </ButtonBase>
            );
          })}
        </Box>

        <Box role="group" aria-label="Filter by time" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1.5 }}>
          {RANGES.map(({ key, label }) => (
            <ButtonBase key={key} onClick={() => pickRange(key)} aria-pressed={rangeKey === key} sx={pill(rangeKey === key)}>{label}</ButtonBase>
          ))}
        </Box>

        {!none && (
          <Box sx={{ mt: 1.5 }}>
            <Activity slices={slices} selected={picked?.start ?? null} onSelect={change(setSlot)} />
          </Box>
        )}
      </Box>

      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 1, minHeight: 44 }}>
        <Typography role="status" sx={{ fontSize: 13, color: C.mute }}>
          Showing {filtered.length} of {logs?.length || 0} logs
        </Typography>
        {picked && (
          <ButtonBase onClick={() => setSlot(null)} sx={{ ...pill(true), gap: 0.75 }}>
            Only {picked.long}<Close aria-hidden="true" sx={{ fontSize: 16 }} />
          </ButtonBase>
        )}
      </Box>

      {loading && none ? (
        <Box aria-busy="true">
          {[0, 1, 2, 3].map((i) => <Box key={i} sx={{ ...panel, borderRadius: RADIUS.card, height: 68, mb: 1, animation: MOTION.pulse }} />)}
        </Box>
      ) : failed ? (
        <Message title="Couldn’t load the logs" action={onRetry && (
          <Button variant="contained" disableElevation onClick={retry} disabled={retrying} sx={{ mt: 2, textTransform: 'none', borderRadius: RADIUS.control }}>{retrying ? 'Trying…' : 'Try again'}</Button>
        )}>
          Check that you’re online. We also try again every minute.
        </Message>
      ) : none ? (
        <Message title="No logs yet">The monitor’s notes show up here once it has written some.</Message>
      ) : filtered.length === 0 ? (
        <Message title="No logs match your filters" action={(
          <Button onClick={clear} sx={{ mt: 2, textTransform: 'none', fontWeight: 600 }}>Clear filters</Button>
        )}>
          Try a wider time range, another level, or fewer search words.
        </Message>
      ) : (
        <Box key={`${level}-${rangeKey}-${slot}`}>
          {shown.map((day, d) => (
            <Box component="section" key={day.key} aria-label={dayName(day.key)} sx={entering || d < 3 ? enter(2 + d) : undefined}>
              <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5, mt: d ? 3 : 1, mb: 1.25 }}>
                <Typography component="h2" sx={{ ...TYPE.title, fontSize: 18, color: C.ink }}>{dayName(day.key)}</Typography>
                <Typography sx={{ fontSize: 13, color: C.mute }}>{day.count} {day.count === 1 ? 'entry' : 'entries'}</Typography>
              </Box>
              <Box component="ul" sx={{ m: 0, p: 0, position: 'relative', '&::before': { content: '""', position: 'absolute', left: 11, top: 8, bottom: 8, width: 2, bgcolor: 'rgba(28, 48, 40, 0.12)' } }}>
                {day.runs.map((run) => <LogEntry key={run.id} run={run} query={query} />)}
              </Box>
            </Box>
          ))}
          {hidden > 0 && (
            <Box sx={{ textAlign: 'center', mt: 2 }}>
              <ButtonBase onClick={() => setLimit((n) => n + PAGE_SIZE)} sx={pill(false)}>Show older entries</ButtonBase>
            </Box>
          )}
        </Box>
      )}
    </Box>
  );
};

export default Logs;
