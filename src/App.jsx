import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Box,
  AppBar,
  Toolbar,
  Typography,
  BottomNavigation,
  BottomNavigationAction,
  Alert,
  ButtonBase,
  useMediaQuery
} from '@mui/material';
import {
  Home,
  ShowChart,
  Insights,
  ListAlt,
  Settings as SettingsIcon,
} from '@mui/icons-material';
import Overview from './components/Overview';
import Trends from './components/Trends';
import Stats from './components/Stats';
import Logs from './components/Logs';
import Settings from './components/Settings';
import LoadingScreen from './components/LoadingScreen';
import WhatsNew from './components/WhatsNew';
import { fetchInitialData, fetchBackgroundData, countReportingSensors, fetchComfortDefaults } from './services/api';
import { parseComfortDefaults, DEFAULT_COMFORT } from './config/comfort';
import { setSensorConfig, getEnabledSensors } from './config/settingsUtils';
import { CONFIG } from './config/config';
import logo from './house-weather-logo-minimal.svg';
import './App.css';
import { C } from './config/theme.js';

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
  const [error, setError] = useState(null);

  // Keep the current range readable inside the interval callback without
  // re-subscribing the effect.
  const rangeRef = useRef(range);
  rangeRef.current = range;

  const refreshData = async (selectedRange = rangeRef.current) => {
    try {
      setError(null);

      const initial = await fetchInitialData();
      setData(prev => ({
        ...prev,
        latest: initial.latest,
        sensorConfig: initial.sensorConfig,
        diagnostics: initial.diagnostics,
      }));
      setSensorConfig(initial.sensorConfig);
      setLoading(false);

      const comfort = parseComfortDefaults(await fetchComfortDefaults());
      setData(prev => ({ ...prev, comfortDefaults: comfort }));

      const background = await fetchBackgroundData(selectedRange);
      setData(prev => ({
        ...prev,
        historical: background.historical,
        logs: background.logs,
      }));
    } catch (err) {
      setError('Failed to load data. Please try again.');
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

  const renderTabContent = () => {
    switch (currentTab) {
      case 0:
        return <Overview
          latest={data.latest}
          historical={data.historical}
          comfortDefaults={data.comfortDefaults}
          onRefresh={refreshData}
          onOpenChart={(key) => { setChartFocus(key); setCurrentTab(1); }}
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
  const piOffline = !loading && (!lastReadingSec || minsAgo > CONFIG.PI_SILENT_AFTER_MINS);

  // The heartbeat and the sensors are separate failures: the Pi can keep
  // writing rows (and weather) for weeks while not one sensor reports. That
  // used to look completely healthy here, so call it out on its own.
  // Both halves of this ignore disabled sensors: one that is switched off but
  // still transmitting would otherwise keep the warning quiet, and its
  // lastSeen would make the silence look shorter than it is.
  const reportingSensors = countReportingSensors(data.latest, data.sensorConfig);
  const lastSensorSec = Object.values(getEnabledSensors(data.sensorConfig))
    .reduce((newest, cfg) => Math.max(newest, cfg?.lastSeen || 0), 0) || null;
  const sensorsSilent = !loading && !piOffline && reportingSensors === 0;
  const sensorsSilentFor = lastSensorSec
    ? formatSilence(Date.now() / 1000 - lastSensorSec)
    : null;

  if (loading) {
    return <LoadingScreen />;
  }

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
            borderBottom: '1px solid rgba(0, 0, 0, 0.08)',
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
            borderRight: '1px solid rgba(0, 0, 0, 0.08)',
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1, pb: topMenu ? 0 : 3, pr: topMenu ? 3 : 1 }}>
            {/* Inside Hive: Hive's button goes here on wide screens (the top bar, and its slot, are not shown). */}
            <span data-hive-slot hidden style={{ marginRight: '2px' }} />
            <img src={logo} alt="" style={{ height: 30, width: 30 }} />
            <Typography sx={{ fontSize: '19px', fontWeight: 700, letterSpacing: '-0.5px', color: C.ink }}>
              House Sensors
            </Typography>
          </Box>
          {TABS.map(({ label, Icon }, i) => {
            const active = currentTab === i;
            return (
              <ButtonBase
                key={label}
                onClick={() => { setChartFocus(null); setCurrentTab(i); }}
                aria-current={active ? 'page' : undefined}
                sx={{
                  justifyContent: 'flex-start',
                  gap: 1.5,
                  px: 1.5,
                  minHeight: topMenu ? 40 : 44,
                  borderRadius: '10px',
                  fontSize: '15px',
                  fontWeight: active ? 600 : 500,
                  color: active ? '#fff' : C.inkSoft,
                  bgcolor: active ? C.accent : 'transparent',
                  transition: 'background-color 0.15s ease',
                  '&:hover': { bgcolor: active ? C.accent : 'rgba(0, 0, 0, 0.05)' },
                  '&.Mui-focusVisible': { outline: '2px solid #007aff', outlineOffset: 2 },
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
          bgcolor: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 0.5px 0 rgba(0, 0, 0, 0.1)',
          color: C.ink
        }}
      >
        <Toolbar sx={{ minHeight: '44px !important', py: 0 }}>
          {/* Inside Hive: Hive's button goes here and Hive drops its own bar (hive-chrome.js, loaded in index.html). */}
          <span data-hive-slot hidden style={{ marginRight: '10px' }} />
          <img
            src={logo}
            alt="Temperature Monitor"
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
              fontSize: '17px',
              fontWeight: 600,
              letterSpacing: '-0.4px'
            }}
          >
            House Sensors
          </Typography>
        </Toolbar>
      </AppBar>
      )}

      {/* Content Area */}
      <Box sx={wide
        ? { ml: topMenu ? 0 : `${RAIL}px`, pt: topMenu ? `${TOPBAR}px` : 2, minHeight: '100vh', display: 'flex', flexDirection: 'column' }
        : { mt: '44px', minHeight: 'calc(100vh - 124px)' }}
      >
        {error && (
          <Box sx={{ p: 2 }}>
            <Alert severity="error">{error}</Alert>
          </Box>
        )}
        {piOffline && (
          <Box sx={{ p: 2, pb: 0 }}>
            <Alert severity="warning">
              {lastReadingSec
                ? `No data from the Pi for ${minsAgo} min (last reading ${new Date(data.latest.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}). It's likely off power or internet.`
                : 'No readings received yet — the Pi may be off power or internet.'}
            </Alert>
          </Box>
        )}
        {sensorsSilent && (
          <Box sx={{ p: 2, pb: 0 }}>
            <Alert severity="warning">
              {`The Pi is online, but no sensor has reported${sensorsSilentFor ? ` in ${sensorsSilentFor}` : ' yet'} — the readings you see are only weather.`}
              {data.diagnostics?.diagnosis && data.diagnostics.diagnosis !== 'ok'
                ? ` Pi reports: ${data.diagnostics.diagnosis}.`
                : ''}
            </Alert>
          </Box>
        )}
        {renderTabContent()}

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
              fontSize: '11px',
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

      {/* Bottom Tab Bar */}
      {!wide && (
      <BottomNavigation
        value={currentTab}
        onChange={(event, newValue) => { setChartFocus(null); setCurrentTab(newValue); }}
        sx={{
          position: 'fixed',
          zIndex: 1000,
          bottom: 0,
          left: 0,
          right: 0,
          bgcolor: 'rgba(255, 255, 255, 0.95)',
          backdropFilter: 'blur(20px)',
          borderTop: '0.5px solid rgba(0, 0, 0, 0.1)',
          height: 64,
          '& .MuiBottomNavigationAction-root': {
            color: C.mute,
            minWidth: 'auto',
            padding: '8px 12px',
            '&.Mui-selected': {
              color: C.accent
            }
          },
          '& .MuiBottomNavigationAction-label': {
            fontSize: '10px',
            fontWeight: 500,
            mt: 0.5,
            '&.Mui-selected': {
              fontSize: '10px'
            }
          }
        }}
      >
        <BottomNavigationAction
          label="Overview"
          icon={<Home />}
        />
        <BottomNavigationAction
          label="Trends"
          icon={<ShowChart />}
        />
        <BottomNavigationAction
          label="Stats"
          icon={<Insights />}
        />
        <BottomNavigationAction
          label="Logs"
          icon={<ListAlt />}
        />
        <BottomNavigationAction
          label="Settings"
          icon={<SettingsIcon />}
        />
      </BottomNavigation>
      )}

      <WhatsNew />
    </Box>
  );
}

export default App;