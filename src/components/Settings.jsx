import React, { useState, useEffect, useRef } from 'react';
import { HIVE_SIGN_IN_URL, ownerSignIn } from '../config/hive';
import ComfortRanges from './ComfortRanges';
import {
  Box, ButtonBase, Typography, Button, Alert, Snackbar, Collapse, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
} from '@mui/material';
import Check from '@mui/icons-material/Check';
import ExpandMore from '@mui/icons-material/ExpandMore';
import LockOutlined from '@mui/icons-material/LockOutlined';
import SensorSettingsCard from './SensorSettingsCard';
import { PageHead, ease, page, panel, pill } from './pageParts.jsx';
import { enter, useEntering } from './motion.js';
import Save from '@mui/icons-material/Save';
import Refresh from '@mui/icons-material/Refresh';
import RestartAlt from '@mui/icons-material/RestartAlt';
import UsbOff from '@mui/icons-material/UsbOff';
import ExportButton from './ExportButton';
import { CONFIG } from '../config/config';
import {
  updateSensorConfig,
  logSensorEvent,
  requestPiRestart,
  fetchRestartStatus,
  requestSdrReset,
  fetchSdrResetStatus,
} from '../services/api';
import { C, MOTION, RADIUS, SHADOW, TYPE } from '../config/theme.js';

const SENSOR_CONFIG_COLUMNS = [
  { key: 'sensor_id', label: 'Sensor ID' },
  { key: 'display_name', label: 'Display Name' },
  { key: 'location', label: 'Location' },
  { key: 'color', label: 'Color' },
  { key: 'enabled', label: 'Enabled' },
  { key: 'status', label: 'Status' },
  { key: 'last_seen', label: 'Last Seen' },
];

const fmtTime = (unixSec) =>
  new Date(unixSec * 1000).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });

/** Is the Pi still writing readings? `lastReadingSec` is its newest heartbeat. */
const piIsWriting = (lastReadingSec) =>
  !!lastReadingSec && (Date.now() / 1000 - lastReadingSec) / 60 <= CONFIG.PI_SILENT_AFTER_MINS;

/**
 * What an unacknowledged command means — which is not one thing.
 *
 * "Nobody picked this up" used to be reported as "the monitor isn't looping",
 * but the heartbeat can say otherwise: if readings are still arriving, the loop
 * IS running and it's the command read that's failing (the Pi logs that now).
 * Those need different fixes, so don't state the one we haven't checked.
 */
const neverPickedUp = (requested, waitedMins, lastReadingSec) => {
  const mins = Math.round(waitedMins);
  if (piIsWriting(lastReadingSec)) {
    return {
      text: `${requested} — never picked up (${mins} min ago), but readings are still arriving, so the monitor is running. It's the command read that's failing — check Logs.`,
      severity: 'warning',
    };
  }
  const silence = lastReadingSec
    ? `no readings since ${fmtTime(lastReadingSec)}`
    : 'no readings at all';
  return {
    text: `${requested} — never picked up (${mins} min ago), and ${silence}. The monitor isn't running: check the Pi's power and internet.`,
    severity: 'warning',
  };
};

/**
 * Plain-language state of the last restart request.
 *
 * The awkward case is a request the monitor restarted out from under: it only
 * honors requests newer than its own start, so anything older is dropped — and
 * that used to leave the node reading 'requested' forever, which looked exactly
 * like a monitor that had died. The Pi now marks those superseded.
 */
const describeRestart = (cmd, lastReadingSec) => {
  if (!cmd || !cmd.requested_at) return null;
  const requested = `Requested ${fmtTime(cmd.requested_at)}`;
  if (cmd.completed_at && cmd.completed_at >= cmd.requested_at) {
    return { text: `${requested} — monitor restarted ${fmtTime(cmd.completed_at)}.`, severity: 'success' };
  }
  if (cmd.status === 'superseded' && cmd.handled_at >= cmd.requested_at) {
    return {
      text: `${requested} — the monitor had already restarted by ${fmtTime(cmd.handled_at)}, so this request was dropped. Nothing is pending.`,
      severity: 'info',
    };
  }
  if (cmd.handled_at && cmd.handled_at >= cmd.requested_at) {
    return { text: `${requested} — picked up by the Pi ${fmtTime(cmd.handled_at)}, restarting.`, severity: 'info' };
  }
  const waitedMins = (Date.now() / 1000 - cmd.requested_at) / 60;
  if (waitedMins > 12) return neverPickedUp(requested, waitedMins, lastReadingSec);
  return { text: `${requested} — waiting for the Pi to pick it up (checks once a cycle).`, severity: 'info' };
};

