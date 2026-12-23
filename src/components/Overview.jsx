import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Box, Button, Typography } from '@mui/material';
import SensorsOff from '@mui/icons-material/SensorsOff';
import ShowChart from '@mui/icons-material/ShowChart';
import { getSensorConfig, getEnabledSensors, isSensorEnabled } from '../config/settingsUtils';
import ExportButton from './ExportButton';
import RoomMap from './RoomMap';
import SensorCard from './SensorCard';
import DetailDialog from './DetailDialog';
import RoomSheet from './RoomSheet';
import StateMessage from './StateMessage';
import { resolveComfort } from '../config/comfort';
import { round1 } from '../services/exportData';
import { isPoolSensor, roomSeries, toneOf } from '../config/house';
import DayLine from './DayLine';
import { Glide } from './motion.jsx';
import { enter, useEntering } from './motion.js';
import { CONFIG } from '../config/config';
import { C, CARD_GRID, NIGHT, PAGE, RADIUS, TYPE } from '../config/theme.js';

const SNAPSHOT_COLUMNS = [
  { key: 'timestamp', label: 'Timestamp' },
  { key: 'sensor', label: 'Sensor' },
  { key: 'display_name', label: 'Display Name' },
  { key: 'enabled', label: 'Enabled' },
  { key: 'location', label: 'Location' },
  { key: 'temperature_f', label: 'Temperature (°F)' },
];

const STORAGE_KEY = 'sensorCardOrder';

/** Outside, from the latest weather record. */
const Outside = ({ weather, historical, historyReady, nowSec, onOpen }) => {
  const [iconFailed, setIconFailed] = useState(false);
  const place = [weather.location?.name, weather.location?.region].filter(Boolean).join(', ');
  const series = useMemo(
    () => roomSeries(historical, [{ key: 'outdoor_temp' }], nowSec - 86400, nowSec),
    [historical, nowSec],
  );
  const vs = series.map((p) => p.v);
  return (
    <Box component="section" aria-labelledby="outside-title" sx={{
      mt: { xs: 3, md: 5 }, p: { xs: 2.5, md: 4 }, borderRadius: RADIUS.panel, bgcolor: NIGHT.night, color: NIGHT.plaster,
      backgroundImage: 'linear-gradient(100deg, rgba(143, 217, 196, 0.14), rgba(240, 112, 63, 0.16))',
      display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: { xs: 3, md: 6 }, rowGap: 2.5, ...enter(5),
    }}>
      <Box>
        <Typography id="outside-title" component="h2" sx={{ ...TYPE.title, fontSize: 20 }}>Outside</Typography>
        {place && <Typography sx={{ fontSize: 14, color: NIGHT.mute }}>{place}</Typography>}
      </Box>
      <Typography component="p" sx={{ ...TYPE.number, fontSize: { xs: 60, md: 76 }, whiteSpace: 'nowrap' }}>
        <Glide value={weather.temp_f} />
        <Box component="span" sx={{ fontSize: 22, fontWeight: 500, letterSpacing: 0, color: NIGHT.mute, ml: '4px' }}>°F</Box>
      </Typography>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flex: '1 1 220px', minWidth: 0 }}>
        {weather.icon && !iconFailed && (
          <Box component="img" src={weather.icon} alt="" onError={() => setIconFailed(true)} sx={{ width: 48, height: 48, borderRadius: RADIUS.control, flex: 'none' }} />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography sx={{ fontSize: 16, fontWeight: 600, lineHeight: 1.35 }}>{weather.description || 'No conditions reported'}</Typography>
          <Typography sx={{ fontSize: 14, color: NIGHT.mute }}>{weather.humidity != null ? `Humidity ${weather.humidity}%` : 'Humidity --'}</Typography>
        </Box>
      </Box>
      <Button onClick={onOpen} startIcon={<ShowChart />} sx={{
        minHeight: 44, px: 2, borderRadius: RADIUS.control, border: '1px solid rgba(239, 232, 218, 0.35)', color: NIGHT.plaster, fontSize: 14, fontWeight: 600, textTransform: 'none',
        '&:hover': { bgcolor: NIGHT.hover }, '&.Mui-focusVisible': { outline: `2px solid ${NIGHT.plaster}`, outlineOffset: 2 },
      }}>
        Outdoor chart
      </Button>
      <Box sx={{ flex: '1 1 100%', minWidth: 0 }}>
        <DayLine series={series} since={nowSec - 86400} until={nowSec} color={NIGHT.plaster} ready={historyReady} height={72} dark />
        {vs.length > 1 && (
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 2, mt: 1, fontSize: 14, color: NIGHT.mute }}>
            <span>Last 24 hours</span>
            <span>{`Low ${Math.round(Math.min(...vs))}°, high ${Math.round(Math.max(...vs))}°`}</span>
          </Box>
        )}
      </Box>
    </Box>
  );
};

