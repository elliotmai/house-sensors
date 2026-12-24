import React, { useState } from 'react';
import { Box, ButtonBase, Collapse, Typography } from '@mui/material';
import ErrorIcon from '@mui/icons-material/Error';
import Warning from '@mui/icons-material/Warning';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ContentCopy from '@mui/icons-material/ContentCopy';
import Check from '@mui/icons-material/Check';
import { ease, focusRing, panel } from './pageParts.jsx';
import { clock, fmtFull, levelOf, lineOf, splitMessage } from './logsData.js';
import { C, MOTION, RADIUS } from '../config/theme.js';

export const LEVEL_STYLE = {
  ERROR: { color: C.alert, tint: '#FCEDEC', Icon: ErrorIcon, word: 'Error' },
  WARNING: { color: C.warn, tint: C.warmTint, Icon: Warning, word: 'Warning' },
  INFO: { color: C.cool, tint: C.surface, Icon: null, word: 'Info' },
};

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
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return <>{text}</>;
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return (
    <>
      {text.split(new RegExp(`(${escaped})`, 'ig')).map((part, i) => (i % 2
        ? <Box component="mark" key={i} sx={{ bgcolor: '#c6e6d7', color: 'inherit', borderRadius: '3px', px: '1px' }}>{part}</Box>
        : <React.Fragment key={i}>{part}</React.Fragment>))}
    </>
  );
};

/** One entry on the timeline; `run` holds every back-to-back repeat of its message. */
const LogEntry = ({ run, query }) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(null); // null | true | false
  const log = run.items[0];
  const many = run.items.length > 1;
  const level = levelOf(log);
  const { color, tint, Icon, word } = LEVEL_STYLE[level] || LEVEL_STYLE.INFO;
  const loud = !!Icon;
  const [title, detail] = splitMessage(log.message);
  const detailsId = `log-${run.id}`;

  const onCopy = async () => {
    setCopied(await copyText(run.items.map(lineOf).join('\n')));
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <Box component="li" sx={{ position: 'relative', pl: { xs: 4, sm: 5 }, mb: 1, listStyle: 'none' }}>
      <Box aria-hidden="true" sx={{ position: 'absolute', left: 0, top: loud ? 14 : 20, width: 24, height: loud ? 24 : 12, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {loud
          ? <Box sx={{ width: 24, height: 24, borderRadius: '50%', bgcolor: color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 4px ${C.page}` }}><Icon sx={{ fontSize: 14 }} /></Box>
          : <Box sx={{ width: 10, height: 10, borderRadius: '50%', border: `2px solid ${color}`, bgcolor: C.surface, boxShadow: `0 0 0 4px ${C.page}` }} />}
      </Box>
      <Box sx={{ ...panel, borderRadius: RADIUS.card, overflow: 'hidden', bgcolor: tint, borderLeft: loud ? `4px solid ${color}` : '4px solid transparent', transition: ease, '@media (hover: hover)': { '&:hover': { transform: 'translateX(3px)' } } }}>
        <ButtonBase
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls={detailsId}
          sx={{ display: 'flex', width: '100%', textAlign: 'left', alignItems: 'center', gap: 1.5, px: 1.5, py: 1.25, minHeight: 52, fontFamily: 'inherit', ...focusRing, '&.Mui-focusVisible': { outline: `2px solid ${C.accent}`, outlineOffset: -3 } }}
        >
          <Box component="span" sx={{ flex: 1, minWidth: 0, display: 'block' }}>
            <Box component="span" sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, fontSize: 12.5, color: C.mute, fontVariantNumeric: 'tabular-nums' }}>
              {loud && <Box component="span" sx={{ fontWeight: 700, color }}>{word}</Box>}
              <span>{many ? `${clock(run.items[run.items.length - 1].timestamp)} to ${clock(log.timestamp)}` : clock(log.timestamp)}</span>
              {!loud && <span>{word}</span>}
              {many && <Box component="span" sx={{ px: 1, borderRadius: RADIUS.pill, bgcolor: loud ? '#fff' : C.accentSoft, color: C.ink, fontWeight: 700 }}>{run.items.length} times</Box>}
            </Box>
            <Box component="span" sx={{ display: 'block', mt: 0.25, fontSize: 15, lineHeight: 1.4, fontWeight: loud ? 600 : 500, color: C.ink, overflowWrap: 'anywhere' }}>
              <Highlighted text={title} query={query} />
            </Box>
            {detail && (
              <Box component="span" sx={{ mt: 0.25, fontSize: 13.5, lineHeight: 1.45, color: C.inkSoft, overflowWrap: 'anywhere', ...(open ? { display: 'block' } : { display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }) }}>
                <Highlighted text={detail} query={query} />
              </Box>
            )}
          </Box>
          <ExpandMore aria-hidden="true" sx={{ color: C.mute, flex: 'none', transform: open ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />
        </ButtonBase>
        <Collapse in={open} unmountOnExit>
          <Box id={detailsId} sx={{ px: 1.5, pb: 1.5 }}>
            <Box sx={{ borderTop: `1px solid ${C.line}`, pt: 1.25 }}>
              {many ? (
                <>
                  <Typography sx={{ fontSize: 13, color: C.mute, mb: 1 }}>Every time it happened</Typography>
                  <Box component="ul" tabIndex={0} aria-label="Every time it happened" sx={{ m: 0, p: 0, mb: 1.25, maxHeight: 180, overflowY: 'auto', display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                    {run.items.map((item, i) => (
                      <Box component="li" key={i} sx={{ listStyle: 'none', px: 1, py: 0.5, borderRadius: RADIUS.control, bgcolor: 'rgba(28, 48, 40, 0.06)', fontSize: 13, fontVariantNumeric: 'tabular-nums' }}>{clock(item.timestamp)}</Box>
                    ))}
                  </Box>
                </>
              ) : (
                <>
                  <Typography sx={{ fontSize: 13, color: C.ink }}>{fmtFull(log.timestamp)}</Typography>
                  <Typography sx={{ mb: 1.25, fontSize: 12, color: C.mute, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', overflowWrap: 'anywhere' }}>
                    {new Date(log.timestamp).toISOString()} · {level}
                  </Typography>
                </>
              )}
              <ButtonBase onClick={onCopy}
                sx={{ minHeight: 44, px: 1.75, gap: 0.75, borderRadius: RADIUS.control, border: '1px solid rgba(0, 0, 0, 0.14)', bgcolor: '#fff', fontFamily: 'inherit', fontSize: 14, fontWeight: 600, color: C.accent, transition: ease, '&:active': { transform: 'scale(0.96)' }, ...focusRing }}>
                {copied ? <Check aria-hidden="true" sx={{ fontSize: 17 }} /> : <ContentCopy aria-hidden="true" sx={{ fontSize: 17 }} />}
                {copied ? 'Copied' : many ? `Copy all ${run.items.length} lines` : 'Copy line'}
              </ButtonBase>
              <Typography role="status" sx={{ fontSize: 12, color: C.mute, mt: 0.5 }}>
                {copied === true && 'It’s on your clipboard.'}
                {copied === false && 'Copying didn’t work here.'}
              </Typography>
            </Box>
          </Box>
        </Collapse>
      </Box>
    </Box>
  );
};

export default LogEntry;