/**
 * Plain-language state of the last USB reset. The Pi reports which step in the
 * ladder worked, so this can say what actually fixed things rather than just
 * "done" — and, when nothing did, that the dongle really does need hands on it.
 */
const describeSdrReset = (cmd, lastReadingSec) => {
  if (!cmd || !cmd.requested_at) return null;
  const requested = `Requested ${fmtTime(cmd.requested_at)}`;
  const done = cmd.completed_at && cmd.completed_at >= cmd.requested_at;
  if (done) {
    return {
      text: `${requested} — ${cmd.summary || 'finished'}`,
      severity: cmd.status === 'completed' ? 'success' : 'error',
    };
  }
  if (cmd.handled_at && cmd.handled_at >= cmd.requested_at) {
    // The ladder takes a few minutes at most. Much longer than that and the
    // monitor died partway through, which is worth saying rather than leaving
    // "working on it" on screen indefinitely.
    const runningMins = (Date.now() / 1000 - cmd.handled_at) / 60;
    if (runningMins > 20) {
      return {
        text: `${requested} — the Pi started the reset but never reported back, so it stopped partway through. Try again.`,
        severity: 'warning',
      };
    }
    return { text: `${requested} — the Pi is working through the reset steps.`, severity: 'info' };
  }
  const waitedMins = (Date.now() / 1000 - cmd.requested_at) / 60;
  if (waitedMins > 12) return neverPickedUp(requested, waitedMins, lastReadingSec);
  return { text: `${requested} — waiting for the Pi to pick it up (checks once a cycle).`, severity: 'info' };
};

const same = (field, a, b) => (field === 'enabled' ? (a !== false) === (b !== false) : (a ?? '') === (b ?? ''));

const actionSx = (color, soft) => ({
  minHeight: 44, px: 2, borderRadius: RADIUS.control, borderColor: color, color, textTransform: 'none', fontWeight: 600,
  '&:hover': { borderColor: color, bgcolor: soft }, '&:active': { transform: 'scale(0.97)' },
});

/** How far a command has got: sent, picked up by the Pi, finished. */
const Steps = ({ cmd, status }) => {
  if (!cmd?.requested_at || !status || cmd.status === 'superseded' || status.severity === 'warning' || status.severity === 'error') return null;
  const after = (t) => !!t && t >= cmd.requested_at;
  const done = [true, after(cmd.handled_at) || after(cmd.completed_at), after(cmd.completed_at)];
  return (
    <Box component="ol" aria-label="Progress" sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 0.75, listStyle: 'none', m: 0, mt: 1.5, p: 0 }}>
      {['Sent', 'Picked up', 'Finished'].map((label, i) => (
        <Box component="li" key={label} sx={{ fontSize: 12, fontWeight: done[i] ? 700 : 400, color: done[i] ? C.ok : C.mute }}>
          <Box aria-hidden="true" sx={{ height: 6, mb: 0.5, borderRadius: 3, bgcolor: done[i] ? C.ok : '#E3E7E5', transition: ease, animation: !done[i] && done[i - 1] ? MOTION.pulse : 'none' }} />
          {label}{done[i] ? ' ✓' : ''}
        </Box>
      ))}
    </Box>
  );
};

const SectionTitle = ({ id, children, action }) => (
  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mt: 4, mb: 1.5, scrollMarginTop: 72 }} id={id}>
    <Typography component="h2" sx={{ ...TYPE.title, fontSize: 22, color: C.ink }}>{children}</Typography>
    {action}
  </Box>
);

const SECTIONS = [['sensors', 'Sensors'], ['comfort', 'Comfort'], ['device', 'Device']];