const Overview = ({ latest, comfortDefaults, historical = [], historyReady = true, onOpenChart = () => {}, onOpenSettings, onRefresh }) => {
  const SENSOR_CONFIG = getSensorConfig();
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [sensorOrder, setSensorOrder] = useState([]);
  const [openKey, setOpenKey] = useState(null); // the sensor in the closer view
  const originRef = useRef(null);
  const [touchState, setTouchState] = useState({
    isDragging: false,
    startIndex: null,
    currentY: null,
    offsetY: null
  });

  // Use weather from latest data. Sensors write -100 / 'None' as sentinels for
  // "no reading"; normalize those to null without mutating the source object
  // (which may be undefined when there's no data yet).
  const rawWeather = latest?.weather;
  const weatherData = rawWeather ? {
    ...rawWeather,
    temp_f: rawWeather.temp_f === -100 ? null : rawWeather.temp_f,
    temp_c: rawWeather.temp_c === -100 ? null : rawWeather.temp_c,
    humidity: rawWeather.humidity === -100 ? null : rawWeather.humidity,
    description: (!rawWeather.description || rawWeather.description === 'None') ? null : rawWeather.description,
  } : null;

  // Only sensors enabled in Settings get a card — and the snapshot export
  // below is built from the same list, so it matches what's on screen.
  const aliveSensors = Object.entries(getEnabledSensors(SENSOR_CONFIG));

  // Load saved order from localStorage or use default order
  useEffect(() => {
    const savedOrder = localStorage.getItem(STORAGE_KEY);
    if (savedOrder) {
      try {
        const parsed = JSON.parse(savedOrder);
        // Validate that saved order matches current sensors
        const currentSensorNames = aliveSensors.map(([name]) => name);
        const isValid = parsed.every(name => currentSensorNames.includes(name)) &&
          currentSensorNames.every(name => parsed.includes(name));

        if (isValid && parsed.length === currentSensorNames.length) {
          setSensorOrder(parsed);
        } else {
          // If saved order doesn't match, use default order
          setSensorOrder(currentSensorNames);
        }
      } catch (error) {
        console.error('Error parsing saved sensor order:', error);
        setSensorOrder(aliveSensors.map(([name]) => name));
      }
    } else {
      setSensorOrder(aliveSensors.map(([name]) => name));
    }
    // eslint-disable-next-line
  }, [SENSOR_CONFIG]);

  // Save order to localStorage whenever it changes
  useEffect(() => {
    if (sensorOrder.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sensorOrder));
    }
  }, [sensorOrder]);

  const handleDragStart = (index) => (e) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragEnd = () => {
    setDraggedIndex(null);
  };

  const handleDragOver = (index) => (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';

    if (draggedIndex === null || draggedIndex === index) return;

    // Reorder the array
    const newOrder = [...sensorOrder];
    const draggedItem = newOrder[draggedIndex];
    newOrder.splice(draggedIndex, 1);
    newOrder.splice(index, 0, draggedItem);

    setSensorOrder(newOrder);
    setDraggedIndex(index);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  // Touch event handlers for mobile
  const handleTouchStart = (index) => (e) => {
    const touch = e.touches[0];
    setTouchState({
      isDragging: true,
      startIndex: index,
      currentY: touch.clientY,
      offsetY: 0
    });
    setDraggedIndex(index);
  };

  const handleTouchMove = (e) => {
    if (!touchState.isDragging || touchState.startIndex === null) return;

    const touch = e.touches[0];
    // const deltaY = touch.clientY - touchState.currentY;

    // Find which card the finger is over (cards sit side by side, so check both ways)
    const cardElements = document.querySelectorAll('[data-sensor-card]');
    let newIndex = touchState.startIndex;

    cardElements.forEach((element, idx) => {
      const rect = element.getBoundingClientRect();
      if (touch.clientY >= rect.top && touch.clientY <= rect.bottom && touch.clientX >= rect.left && touch.clientX <= rect.right) {
        newIndex = idx;
      }
    });

    if (newIndex !== touchState.startIndex) {
      // Reorder the array
      const newOrder = [...sensorOrder];
      const draggedItem = newOrder[touchState.startIndex];
      newOrder.splice(touchState.startIndex, 1);
      newOrder.splice(newIndex, 0, draggedItem);

      setSensorOrder(newOrder);
      setTouchState(prev => ({ ...prev, startIndex: newIndex }));
      setDraggedIndex(newIndex);
    }
  };

  const handleTouchEnd = () => {
    setTouchState({
      isDragging: false,
      startIndex: null,
      currentY: null,
      offsetY: null
    });
    setDraggedIndex(null);
  };

  // Get ordered sensor entries. The saved order is re-checked against the
  // config here as well as in the effect above: a sensor disabled elsewhere
  // arrives with the config refresh, one render before the effect prunes the
  // order, and without this check its card would flash back for that frame.
  const orderedSensors = sensorOrder
    .map(name => {
      const config = SENSOR_CONFIG[name];
      return config && isSensorEnabled(name, SENSOR_CONFIG) ? [name, config] : null;
    })
    .filter(entry => entry !== null);

  // The current snapshot: the cards in the order they're shown, then the
  // disabled sensors after them. The export keeps the disabled sensors — their
  // readings are still being recorded — and the `enabled` column is what stops
  // them being averaged in with the rest. CSV gets one row per sensor; JSON
  // also carries the weather block, which has no place in a per-sensor table.
  const disabledSensors = Object.entries(SENSOR_CONFIG)
    .filter(([name]) => !isSensorEnabled(name, SENSOR_CONFIG));

  const snapshotRows = [...orderedSensors, ...disabledSensors].map(([sensorName, config]) => ({
    timestamp: latest?.timestamp ?? '',
    sensor: sensorName,
    display_name: config.displayName || sensorName,
    enabled: isSensorEnabled(sensorName, SENSOR_CONFIG),
    location: config.location || '',
    temperature_f: round1(latest?.[sensorName]) ?? '',
  }));

  const snapshotJson = () => ({
    exported_at: new Date().toISOString(),
    reading_at: latest?.timestamp ?? null,
    sensors: snapshotRows,
    weather: weatherData,
  });

  const nowSec = latest?.unix_timestamp ?? Math.floor(Date.now() / 1000);
  const reporting = orderedSensors.filter(([name]) => typeof latest?.[name] === 'number').length;
  const entering = useEntering(orderedSensors.length > 0);
  const live = !!latest?.unix_timestamp && Date.now() / 1000 - latest.unix_timestamp <= CONFIG.PI_SILENT_AFTER_MINS * 60;
  // Judged from the config, not the saved order, which catches up a moment later.
  const nothingToShow = aliveSensors.length === 0;

  const openIndex = orderedSensors.findIndex(([name]) => name === openKey);
  const stepSensor = (dir) => {
    originRef.current = null;
    setOpenKey(orderedSensors[(openIndex + dir + orderedSensors.length) % orderedSensors.length][0]);
  };
  let sheet = null;
  if (openIndex >= 0) {
    const [key, cfg] = orderedSensors[openIndex];
    const value = Number.isFinite(latest?.[key]) ? latest[key] : null;
    sheet = (
      <RoomSheet
        noun="sensor"
        item={{ name: cfg.displayName || key, members: [{ key, cfg }], isPool: isPoolSensor(cfg), avg: value, tone: toneOf(value, resolveComfort(cfg, comfortDefaults)).tone }}
        position={{ index: openIndex + 1, total: orderedSensors.length }}
        historical={historical}
        historyReady={historyReady}
        nowSec={nowSec}
        defaults={comfortDefaults}
        onOpenChart={onOpenChart}
        onRefresh={onRefresh}
        onPrev={() => stepSensor(-1)}
        onNext={() => stepSensor(1)}
        onClose={() => setOpenKey(null)}
      />
    );
  }

  return (
    <>
      {nothingToShow ? (
        <StateMessage
          Icon={SensorsOff}
          title={disabledSensors.length ? 'Every sensor is turned off' : 'No sensors yet'}
          action="Open Settings"
          onAction={onOpenSettings}
        >
          {disabledSensors.length
            ? 'Turn one on in Settings and its readings show up here.'
            : 'A sensor appears here by itself the first time it reports a temperature.'}
        </StateMessage>
      ) : (
        <RoomMap
          sensors={orderedSensors.map(([key, cfg]) => ({ key, cfg }))}
          latest={latest}
          historical={historical}
          historyReady={historyReady}
          defaults={comfortDefaults}
          onOpenChart={onOpenChart}
          onRefresh={onRefresh}
        />
      )}

      <Box sx={{ ...PAGE, pt: { xs: 3, md: 5 }, pb: 2 }}>
        {orderedSensors.length > 0 && (
          <Box component="section" aria-labelledby="sensors-title">
            <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 2, mb: 2 }}>
              <Box>
                <Typography id="sensors-title" component="h2" sx={{ ...TYPE.title, fontSize: { xs: 24, md: 32 }, color: C.ink }}>
                  Temperature sensors
                </Typography>
                <Typography sx={{ mt: 0.5, fontSize: 14, lineHeight: 1.45, color: C.mute }}>
                  {reporting} of {orderedSensors.length} reporting. Tap a card for a closer look, or drag its grip to rearrange.
                </Typography>
              </Box>
              <ExportButton
                filename="house-weather-snapshot"
                columns={SNAPSHOT_COLUMNS}
                rows={snapshotRows}
                json={snapshotJson}
                disabled={snapshotRows.length === 0}
                sx={{ flex: 'none', fontSize: '14px' }}
              />
            </Box>
            <Box sx={CARD_GRID}>
              {orderedSensors.map(([sensorName, config], index) => (
                <Box key={sensorName} data-sensor-card sx={{ minWidth: 0, ...(entering ? enter(2 + index) : {}) }}>
                  <SensorCard
                    sensorKey={sensorName}
                    live={live}
                    value={latest?.[sensorName]}
                    config={config}
                    range={resolveComfort(config, comfortDefaults)}
                    historical={historical}
                    historyReady={historyReady}
                    nowSec={nowSec}
                    onOpen={(e) => { originRef.current = e.currentTarget.getBoundingClientRect(); setOpenKey(sensorName); }}
                    isDragging={draggedIndex === index}
                    dragProps={{
                      onDragStart: handleDragStart(index),
                      onDragEnd: handleDragEnd,
                      onDragOver: handleDragOver(index),
                      onDrop: handleDrop,
                    }}
                    gripProps={{
                      onTouchStart: handleTouchStart(index),
                      onTouchMove: handleTouchMove,
                      onTouchEnd: handleTouchEnd,
                      onTouchCancel: handleTouchEnd,
                    }}
                  />
                </Box>
              ))}
            </Box>
          </Box>
        )}

        {weatherData && <Outside weather={weatherData} historical={historical} historyReady={historyReady} nowSec={nowSec} onOpen={() => onOpenChart('outdoor_temp')} />}
      </Box>

      <DetailDialog open={!!sheet} onClose={() => setOpenKey(null)} originRef={originRef}>
        {sheet}
      </DetailDialog>
    </>
  );
};

export default Overview;
