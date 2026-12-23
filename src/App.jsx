import React, { Suspense, lazy, useState, useEffect, useRef, useCallback } from 'react';
import Box from '@mui/material/Box';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import ButtonBase from '@mui/material/ButtonBase';
import useMediaQuery from '@mui/material/useMediaQuery';
import Home from '@mui/icons-material/Home';
import ShowChart from '@mui/icons-material/ShowChart';
import Insights from '@mui/icons-material/Insights';
import ListAlt from '@mui/icons-material/ListAlt';
import SettingsIcon from '@mui/icons-material/Settings';
import Overview from './components/Overview';
import LoadingScreen from './components/LoadingScreen';
import StateMessage from './components/StateMessage';
import WhatsNew from './components/WhatsNew';
import { fetchInitialData, fetchBackgroundData, countReportingSensors, fetchComfortDefaults } from './services/api';
import { parseComfortDefaults, DEFAULT_COMFORT } from './config/comfort';
import { setSensorConfig, getEnabledSensors } from './config/settingsUtils';
import { CONFIG } from './config/config';
import CloudOff from '@mui/icons-material/CloudOff';
import logo from './house-weather-logo-minimal.svg';
import './App.css';
import { C, MOTION, NIGHT, RADIUS, TYPE } from './config/theme.js';

// Home opens first and the other screens (with the big chart library) follow
// right behind it, so the first readings don't wait for charts nobody asked for yet.
const loadScreen = {
  Trends: () => import('./components/Trends'),
  Stats: () => import('./components/Stats'),
  Logs: () => import('./components/Logs'),
  Settings: () => import('./components/Settings'),
};
const Unavailable = () => (
  <StateMessage role="alert" Icon={CloudOff} title="This screen didn’t load" action="Reload" onAction={() => window.location.reload()}>
    Check that you’re online, then reload the app.
  </StateMessage>
);
const screen = (load) => lazy(() => load().catch(() => ({ default: Unavailable })));
const Trends = screen(loadScreen.Trends);
const Stats = screen(loadScreen.Stats);
const Logs = screen(loadScreen.Logs);
const Settings = screen(loadScreen.Settings);

/** "3 days" / "4 hours" / "25 minutes" — for how long sensors have been quiet. */
// The five screens, in order (the tab index is the position here).
const TABS = [
  { label: 'Overview', Icon: Home },
  { label: 'Trends', Icon: ShowChart },
  { label: 'Stats', Icon: Insights },
  { label: 'Logs', Icon: ListAlt },
  { label: 'Settings', Icon: SettingsIcon },
];

// From 1024px (laptops, landscape tablets) a side rail replaces the top bar
// and bottom tabs. Inside Hive this is the frame's width, so half of a split
// view keeps the phone layout.
const RAIL = 232;
// Inside Hive's frame, Hive's own sidebar is already on the left, so on wide
// screens the menu runs along the top as the app's single header instead.
const FRAMED = typeof window !== 'undefined' && window.parent !== window;
const TOPBAR = 60;

// Warnings and errors share one look that reads on the dark top of Home and the light screens.
const NOTICE = {
  borderRadius: RADIUS.control, bgcolor: C.warmTint, color: '#5E1F0A', fontSize: 14, lineHeight: 1.45, alignItems: 'center',
  '& .MuiAlert-icon': { color: C.warn },
};

