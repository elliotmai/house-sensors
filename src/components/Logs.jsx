import React, { useState, useMemo } from 'react';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import TextField from '@mui/material/TextField';
import InputAdornment from '@mui/material/InputAdornment';
import ButtonBase from '@mui/material/ButtonBase';
import Info from '@mui/icons-material/Info';
import Warning from '@mui/icons-material/Warning';
import ErrorIcon from '@mui/icons-material/Error';
import Inbox from '@mui/icons-material/Inbox';
import SearchIcon from '@mui/icons-material/Search';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ExpandLess from '@mui/icons-material/ExpandLess';
import ContentCopy from '@mui/icons-material/ContentCopy';
import ExportButton from './ExportButton';
import { C } from '../config/theme.js';

const LOG_COLUMNS = [
  { key: 'timestamp', label: 'Timestamp' },
  { key: 'unix_timestamp', label: 'Unix Timestamp' },
  { key: 'level', label: 'Level' },
  { key: 'message', label: 'Message' },
];

const LEVELS = [
  { key: 'all', label: 'All' },
  { key: 'info', label: 'Info' },
  { key: 'warning', label: 'Warning' },
  { key: 'error', label: 'Error' },
];

const RANGES = [
  { key: '1h', label: 'Last hour', hours: 1 },
  { key: '6h', label: 'Last 6 hours', hours: 6 },
  { key: '24h', label: 'Last 24 hours', hours: 24 },
  { key: '7d', label: 'Last 7 days', hours: 24 * 7 },
  { key: 'all', label: 'All time', hours: null },
];

const levelOf = (log) => (log.level || 'INFO').toUpperCase();

const LEVEL_STYLE = {
  ERROR: { color: C.alert, Icon: ErrorIcon, word: 'Error' },
  WARNING: { color: C.warn, Icon: Warning, word: 'Warning' },
  INFO: { color: C.cool, Icon: Info, word: 'Info' },
};

const styleOf = (log) => LEVEL_STYLE[levelOf(log)] || LEVEL_STYLE.INFO;

const fmtShort = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const fmtFull = (ts) => new Date(ts).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' });

/** One line a person can paste into a message: time, level, text. */
const lineOf = (log) => `${new Date(log.timestamp).toISOString()} ${levelOf(log)} ${log.message}`;

const copyText = async (text) => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the textarea method (older iOS, insecure contexts).
  }
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(area);
  return ok;
};

/** Highlight the search words inside a message, without changing its text. */
const Highlighted = ({ text, query }) => {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'ig'));
  return (
    <>
      {parts.map((part, i) => (i % 2
        ? <Box component="mark" key={i} sx={{ bgcolor: '#d4ebe0', color: 'inherit', borderRadius: '2px', px: '1px' }}>{part}</Box>
        : <React.Fragment key={i}>{part}</React.Fragment>))}
    </>
  );
};

