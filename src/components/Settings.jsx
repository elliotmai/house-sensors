import React, { useState, useEffect, useRef } from 'react';
import { HIVE_SIGN_IN_URL, ownerSignIn } from '../config/hive';
import ComfortRanges from './ComfortRanges';
import {
  Box, Typography, Button, Alert, Snackbar, Collapse, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
} from '@mui/material';
import Refresh from '@mui/icons-material/Refresh';
import ExpandMore from '@mui/icons-material/ExpandMore';
import ExportButton from './ExportButton';
import SensorEditor from './SensorEditor';
import SaveBar from './SaveBar';
import DeviceControls from './DeviceControls';
import { describeRestart, describeSdrReset } from './deviceStatus.js';
import {
  updateSensorConfig, logSensorEvent, requestPiRestart, fetchRestartStatus,
  requestSdrReset, fetchSdrResetStatus,
} from '../services/api';
import { C, MOTION, RADIUS } from '../config/theme.js';
import { Page, PageTitle, Panel } from './pieces.jsx';

const SENSOR_CONFIG_COLUMNS = [
  { key: 'sensor_id', label: 'Sensor ID' },
  { key: 'display_name', label: 'Display Name' },
  { key: 'location', label: 'Location' },
  { key: 'color', label: 'Color' },
  { key: 'enabled', label: 'Enabled' },
  { key: 'status', label: 'Status' },
  { key: 'last_seen', label: 'Last Seen' },
];

/** What a field reads as before anyone edits it, to tell a real change from a typed-and-undone one. */
const savedValue = (id, cfg, field) => {
  if (field === 'enabled') return cfg?.enabled !== false;
  if (field === 'displayName') return cfg?.displayName || id;
  if (field === 'color') return cfg?.color || C.accent;
  return cfg?.[field] || '';
};

const GRID = { listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 1.5, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))' } };