const Settings = ({ sensorConfig, latest, onRefresh }) => {
  const [edits, setEdits] = useState({}); // only what differs from what is saved
  const [justSaved, setJustSaved] = useState({}); // shown until the fresh config arrives
  const [saveState, setSaveState] = useState(null); // { kind: 'saved' | 'refused', text, ids }
  const [showOff, setShowOff] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [ownerOk, setOwnerOk] = useState(false);
  useEffect(() => { ownerSignIn().then((st) => setOwnerOk(st === 'owner')); }, []);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
  const [saving, setSaving] = useState(false);
  const [restartOpen, setRestartOpen] = useState(false);
  const [restartCmd, setRestartCmd] = useState(null);
  const restartPoll = useRef(null);
  const [sdrOpen, setSdrOpen] = useState(false);
  const [sdrCmd, setSdrCmd] = useState(null);
  const sdrPoll = useRef(null);

  // Show the outcome of the last restart request (if any) on open, and never
  // leave the follow-up poll running after this tab goes away.
  useEffect(() => {
    let cancelled = false;
    fetchRestartStatus().then(cmd => { if (!cancelled) setRestartCmd(cmd); });
    fetchSdrResetStatus().then(cmd => { if (!cancelled) setSdrCmd(cmd); });
    return () => {
      cancelled = true;
      if (restartPoll.current) clearInterval(restartPoll.current);
      if (sdrPoll.current) clearInterval(sdrPoll.current);
    };
  }, []);

  // A fresh config (every minute) replaces what was saved, never what is still being edited.
  useEffect(() => { setJustSaved({}); }, [sensorConfig]);

  const base = {};
  Object.entries(sensorConfig || {}).forEach(([id, cfg]) => { base[id] = { ...cfg, ...justSaved[id] }; });
  const settings = {};
  Object.entries(base).forEach(([id, cfg]) => { settings[id] = { ...cfg, ...edits[id] }; });
  const changedIds = Object.keys(edits).filter((id) => base[id]
    && Object.entries(edits[id]).some(([f, v]) => !same(f, v, base[id][f])));
  const hasChanges = changedIds.length > 0;

  const handleSensorChange = (sensorKey, field, value) => {
    setSaveState(null);
    setEdits((prev) => {
      const next = { ...prev, [sensorKey]: { ...prev[sensorKey], [field]: value } };
      if (same(field, value, base[sensorKey]?.[field])) delete next[sensorKey][field];
      if (!Object.keys(next[sensorKey]).length) delete next[sensorKey];
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setSaveState(null);
    try {
      // Update each sensor's configuration in the house database. A refusal
      // comes back as `false`, so look at every answer.
      const results = await Promise.all(Object.entries(settings).map(async ([sensorId, config]) =>
        [sensorId, await updateSensorConfig(sensorId, config)]
      ));
      const failed = results.filter(([, ok]) => !ok).map(([id]) => id);

      // Diff against the last-saved config to record what changed as a sensor
      // event (rename / move / enable / disable) — the audit trail.
      const events = [];
      Object.entries(settings).forEach(([id, cfg]) => {
        if (failed.includes(id)) return;
        const orig = base[id] || {};
        const oldName = orig.displayName || id;
        const newName = cfg.displayName || id;
        if (newName !== oldName) events.push([id, 'renamed', { from: oldName, to: newName }]);

        const oldLoc = orig.location || '';
        const newLoc = cfg.location || '';
        if (newLoc !== oldLoc) events.push([id, 'moved', { from: oldLoc || '—', to: newLoc || '—' }]);

        const oldEnabled = orig.enabled !== false;
        const newEnabled = cfg.enabled !== false;
        if (newEnabled !== oldEnabled) events.push([id, newEnabled ? 'enabled' : 'disabled', {}]);
      });

      // Record the change events (best-effort; don't fail the save on these)
      await Promise.all(events.map(([id, ev, extra]) => logSensorEvent(id, ev, extra)));

      const stored = changedIds.filter((id) => !failed.includes(id));
      setJustSaved(Object.fromEntries(stored.map((id) => [id, edits[id]])));
      setEdits((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => failed.includes(id))));
      if (failed.length) {
        const why = ownerOk ? 'Check that you’re online and try again.' : 'Only a signed-in household owner can change settings.';
        setSaveState({ kind: 'refused', ids: [], text: `${stored.length ? 'Some changes were not saved' : 'Not saved'}. ${why}` });
      } else {
        setSaveState({
          kind: 'saved',
          ids: stored,
          text: events.length ? `Saved · logged ${events.length} change${events.length !== 1 ? 's' : ''}` : 'Settings saved.',
        });
      }

      // Refresh data to get updated sensor config
      if (onRefresh && stored.length) {
        await onRefresh();
      }
    } catch (error) {
      setSaveState({ kind: 'refused', ids: [], text: 'Error saving settings: ' + error.message });
    } finally {
      setSaving(false);
    }
  };

  const discard = () => { setEdits({}); setSaveState(null); };

  const handleRestart = async () => {
    setRestartOpen(false);
    const ok = await requestPiRestart();
    setSnackbar({
      open: true,
      message: ok
        ? 'Restart requested — watch below to see whether the Pi picks it up.'
        : 'Failed to send restart request.',
      severity: ok ? 'info' : 'error',
    });
    if (!ok) return;

    // Follow the request through instead of assuming it landed: the Pi only
    // checks once per ~5-min cycle, so poll for a couple of cycles and stop.
    setRestartCmd(await fetchRestartStatus());
    const started = Date.now();
    if (restartPoll.current) clearInterval(restartPoll.current);
    restartPoll.current = setInterval(async () => {
      const cmd = await fetchRestartStatus();
      setRestartCmd(cmd);
      const done = cmd?.completed_at && cmd.completed_at >= cmd.requested_at;
      if (done || Date.now() - started > 12 * 60 * 1000) {
        clearInterval(restartPoll.current);
        restartPoll.current = null;
      }
    }, 15000);
  };

  const handleSdrReset = async () => {
    setSdrOpen(false);
    const ok = await requestSdrReset();
    setSnackbar({
      open: true,
      message: ok
        ? 'USB reset requested — the Pi will work through the reset steps and report back below.'
        : 'Failed to send the USB reset request.',
      severity: ok ? 'info' : 'error',
    });
    if (!ok) return;

    // The ladder itself takes a couple of minutes on top of the Pi's ~5-min
    // command check, so poll a little longer than the restart flow does.
    setSdrCmd(await fetchSdrResetStatus());
    const started = Date.now();
    if (sdrPoll.current) clearInterval(sdrPoll.current);
    sdrPoll.current = setInterval(async () => {
      const cmd = await fetchSdrResetStatus();
      setSdrCmd(cmd);
      const done = cmd?.completed_at && cmd.completed_at >= cmd.requested_at;
      if (done || Date.now() - started > 15 * 60 * 1000) {
        clearInterval(sdrPoll.current);
        sdrPoll.current = null;
      }
    }, 15000);
  };

  const handleRefresh = async () => {
    if (onRefresh) {
      setRefreshing(true);
      await onRefresh();
      setRefreshing(false);
      setSnackbar({
        open: true,
        message: 'Data refreshed.',
        severity: 'info'
      });
    }
  };

  // The heartbeat is what separates "the monitor is gone" from "the monitor is
  // fine and the command read is failing", so both messages get to see it.
  const lastReadingSec = latest?.unix_timestamp || null;
  const restartStatus = describeRestart(restartCmd, lastReadingSec);
  const sdrStatus = describeSdrReset(sdrCmd, lastReadingSec);
  const sensorEntries = Object.entries(settings);
  // Exports what's on screen, so it includes edits that haven't been saved yet.
  const sensorConfigRows = sensorEntries.map(([sensorId, config]) => ({
    sensor_id: sensorId,
    display_name: config.displayName || sensorId,
    location: config.location || '',
    color: config.color || '',
    enabled: config.enabled !== false,
    status: config.status || '',
    last_seen: config.lastSeen ? new Date(config.lastSeen * 1000).toISOString() : '',
  }));
  // Grouped by what is saved, so a card stays put while its switch is being changed.
  const onIds = Object.keys(base).filter((id) => base[id].enabled !== false);
  const offIds = Object.keys(base).filter((id) => base[id].enabled === false);
  const offOpen = showOff || onIds.length === 0;
  const barActive = hasChanges || saving || !!saveState;
  const entering = useEntering(sensorEntries.length > 0);

  const card = (id, i) => (
    <Box key={id} sx={{ minWidth: 0, ...(entering ? enter(2 + i) : {}) }}>
      <SensorSettingsCard
        id={id}
        sensor={settings[id]}
        savedOn={base[id].enabled !== false}
        reading={latest?.[id]}
        changed={changedIds.includes(id)}
        justSaved={saveState?.kind === 'saved' && saveState.ids.includes(id)}
        disabled={saving}
        onChange={(field, value) => handleSensorChange(id, field, value)}
      />
    </Box>
  );
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: 1.5, alignItems: 'start' };

  return (
    <Box sx={page(980)}>
      <PageHead title="Settings" action={(
        <Button variant="outlined" startIcon={<Refresh sx={{ animation: refreshing ? 'hs-turn 1s linear infinite' : 'none' }} />} onClick={handleRefresh} disabled={refreshing} sx={actionSx(C.accent, C.accentSoft)}>
          Refresh Data
        </Button>
      )}>
        {sensorEntries.length ? `${onIds.length} ${onIds.length === 1 ? 'sensor' : 'sensors'} on, ${offIds.length} turned off.` : 'Sensors, comfort ranges and the monitor.'}
      </PageHead>

      <OwnerNotice />

      <Box component="nav" aria-label="Settings sections" sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, ...enter(1) }}>
        {SECTIONS.map(([id, label]) => (
          <ButtonBase key={id} sx={pill(false)} onClick={() => document.getElementById(`settings-${id}`)?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
            {label}
          </ButtonBase>
        ))}
      </Box>

      <SectionTitle id="settings-sensors" action={(
        <ExportButton filename="house-weather-sensors" columns={SENSOR_CONFIG_COLUMNS} rows={sensorConfigRows} disabled={sensorConfigRows.length === 0} sx={{ fontSize: '14px' }} />
      )}>
        Sensors
      </SectionTitle>

      {sensorEntries.length === 0 ? (
        <Box sx={{ ...panel, p: 3, textAlign: 'center' }}>
          <Typography sx={{ fontSize: 15, color: C.mute }}>No sensors yet. A sensor appears here after its first reading.</Typography>
        </Box>
      ) : (
        <>
          <Box sx={grid}>{onIds.map(card)}</Box>
          {offIds.length > 0 && (
            <>
              <ButtonBase onClick={() => setShowOff((v) => !v)} aria-expanded={offOpen} sx={{ ...pill(false), mt: 2, mb: 1.5, gap: 0.5 }}>
                Turned-off sensors ({offIds.length})
                <ExpandMore aria-hidden="true" sx={{ transform: offOpen ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />
              </ButtonBase>
              <Collapse in={offOpen} unmountOnExit>
                <Box sx={{ ...grid, p: '2px' }}>{offIds.map(card)}</Box>
              </Collapse>
            </>
          )}
        </>
      )}

      <Box id="settings-comfort" sx={{ scrollMarginTop: 72, mt: 4 }}>
        <ComfortRanges sensorConfig={sensorConfig} canEdit={ownerOk} onRefresh={onRefresh} />
      </Box>

      <SectionTitle id="settings-device">Device</SectionTitle>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 1.5 }}>
        <Box sx={{ ...panel, p: 2.5 }}>
          <Typography component="h3" sx={{ ...TYPE.title, fontSize: 17, mb: 0.75 }}>Monitor</Typography>
          <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: C.mute, mb: 2 }}>
            Remotely restart the monitor on the Pi (e.g. if the receiver seems stuck).
            Takes effect within a few minutes — only while the Pi is online.
          </Typography>
          <Button variant="outlined" startIcon={<RestartAlt />} onClick={() => setRestartOpen(true)} sx={actionSx(C.warn, C.warnSoft)}>
            Restart Monitor
          </Button>
          <Steps cmd={restartCmd} status={restartStatus} />
          {restartStatus && <Alert severity={restartStatus.severity} sx={{ mt: 1.5, fontSize: 13, borderRadius: RADIUS.control }}>{restartStatus.text}</Alert>}
        </Box>
        <Box sx={{ ...panel, p: 2.5 }}>
          <Typography component="h3" sx={{ ...TYPE.title, fontSize: 17, mb: 0.75 }}>Receiver</Typography>
          <Typography sx={{ fontSize: 14, lineHeight: 1.5, color: C.mute, mb: 2 }}>
            If no sensor is reporting and a restart doesn't help, reset the receiver itself.
            This is the software version of unplugging and replugging the USB dongle — which a
            restart, and even a reboot, can't do because the Pi keeps its USB ports powered.
          </Typography>
          <Button variant="outlined" startIcon={<UsbOff />} onClick={() => setSdrOpen(true)} sx={actionSx(C.alert, C.alertSoft)}>
            Reset Receiver (USB)
          </Button>
          <Steps cmd={sdrCmd} status={sdrStatus} />
          {sdrStatus && <Alert severity={sdrStatus.severity} sx={{ mt: 1.5, fontSize: 13, borderRadius: RADIUS.control }}>{sdrStatus.text}</Alert>}
        </Box>
      </Box>

      {/* The save bar: stays in reach while there is something to say. */}
      <Box sx={{
        ...panel, mt: 3, p: 1.5, zIndex: 10, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5,
        position: barActive ? 'sticky' : 'static', bottom: 72, '@media (min-width:1024px)': { bottom: 16 },
        boxShadow: barActive ? SHADOW.lift : SHADOW.rest, transition: ease,
        bgcolor: saveState?.kind === 'refused' ? '#FCEDEC' : saveState?.kind === 'saved' ? '#E2F1EC' : C.surface,
      }}>
        <Typography role="status" sx={{ flex: '1 1 200px', minWidth: 0, fontSize: 14, lineHeight: 1.45, fontWeight: barActive ? 700 : 400, color: saveState?.kind === 'refused' ? C.alert : saveState?.kind === 'saved' ? C.ok : hasChanges ? C.warn : C.mute }}>
          {saving ? 'Saving your changes…'
            : saveState ? saveState.text
              : hasChanges ? `${changedIds.length} ${changedIds.length === 1 ? 'sensor has' : 'sensors have'} unsaved changes.`
                : 'No changes to save. Changes apply right after you save.'}
        </Typography>
        {hasChanges && !saving && (
          <Button onClick={discard} sx={{ minHeight: 44, textTransform: 'none', fontWeight: 600, color: C.ink }}>Discard</Button>
        )}
        <Button variant="contained" disableElevation onClick={handleSave} disabled={!hasChanges || saving}
          startIcon={saving ? <CircularProgress size={16} color="inherit" /> : saveState?.kind === 'saved' ? <Check /> : <Save />}
          sx={{ minHeight: 44, px: 2.5, borderRadius: RADIUS.control, bgcolor: C.accent, textTransform: 'none', fontWeight: 700, '&:hover': { bgcolor: C.accentHover }, '&:active': { transform: 'scale(0.97)' }, '&.Mui-disabled': { bgcolor: '#E3E7E5', color: C.mute } }}>
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      </Box>

      {[
        { open: restartOpen, setOpen: setRestartOpen, title: 'Restart the monitor?', go: handleRestart, word: 'Restart', color: C.warn,
          text: 'The Pi will stop and restart its monitor service within a few minutes. Data collection pauses briefly during the restart. This only works while the Pi is online.' },
        { open: sdrOpen, setOpen: setSdrOpen, title: 'Reset the receiver?', go: handleSdrReset, word: 'Reset', color: C.alert,
          text: 'The Pi will try increasingly forceful ways to revive the USB dongle — a port reset first, then a full reconnect, and finally cutting power to the port — stopping as soon as the receiver starts hearing sensors again. It reports which step worked. Readings pause for a few minutes, and this only works while the Pi is online.' },
      ].map((d) => (
        <Dialog key={d.word} open={d.open} onClose={() => d.setOpen(false)} PaperProps={{ sx: { borderRadius: RADIUS.panel } }}>
          <DialogTitle sx={{ ...TYPE.title, fontSize: 19 }}>{d.title}</DialogTitle>
          <DialogContent>
            <DialogContentText sx={{ fontSize: 14 }}>{d.text}</DialogContentText>
          </DialogContent>
          <DialogActions sx={{ px: 2, pb: 2 }}>
            <Button onClick={() => d.setOpen(false)} sx={{ textTransform: 'none', color: C.mute }}>Cancel</Button>
            <Button onClick={d.go} sx={{ textTransform: 'none', fontWeight: 700, color: d.color }}>{d.word}</Button>
          </DialogActions>
        </Dialog>
      ))}

      {/* Snackbar for notifications */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 80 } }}
      >
        <Alert
          onClose={() => setSnackbar({ ...snackbar, open: false })}
          severity={snackbar.severity}
          sx={{ width: '100%' }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

/** Changing settings takes an owner signed in through Hive; say so when that isn't you. */
function OwnerNotice() {
  const [status, setStatus] = useState(null);
  useEffect(() => { ownerSignIn().then(setStatus); }, []);
  if (!status || status === 'owner') return null;
  const text = {
    'signed-out': <>To change settings, sign in to <Box component="a" href={HIVE_SIGN_IN_URL} sx={{ display: 'inline-flex', alignItems: 'center', minWidth: 44, minHeight: 44, justifyContent: 'center', color: 'inherit', fontWeight: 700 }}>Hive</Box> first, then come back.</>,
    'not-owner': 'Your Hive account can look but not change settings. Ask the household to add you.',
    unavailable: 'Changing settings isn’t available right now. Looking still works.',
  }[status];
  return <Alert severity="info" icon={<LockOutlined />} sx={{ mb: 2, alignItems: 'center', borderRadius: RADIUS.card, bgcolor: C.coolTint, color: C.ink, '& .MuiAlert-icon': { color: C.cool } }}>{text}</Alert>;
}

export default Settings;