const formatSilence = (seconds) => {
  const days = Math.floor(seconds / 86400);
  if (days >= 1) return `${days} day${days === 1 ? '' : 's'}`;
  const hours = Math.floor(seconds / 3600);
  if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${Math.max(1, Math.round(seconds / 60))} minutes`;
};

function App() {
  const wide = useMediaQuery('(min-width:1024px)');
  const topMenu = wide && FRAMED;
  const [currentTab, setCurrentTab] = useState(0);
  const [chartFocus, setChartFocus] = useState(null); // the reading an Overview card opened
  const [range, setRange] = useState('7d');
  const [data, setData] = useState({
    latest: null,
    historical: [],
    logs: [],
    sensorConfig: {},
    diagnostics: null,
    comfortDefaults: DEFAULT_COMFORT,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false); // the last refresh failed
  const [connected, setConnected] = useState(false); // a refresh has worked at least once
  const [historyReady, setHistoryReady] = useState(false);
  const [retrying, setRetrying] = useState(false);

  // Keep the current range readable inside the interval callback without
  // re-subscribing the effect.
  const rangeRef = useRef(range);
  rangeRef.current = range;

  const refreshData = async (selectedRange = rangeRef.current) => {
    try {
      const initial = await fetchInitialData();
      setData(prev => ({
        ...prev,
        latest: initial.latest,
        sensorConfig: initial.sensorConfig,
        diagnostics: initial.diagnostics,
      }));
      setSensorConfig(initial.sensorConfig);
      setError(false);
      setConnected(true);
      setLoading(false);

      const comfort = parseComfortDefaults(await fetchComfortDefaults());
      setData(prev => ({ ...prev, comfortDefaults: comfort }));

      const background = await fetchBackgroundData(selectedRange);
      // A slow answer for a range nobody is looking at any more must not replace the current one.
      if (selectedRange !== rangeRef.current) return;
      setHistoryReady(true);
      setData(prev => ({
        ...prev,
        historical: background.historical,
        logs: background.logs,
      }));
    } catch (err) {
      console.error('Refresh failed:', err);
      setError(true);
      setLoading(false);
    }
  };

  // Change the Trends fetch tier: refetch only when it actually changes.
  // Stable identity (uses refs) so Trends' effect doesn't loop.
  const handleRangeChange = useCallback((newRange) => {
    if (newRange === rangeRef.current) return;
    setRange(newRange);
    refreshData(newRange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    refreshData();

    const interval = setInterval(() => refreshData(), CONFIG.REFRESH_INTERVAL);
    return () => clearInterval(interval);
  }, []);

  // Fetch the other screens once Home has its readings, so switching to them is instant.
  useEffect(() => {
    if (connected) Object.values(loadScreen).forEach((load) => load().catch(() => {}));
  }, [connected]);

  const retry = async () => {
    setRetrying(true);
    if (!connected) setLoading(true);
    await refreshData();
    setRetrying(false);
  };

  // Trends and its charts ask for their own ranges; Home always shows the last week.
  const goTo = (tab, focus = null) => {
    if (tab === 0) handleRangeChange('7d');
    setChartFocus(focus);
    setCurrentTab(tab);
  };

  const renderTabContent = () => {
    switch (currentTab) {
      case 0:
        return <Overview
          latest={data.latest}
          historical={data.historical}
          comfortDefaults={data.comfortDefaults}
          onRefresh={refreshData}
          historyReady={historyReady}
          onOpenChart={(key) => { goTo(1, key); window.scrollTo(0, 0); }}
          onOpenSettings={() => goTo(4)}
        />;
      case 1:
        return <Trends
          latest={data.latest}
          historical={data.historical}
          comfortDefaults={data.comfortDefaults}
          onRangeChange={handleRangeChange}
          focus={chartFocus}
        />;
      case 2:
        return <Stats sensorConfig={data.sensorConfig} latest={data.latest} comfortDefaults={data.comfortDefaults} />;
      case 3:
        return <Logs logs={data.logs} />;
      case 4:
        return <Settings sensorConfig={data.sensorConfig} latest={data.latest} onRefresh={refreshData} />;
      default:
        return null;
    }
  };

  // The Pi writes a heartbeat every cycle (~5 min). If the newest reading is
  // older than ~3 cycles, it's almost certainly off power or internet — because
  // if it were up and online it would still be writing rows (even with no
  // sensor data). Surface that instead of showing silently stale numbers.
  const lastReadingSec = data.latest?.unix_timestamp || null;
  const minsAgo = lastReadingSec ? Math.round((Date.now() / 1000 - lastReadingSec) / 60) : null;
  const piOffline = connected && !loading && (!lastReadingSec || minsAgo > CONFIG.PI_SILENT_AFTER_MINS);

  // The heartbeat and the sensors are separate failures: the Pi can keep
  // writing rows (and weather) for weeks while not one sensor reports. That
  // used to look completely healthy here, so call it out on its own.
  // Both halves of this ignore disabled sensors: one that is switched off but
  // still transmitting would otherwise keep the warning quiet, and its
  // lastSeen would make the silence look shorter than it is.
  const reportingSensors = countReportingSensors(data.latest, data.sensorConfig);
  const lastSensorSec = Object.values(getEnabledSensors(data.sensorConfig))
    .reduce((newest, cfg) => Math.max(newest, cfg?.lastSeen || 0), 0) || null;
  const sensorsSilent = connected && !loading && !piOffline && reportingSensors === 0;
  const sensorsSilentFor = lastSensorSec
    ? formatSilence(Date.now() / 1000 - lastSensorSec)
    : null;

  return (
    <Box sx={{ pb: wide ? 0 : 8 }}>
      {wide && (
        <Box
          component="nav"
          aria-label="Primary"
          sx={topMenu ? {
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            height: TOPBAR,
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            px: 3,
            bgcolor: C.chrome,
            color: NIGHT.plaster,
            borderBottom: `1px solid ${NIGHT.line}`,
          } : {
            position: 'fixed',
            top: 0,
            bottom: 0,
            left: 0,
            width: RAIL,
            zIndex: 1100,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5,
            px: 1.5,
            pt: 'calc(var(--safe-top, 0px) + 20px)',
            bgcolor: C.chrome,
            color: NIGHT.plaster,
            borderRight: `1px solid ${NIGHT.line}`,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, pb: topMenu ? 0 : 3, pr: topMenu ? 3 : 1 }}>
            {/* Inside Hive: Hive's button goes here on wide screens (the top bar, and its slot, are not shown). */}
            <span data-hive-slot hidden style={{ marginRight: '2px' }} />
            <img src={logo} alt="" style={{ height: 30, width: 30 }} />
            <Typography sx={{ ...TYPE.title, fontSize: '18px', whiteSpace: 'nowrap' }}>
              House Sensors
            </Typography>
          </Box>
          {TABS.map(({ label, Icon }, i) => {
            const active = currentTab === i;
            return (
              <ButtonBase
                key={label}
                onClick={() => goTo(i)}
                aria-current={active ? 'page' : undefined}
                sx={{
                  justifyContent: 'flex-start',
                  gap: 1.5,
                  px: 1.5,
                  minHeight: topMenu ? 40 : 44,
                  borderRadius: RADIUS.control,
                  fontSize: '15px',
                  fontWeight: active ? 600 : 500,
                  color: active ? NIGHT.night : NIGHT.mute,
                  bgcolor: active ? NIGHT.plaster : 'transparent',
                  transition: `background-color ${MOTION.fast} ${MOTION.ease}, color ${MOTION.fast} ${MOTION.ease}`,
                  '&:hover': active ? undefined : { bgcolor: NIGHT.hover, color: NIGHT.plaster },
                  '&.Mui-focusVisible': { outline: `2px solid ${NIGHT.frost}`, outlineOffset: 2 },
                }}
              >
                <Icon sx={{ fontSize: 21 }} />
                {label}
              </ButtonBase>
            );
          })}
        </Box>
      )}

      {/* Status Bar */}
      {!wide && (
      <AppBar
        position="fixed"
        sx={{
          bgcolor: C.chrome,
          backgroundImage: 'none',
          boxShadow: `0 1px 0 ${NIGHT.line}`,
          color: NIGHT.plaster
        }}
      >
        <Toolbar sx={{ minHeight: '44px !important', py: 0 }}>
          {/* Inside Hive: Hive's button goes here and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot hidden style={{ marginRight: '10px' }} />
          <img
            src={logo}
            alt=""
            style={{
              height: '28px',
              width: '28px',
              marginRight: '8px'
            }}
          />
          <Typography
            variant="h6"
            component="div"
            sx={{
              flexGrow: 1,
              ...TYPE.title,
              fontSize: '17px'
            }}
          >
            House Sensors
          </Typography>
        </Toolbar>
      </AppBar>
      )}

      {/* Content Area */}
      <Box sx={wide
        ? { ml: topMenu ? 0 : `${RAIL}px`, pt: topMenu ? `${TOPBAR}px` : currentTab === 0 || loading || !connected ? 0 : 2, minHeight: '100svh', display: 'flex', flexDirection: 'column' }
        : { mt: '44px', minHeight: 'calc(100svh - 124px)' }}
      >
        {error && connected && (
          <Box sx={{ p: 2, pb: currentTab === 0 ? 2 : 0, bgcolor: currentTab === 0 ? NIGHT.night : undefined }}>
            <Alert severity="error" sx={NOTICE} action={(
              <Button color="inherit" disabled={retrying} onClick={retry} sx={{ textTransform: 'none', fontWeight: 700, whiteSpace: 'nowrap' }}>
                {retrying ? 'Trying…' : 'Try again'}
              </Button>
            )}>
              Can’t reach your sensors right now. These are the last readings we got.
            </Alert>
          </Box>
        )}
        {piOffline && (
          <Box sx={{ p: 2, pb: currentTab === 0 ? 2 : 0, bgcolor: currentTab === 0 ? NIGHT.night : undefined }}>
            <Alert severity="warning" sx={NOTICE}>
              {lastReadingSec
                ? `No data from the Pi for ${minsAgo} min (last reading ${new Date(data.latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}). It's likely off power or internet.`
                : 'No readings received yet — the Pi may be off power or internet.'}
            </Alert>
          </Box>
        )}
        {sensorsSilent && (
          <Box sx={{ p: 2, pb: currentTab === 0 ? 2 : 0, bgcolor: currentTab === 0 ? NIGHT.night : undefined }}>
            <Alert severity="warning" sx={NOTICE}>
              {`The Pi is online, but no sensor has reported${sensorsSilentFor ? ` in ${sensorsSilentFor}` : ' yet'} — the readings you see are only weather.`}
              {data.diagnostics?.diagnosis && data.diagnostics.diagnosis !== 'ok'
                ? ` Pi reports: ${data.diagnostics.diagnosis}.`
                : ''}
            </Alert>
          </Box>
        )}
        {loading ? <LoadingScreen /> : !connected ? (
          <StateMessage role="alert" Icon={CloudOff} title="Can’t reach your sensors" action="Try again" onAction={retry}>
            Check that you’re online, then try again. We also keep trying every minute.
          </StateMessage>
        ) : (
          <Suspense key={currentTab} fallback={<Typography role="status" sx={{ p: 3, fontSize: 15, color: C.mute }}>Opening…</Typography>}>
            {renderTabContent()}
          </Suspense>
        )}

        {/* Persistent footer link */}
        <Box
          component="footer"
          sx={{
            display: 'flex',
            justifyContent: 'center',
            py: 1.5,
          }}
        >
          <Typography
            component="a"
            href="https://ticketbooth.netlify.app/"
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 44,
              px: 1.5,
              fontSize: '12px',
              fontWeight: 500,
              color: C.mute,
              textDecoration: 'none',
              transition: 'color 0.2s',
              '&:hover': { color: C.accent },
            }}
          >
            Report a bug or request a feature
          </Typography>
        </Box>
      </Box>

      {/* Bottom Tab Bar: every label shows, not just the selected one */}
      {!wide && (
      <BottomNavigation
        value={currentTab}
        onChange={(event, newValue) => goTo(newValue)}
        sx={{
          position: 'fixed',
          zIndex: 1000,
          bottom: 0,
          left: 0,
          right: 0,
          bgcolor: C.chrome,
          borderTop: `1px solid ${NIGHT.line}`,
          height: 64,
          '& .MuiBottomNavigationAction-root': {
            color: NIGHT.mute,
            minWidth: 0,
            minHeight: 44,
            padding: '8px 4px',
            '&.Mui-selected': { color: NIGHT.frost },
            '&.Mui-focusVisible': { outline: `2px solid ${NIGHT.frost}`, outlineOffset: -4 },
          },
          '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': {
            fontSize: '12px',
            fontWeight: 500,
            mt: 0.5,
          },
        }}
      >
        {TABS.map(({ label, Icon }) => (
          <BottomNavigationAction key={label} label={label} icon={<Icon />} showLabel />
        ))}
      </BottomNavigation>
      )}

      {connected && <WhatsNew />}
    </Box>
  );
}

export default App;