const Settings = ({ sensorConfig, latest, onRefresh }) => {
  const [edits, setEdits] = useState({}); // unsaved changes only, so a refresh never wipes them
  const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | refused
  const [reason, setReason] = useState('');
  const [offOpen, setOffOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [sending, setSending] = useState(null); // 'restart' | 'sdr'
  const [ownerOk, setOwnerOk] = useState(false);
  useEffect(() => { ownerSignIn().then((st) => setOwnerOk(st === 'owner')); }, []);
  const [snackbar, setSnackbar] = useState({ open: false, message: '', severity: 'success' });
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

  useEffect(() => {
    if (saveState !== 'saved') return undefined;
    const t = setTimeout(() => setSaveState('idle'), 4000);
    return () => clearTimeout(t);
  }, [saveState]);

  const settings = Object.fromEntries(Object.entries(sensorConfig || {}).map(([id, cfg]) => [id, { ...cfg, ...edits[id] }]));
  const changedIds = Object.keys(edits).filter((id) => settings[id]
    && Object.keys(edits[id]).some((field) => savedValue(id, settings[id], field) !== savedValue(id, sensorConfig[id], field)
      || (field === 'displayName' && edits[id][field] === '')));

  const handleSensorChange = (id, field, value) => {
    setEdits((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
    setSaveState('idle');
  };

  const handleSave = async () => {
    setSaveState('saving');
    try {
      // Diff against the last-saved config to record what changed as a sensor
      // event (rename / move / enable / disable) — the audit trail.
      const events = [];
      Object.entries(settings).forEach(([id, cfg]) => {
        const orig = sensorConfig?.[id] || {};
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

      // Update each sensor's configuration in the house database. A refused
      // write comes back as false, and must not be reported as saved.
      const results = await Promise.all(Object.entries(settings).map(async ([id, config]) =>
        [id, await updateSensorConfig(id, config)]));
      const refused = new Set(results.filter(([, ok]) => ok === false).map(([id]) => id));

      // Record the change events (best-effort; don't fail the save on these)
      const saved = events.filter(([id]) => !refused.has(id));
      await Promise.all(saved.map(([id, ev, extra]) => logSensorEvent(id, ev, extra)));

      if (refused.size) {
        setReason('The house database didn’t accept the change. Check that you’re signed in, then try again.');
        setSaveState('refused');
        return;
      }

      // Refresh data to get updated sensor config
      if (onRefresh) await onRefresh();
      setEdits({});
      setSaveState('saved');
      if (saved.length) {
        setSnackbar({ open: true, message: `Saved · logged ${saved.length} change${saved.length !== 1 ? 's' : ''}`, severity: 'success' });
      }
    } catch (error) {
      setReason(`Error saving settings: ${error.message}`);
      setSaveState('refused');
    }
  };

  /** Send one request to the Pi, then follow it until it is done or `minutes` pass. */
  const sendCommand = async ({ name, request, fetchStatus, setCmd, poll, minutes, sent, failed }) => {
    setSending(name);
    const ok = await request();
    setSending(null);
    setSnackbar({ open: true, message: ok ? sent : failed, severity: ok ? 'info' : 'error' });
    if (!ok) return;

    // The Pi only checks once per ~5-min cycle, so follow the request through.
    setCmd(await fetchStatus());
    const started = Date.now();
    if (poll.current) clearInterval(poll.current);
    poll.current = setInterval(async () => {
      const cmd = await fetchStatus();
      setCmd(cmd);
      const done = cmd?.completed_at && cmd.completed_at >= cmd.requested_at;
      if (done || Date.now() - started > minutes * 60 * 1000) {
        clearInterval(poll.current);
        poll.current = null;
      }
    }, 15000);
  };

  const handleRestart = () => {
    setRestartOpen(false);
    sendCommand({
      name: 'restart', request: requestPiRestart, fetchStatus: fetchRestartStatus, setCmd: setRestartCmd, poll: restartPoll, minutes: 12,
      sent: 'Restart requested — watch below to see whether the Pi picks it up.',
      failed: 'Failed to send restart request.',
    });
  };

  const handleSdrReset = () => {
    setSdrOpen(false);
    sendCommand({
      name: 'sdr', request: requestSdrReset, fetchStatus: fetchSdrResetStatus, setCmd: setSdrCmd, poll: sdrPoll, minutes: 15,
      sent: 'USB reset requested — the Pi will work through the reset steps and report back below.',
      failed: 'Failed to send the USB reset request.',
    });
  };

  const handleRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    await onRefresh();
    setRefreshing(false);
    setSnackbar({ open: true, message: 'Data refreshed.', severity: 'info' });
  };

  // The heartbeat is what separates "the monitor is gone" from "the monitor is
  // fine and the command read is failing", so both messages get to see it.
  const lastReadingSec = latest?.unix_timestamp || null;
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
  // Grouped by what is saved, so a card never jumps away while it is being edited.
  const active = sensorEntries.filter(([id]) => sensorConfig[id].enabled !== false);
  const off = sensorEntries.filter(([id]) => sensorConfig[id].enabled === false);
  const offChanged = off.some(([id]) => changedIds.includes(id));
  const card = (compact) => ([id, sensor], index) => (
    <SensorEditor key={id} id={id} sensor={sensor} index={index} compact={compact}
      changed={changedIds.includes(id)} busy={saveState === 'saving'} onChange={handleSensorChange} />
  );

  return (
    <Page sx={{ maxWidth: 1080 }}>
      <PageTitle
        title="Settings"
        actions={(
          <Button variant="outlined" onClick={handleRefresh} disabled={refreshing}
            startIcon={refreshing ? <CircularProgress size={16} color="inherit" /> : <Refresh />}
            sx={{ borderRadius: RADIUS.control, textTransform: 'none', fontWeight: 700 }}>
            {refreshing ? 'Refreshing…' : 'Refresh Data'}
          </Button>
        )}
      >
        {sensorEntries.length
          ? `${active.length} ${active.length === 1 ? 'sensor' : 'sensors'} on, ${off.length} off. Saved settings show on every device.`
          : 'Your sensors, comfort ranges and the monitor.'}
      </PageTitle>
      <OwnerNotice />

      <Panel
        title="Sensors"
        i={1}
        sx={{ mb: 2.5 }}
        action={(
          <ExportButton filename="house-weather-sensors" columns={SENSOR_CONFIG_COLUMNS} rows={sensorConfigRows}
            disabled={sensorConfigRows.length === 0} sx={{ fontSize: '14px' }} />
        )}
      >
        {sensorEntries.length === 0 && (
          <Alert severity="info">No sensors yet. A sensor appears here after its first reading.</Alert>
        )}
        {active.length > 0 && (
          <>
            <Typography component="h3" sx={{ fontSize: 14, fontWeight: 600, color: C.mute, mb: 1.5 }}>Active Sensors ({active.length})</Typography>
            <Box component="ul" sx={GRID}>{active.map(card(false))}</Box>
          </>
        )}
        {off.length > 0 && (
          <Box sx={{ mt: active.length ? 2 : 0 }}>
            <Button fullWidth onClick={() => setOffOpen((o) => !o)} aria-expanded={offOpen || offChanged}
              endIcon={<ExpandMore sx={{ transform: offOpen || offChanged ? 'rotate(180deg)' : 'none', transition: `transform ${MOTION.base} ${MOTION.ease}` }} />}
              sx={{ minHeight: 48, justifyContent: 'space-between', px: 2, borderRadius: RADIUS.control, border: `1px solid ${C.line}`, color: C.ink, textTransform: 'none', fontWeight: 700 }}>
              Disabled Sensors ({off.length})
            </Button>
            <Collapse in={offOpen || offChanged} unmountOnExit>
              <Box component="ul" sx={{ ...GRID, pt: 1.5 }}>{off.map(card(true))}</Box>
            </Collapse>
          </Box>
        )}
      </Panel>

      {sensorEntries.length > 0 && (
        <SaveBar state={saveState} changed={changedIds.length} reason={reason} onSave={handleSave}
          onDiscard={() => { setEdits({}); setSaveState('idle'); }} />
      )}

      <ComfortRanges sensorConfig={sensorConfig} canEdit={ownerOk} onRefresh={onRefresh} />

      <DeviceControls
        restart={{ sending: sending === 'restart', onPress: () => setRestartOpen(true), command: restartCmd, status: describeRestart(restartCmd, lastReadingSec) }}
        reset={{ sending: sending === 'sdr', onPress: () => setSdrOpen(true), command: sdrCmd, status: describeSdrReset(sdrCmd, lastReadingSec) }}
      />

      <Dialog open={restartOpen} onClose={() => setRestartOpen(false)}>
        <DialogTitle sx={{ fontSize: '17px', fontWeight: 600 }}>Restart the monitor?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ fontSize: '14px' }}>
            The Pi will stop and restart its monitor service within a few minutes. Data collection
            pauses briefly during the restart. This only works while the Pi is online.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRestartOpen(false)} sx={{ textTransform: 'none', color: C.mute }}>Cancel</Button>
          <Button onClick={handleRestart} sx={{ textTransform: 'none', fontWeight: 600, color: C.warn }}>Restart</Button>
        </DialogActions>
      </Dialog>

      {/* USB reset confirmation */}
      <Dialog open={sdrOpen} onClose={() => setSdrOpen(false)}>
        <DialogTitle sx={{ fontSize: '17px', fontWeight: 600 }}>Reset the receiver?</DialogTitle>
        <DialogContent>
          <DialogContentText sx={{ fontSize: '14px' }}>
            The Pi will try increasingly forceful ways to revive the USB dongle — a port reset
            first, then a full reconnect, and finally cutting power to the port — stopping as soon
            as the receiver starts hearing sensors again. It reports which step worked. Readings
            pause for a few minutes, and this only works while the Pi is online.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSdrOpen(false)} sx={{ textTransform: 'none', color: C.mute }}>Cancel</Button>
          <Button onClick={handleSdrReset} sx={{ textTransform: 'none', fontWeight: 600, color: C.alert }}>Reset</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={6000}
        onClose={() => setSnackbar({ ...snackbar, open: false })}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 80 } }}
      >
        <Alert onClose={() => setSnackbar({ ...snackbar, open: false })} severity={snackbar.severity} sx={{ width: '100%' }}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Page>
  );
};

/** Changing settings takes an owner signed in through Hive; say so when that isn't you. */
function OwnerNotice() {
  const [status, setStatus] = useState(null);
  useEffect(() => { ownerSignIn().then(setStatus); }, []);
  if (!status || status === 'owner') return null;
  const text = {
    'signed-out': <>To change settings, sign in to <a href={HIVE_SIGN_IN_URL}>Hive</a> first, then come back.</>,
    'not-owner': 'Your Hive account can look but not change settings. Ask the household to add you.',
    unavailable: 'Changing settings isn’t available right now. Looking still works.',
  }[status];
  return <Alert severity="info" sx={{ mb: 2.5, borderRadius: '16px' }}>{text}</Alert>;
}

export default Settings;