const LogItem = ({ log, query }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { color, Icon, word } = styleOf(log);
  const detailsId = `log-details-${log.unix_timestamp ?? log.timestamp}-${log.message.length}`;

  const onCopy = async () => {
    const ok = await copyText(lineOf(log));
    setCopied(ok);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Card sx={{ mb: 1, boxShadow: '0 1px 2px rgba(28, 48, 40, 0.05)', border: '1px solid rgba(28, 48, 40, 0.06)' }}>
      <ButtonBase
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={detailsId}
        sx={{ display: 'flex', width: '100%', textAlign: 'left', alignItems: 'flex-start', gap: 1.5, p: 1.5, minHeight: 44, boxSizing: 'border-box', '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: -2 } }}
      >
        <Box sx={{ width: 28, height: 28, borderRadius: '8px', bgcolor: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon aria-hidden="true" sx={{ fontSize: 16 }} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography component="span" sx={{ display: 'block', fontSize: 12, color: C.mute, mb: 0.25 }}>
            {fmtShort(log.timestamp)} · {word}
          </Typography>
          <Typography component="span" sx={{
            display: 'block', fontSize: 14, color: C.ink, lineHeight: 1.45, overflowWrap: 'anywhere',
            ...(open ? {} : { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }),
          }}>
            <Highlighted text={log.message} query={query} />
          </Typography>
        </Box>
        {open ? <ExpandLess aria-hidden="true" sx={{ color: C.mute, mt: 0.5 }} /> : <ExpandMore aria-hidden="true" sx={{ color: C.mute, mt: 0.5 }} />}
      </ButtonBase>
      {open && (
        <Box id={detailsId} sx={{ px: 1.5, pb: 1.5, pl: 6, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography sx={{ fontSize: 12, color: C.mute }}>{fmtFull(log.timestamp)}</Typography>
          <Typography sx={{ fontSize: 12, color: C.mute, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', overflowWrap: 'anywhere', fontVariantNumeric: 'tabular-nums slashed-zero' }}>
            {new Date(log.timestamp).toISOString()} · {levelOf(log)}
          </Typography>
          <Box>
            <ButtonBase onClick={onCopy} aria-label="Copy this log line"
              sx={{ minHeight: 44, px: 1.5, gap: 0.75, borderRadius: '10px', border: '1px solid rgba(0, 0, 0, 0.14)', fontSize: 13, fontWeight: 600, color: C.accent }}>
              <ContentCopy aria-hidden="true" sx={{ fontSize: 16 }} />
              {copied ? 'Copied' : 'Copy line'}
            </ButtonBase>
            <Typography role="status" sx={{ fontSize: 12, color: C.mute, mt: 0.5 }}>
              {copied ? 'The line is on your clipboard.' : ''}
            </Typography>
          </Box>
        </Box>
      )}
    </Card>
  );
};

const chipSx = (active) => ({
  minHeight: 44,
  px: 1.25,
  fontSize: 13,
  fontWeight: 600,
  borderRadius: '999px',
  bgcolor: active ? C.ink : '#ffffff',
  color: active ? '#ffffff' : C.ink,
  border: '1px solid rgba(0, 0, 0, 0.14)',
  '&:hover': { bgcolor: active ? C.ink : 'rgba(0, 0, 0, 0.04)' },
  '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: 2 },
});

const Logs = ({ logs }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState('7d');

  // Filter by level, time, then the search words (every word must match).
  const filteredLogs = useMemo(() => {
    if (!logs || logs.length === 0) return [];
    let filtered = [...logs];

    if (levelFilter !== 'all') {
      filtered = filtered.filter((log) => levelOf(log) === levelFilter.toUpperCase());
    }

    const range = RANGES.find((r) => r.key === timeFilter);
    if (range && range.hours) {
      const cutoff = Date.now() - range.hours * 60 * 60 * 1000;
      filtered = filtered.filter((log) => new Date(log.timestamp).getTime() >= cutoff);
    }

    const words = searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length) {
      filtered = filtered.filter((log) => {
        const text = log.message.toLowerCase();
        return words.every((w) => text.includes(w));
      });
    }
    return filtered;
  }, [logs, searchQuery, levelFilter, timeFilter]);

  // Export what the filters are showing, not the whole buffer.
  const exportRows = useMemo(() => filteredLogs.map((log) => ({
    timestamp: log.timestamp,
    unix_timestamp: log.unix_timestamp ?? '',
    level: levelOf(log),
    message: log.message,
  })), [filteredLogs]);

  if (!logs || logs.length === 0) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '50vh', color: C.mute }}>
        <Inbox sx={{ fontSize: 48, opacity: 0.3, mb: 1.5 }} />
        <Typography variant="body2">No logs available</Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2, maxWidth: '760px', mx: 'auto', boxSizing: 'border-box' }}>
      <Card sx={{ mb: 2, boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
        <CardContent sx={{ p: 1.5, '&:last-child': { pb: 1.5 } }}>
          <TextField
            fullWidth
            size="small"
            placeholder="Search logs..."
            aria-label="Search logs"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 20, color: C.mute }} />
                </InputAdornment>
              ),
              sx: {
                fontSize: '16px', // under 16px, iOS zooms the page in when the field is focused
                '& .MuiOutlinedInput-notchedOutline': { borderColor: 'rgba(0, 0, 0, 0.12)' },
              },
            }}
          />
        </CardContent>
      </Card>

      <Box role="group" aria-label="Filter by level" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.5 }}>
        {LEVELS.map(({ key, label }) => (
          <Chip key={key} label={label} clickable onClick={() => setLevelFilter(key)}
            aria-pressed={levelFilter === key} sx={chipSx(levelFilter === key)} />
        ))}
      </Box>

      <Box role="group" aria-label="Filter by time" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 2 }}>
        {RANGES.map(({ key, label }) => (
          <Chip key={key} label={label} clickable onClick={() => setTimeFilter(key)}
            aria-pressed={timeFilter === key} sx={chipSx(timeFilter === key)} />
        ))}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, mb: 1.5 }}>
        <Typography role="status" variant="caption" sx={{ color: C.mute, fontSize: '12px' }}>
          Showing {filteredLogs.length} of {logs.length} logs
        </Typography>
        <ExportButton
          filename="house-weather-logs"
          columns={LOG_COLUMNS}
          rows={exportRows}
          disabled={exportRows.length === 0}
        />
      </Box>

      {filteredLogs.length > 0 ? (
        filteredLogs.map((log, index) => (
          <LogItem key={`${log.unix_timestamp ?? ''}-${index}`} log={log} query={searchQuery} />
        ))
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '30vh', color: C.mute }}>
          <SearchIcon sx={{ fontSize: 48, opacity: 0.3, mb: 1.5 }} />
          <Typography variant="body2">No logs match your filters</Typography>
          <Typography variant="caption" sx={{ mt: 0.5 }}>Try a wider time range, another level, or fewer search words.</Typography>
        </Box>
      )}
    </Box>
  );
};

export default Logs;
