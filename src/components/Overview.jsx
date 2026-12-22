import React, { useState, useEffect, useRef } from 'react';
import { Box, Card, CardContent, Grid, Typography, Chip, IconButton } from '@mui/material';
import { DragIndicator } from '@mui/icons-material';
import { getSensorConfig, getEnabledSensors, isSensorEnabled } from '../config/settingsUtils';
import ExportButton from './ExportButton';
import RoomMap from './RoomMap';
import { resolveComfort, comfortState, COMFORT_WORD } from '../config/comfort';
import { round1 } from '../services/exportData';
import { C } from '../config/theme.js';

const SNAPSHOT_COLUMNS = [
  { key: 'timestamp', label: 'Timestamp' },
  { key: 'sensor', label: 'Sensor' },
  { key: 'display_name', label: 'Display Name' },
  { key: 'enabled', label: 'Enabled' },
  { key: 'location', label: 'Location' },
  { key: 'temperature_f', label: 'Temperature (°F)' },
];

const STORAGE_KEY = 'sensorCardOrder';

const SensorCard = ({ name, value, config, comfortWord, onOpen, onDragStart, onDragEnd, onDragOver, onDrop, isDragging, onTouchStart, onTouchMove, onTouchEnd }) => (
  <Card
    draggable
    role="button"
    tabIndex={0}
    aria-label={`${config.displayName}: ${value != null ? value.toFixed(1) : 'no reading'} °F. Open its chart`}
    onClick={onOpen}
    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
    onDragStart={onDragStart}
    onDragEnd={onDragEnd}
    onDragOver={onDragOver}
    onDrop={onDrop}
    onTouchStart={onTouchStart}
    onTouchMove={onTouchMove}
    onTouchEnd={onTouchEnd}
    sx={{
      background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)',
      border: '1px solid rgba(0, 0, 0, 0.05)',
      boxShadow: 'none',
      cursor: 'grab',
      opacity: isDragging ? 0.5 : 1,
      transition: 'opacity 0.2s ease, transform 0.2s ease',
      position: 'relative',
      width: { xs: '150px', md: '100%' },
      minHeight: { xs: '120px', md: '128px' },
      borderLeft: { md: `4px solid ${config.color || C.accent}` },
      display: 'flex',
      flexDirection: 'column',
      touchAction: 'none',
      userSelect: 'none',
      WebkitUserSelect: 'none',
      '&:active': {
        cursor: 'grabbing'
      },
      '&:hover': {
        transform: 'translateY(-2px)',
        boxShadow: '0 4px 8px rgba(28, 48, 40, 0.1)',
        '& .drag-handle': {
          opacity: 1
        }
      }
    }}
  >
    <IconButton
      className="drag-handle"
      sx={{
        position: 'absolute',
        top: 4,
        right: 4,
        opacity: 0,
        transition: 'opacity 0.2s ease',
        padding: 0.5,
        pointerEvents: 'none'
      }}
      size="small"
    >
      <DragIndicator sx={{ fontSize: 16, color: C.mute }} />
    </IconButton>
    <CardContent sx={{
      textAlign: 'center',
      py: 2,
      px: 2,
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      width: '100%',
      boxSizing: 'border-box',
      '&:last-child': { pb: 2 }
    }}>
      <Typography
        variant="caption"
        sx={{
          color: C.mute,
          fontSize: '13px',
          fontWeight: 600,
          display: 'block',
          mb: 1,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap'
        }}
      >
        {config.displayName}
      </Typography>
      <Typography
        variant="h3"
        sx={{
          fontSize: { xs: '32px', md: '42px' },
          fontWeight: 700,
          color: C.ink,
          letterSpacing: '-1px'
        }}
      >
        {value?.toFixed(1) || '--'}
        <Typography
          component="span"
          sx={{
            fontSize: '18px',
            fontWeight: 500,
            color: C.mute,
            ml: 0.5
          }}
        >
          °F
        </Typography>
      </Typography>
      {comfortWord && (
        <Typography variant="caption" sx={{ display: 'block', mt: 0.5, fontSize: 12, color: '#48484a', fontWeight: 600 }}>
          {comfortWord}
        </Typography>
      )}
    </CardContent>
  </Card>
);

const WeatherCard = ({ label, value, subtitle, badge, icon, onOpen }) => (
  <Card
    role={onOpen ? 'button' : undefined}
    tabIndex={onOpen ? 0 : undefined}
    onClick={onOpen}
    onKeyDown={onOpen ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } } : undefined}
    sx={{
      cursor: onOpen ? 'pointer' : 'default',
      background: 'linear-gradient(135deg, #f8f9fa 0%, #ffffff 100%)',
      border: '1px solid rgba(0, 0, 0, 0.05)',
      boxShadow: 'none',
      height: '100%',
      width: '100px',
    }}
  >
    <CardContent sx={{ textAlign: 'center', py: 1.5, px: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <Typography
        variant="caption"
        sx={{
          color: C.mute,
          fontSize: '12px',
          display: 'block',
          mb: 0.5
        }}
      >
        {label}
      </Typography>
      <Typography
        variant="h5"
        sx={{
          fontSize: '20px',
          fontWeight: 600,
          color: C.ink
        }}
      >
        {value}
      </Typography>
      {subtitle && (
        <Typography
          variant="caption"
          sx={{
            fontSize: '12px',
            color: C.mute,
            display: 'block',
            mt: 0.5
          }}
        >
          {subtitle}
        </Typography>
      )}
      {badge && (
        <Chip
          label={badge.label}
          color={badge.color}
          size="small"
          sx={{ mt: 0.5, height: '20px', fontSize: '12px' }}
        />
      )}
    </CardContent>
  </Card>
);

const Overview = ({ latest, weather, comfortDefaults, historical = [], onOpenChart = () => {}, onRefresh }) => {
  const SENSOR_CONFIG = getSensorConfig();
  const [draggedIndex, setDraggedIndex] = useState(null);
  const [sensorOrder, setSensorOrder] = useState([]);
  // A tap opens the card's chart; a drag that moved a card doesn't.
  const movedRef = useRef(false);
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
    movedRef.current = false;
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

    e.preventDefault(); // Prevent scrolling
    const touch = e.touches[0];
    // const deltaY = touch.clientY - touchState.currentY;

    // Find which card we're over based on Y position
    const cardElements = document.querySelectorAll('[data-sensor-card]');
    let newIndex = touchState.startIndex;

    cardElements.forEach((element, idx) => {
      const rect = element.getBoundingClientRect();
      if (touch.clientY >= rect.top && touch.clientY <= rect.bottom) {
        newIndex = idx;
      }
    });

    if (newIndex !== draggedIndex && newIndex !== touchState.startIndex) {
      movedRef.current = true;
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

  return (
    <Box sx={{
      p: { xs: 2, md: 4 },
      maxWidth: { xs: '800px', md: '1280px' },
      width: '100%',
      boxSizing: 'border-box',
      mx: 'auto',
      // Laptops: sensors and weather side by side.
      display: { lg: 'grid' },
      gridTemplateColumns: { lg: 'minmax(0, 2fr) minmax(0, 1fr)' },
      columnGap: 3,
      alignItems: 'start',
    }}>
      {/* The house: rooms from the sensors, glowing by temperature */}
      <Box sx={{ gridColumn: '1 / -1' }}>
        <RoomMap
          sensors={orderedSensors.map(([key, cfg]) => ({ key, cfg }))}
          latest={latest}
          historical={historical}
          defaults={comfortDefaults}
          onOpenChart={onOpenChart}
          onRefresh={onRefresh}
        />
      </Box>

      {/* Temperature Sensors */}
      {orderedSensors.length > 0 ? (
        <Card sx={{ mb: 1.5, boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
          <CardContent>
            <Typography
              variant="overline"
              sx={{
                fontSize: '13px',
                fontWeight: 600,
                color: C.mute,
                letterSpacing: '0.5px',
                mb: 1.5,
                display: 'block',
                textAlign: 'center'
              }}
            >
              Temperature Sensors
            </Typography>
            <Box
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 1,
                mb: 2
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  fontSize: '12px',
                  color: C.mute,
                  fontStyle: 'italic'
                }}
              >
                Tap a card for its chart, drag to rearrange
              </Typography>
              <ExportButton
                filename="house-weather-snapshot"
                columns={SNAPSHOT_COLUMNS}
                rows={snapshotRows}
                json={snapshotJson}
                disabled={snapshotRows.length === 0}
              />
            </Box>
            <Box
              sx={{
                display: { xs: 'flex', md: 'grid' },
                flexWrap: 'wrap',
                gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))',
                gap: 2,
                justifyContent: 'center'
              }}
            >
              {orderedSensors.map(([sensorName, config], index) => (
                <Box key={sensorName} data-sensor-card>
                  <SensorCard
                    name={sensorName}
                    value={latest?.[sensorName]}
                    config={config}
                    comfortWord={(() => {
                      const st = comfortState(latest?.[sensorName], resolveComfort(config, comfortDefaults));
                      return st === 'ok' || st === 'unknown' ? null : COMFORT_WORD[st];
                    })()}
                    onOpen={() => { if (!movedRef.current) onOpenChart(sensorName); movedRef.current = false; }}
                    onDragStart={handleDragStart(index)}
                    onDragEnd={handleDragEnd}
                    onDragOver={handleDragOver(index)}
                    onDrop={handleDrop}
                    onTouchStart={handleTouchStart(index)}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    isDragging={draggedIndex === index}
                  />
                </Box>
              ))}
            </Box>
          </CardContent>
        </Card>
      ) : (
        <Card sx={{ mb: 1.5, boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
          <CardContent>
            <Typography
              variant="body2"
              sx={{
                textAlign: 'center',
                color: C.mute,
                py: 2
              }}
            >
              No active sensors. Enable sensors in Settings or add them to Firebase.
            </Typography>
          </CardContent>
        </Card>
      )}

      {/* Weather Information */}
      {weatherData && (
        <Card sx={{ mb: 1.5, boxShadow: '0 1px 3px rgba(28, 48, 40, 0.08)' }}>
          <CardContent>
            <Typography
              variant="overline"
              sx={{
                fontSize: '13px',
                fontWeight: 600,
                color: C.mute,
                letterSpacing: '0.5px',
                mb: 1.5,
                display: 'block',
                textAlign: 'center'
              }}
            >
              Weather - {weatherData.location?.name || 'Unknown'}, {weatherData.location?.region || ''}
            </Typography>
            <Grid container spacing={2} justifyContent="center">
              <Grid item xs={12} sm={6}>
                <WeatherCard
                  onOpen={() => onOpenChart('outdoor_temp')}
                  label="Temperature"
                  value={weatherData.temp_f != null ? `${weatherData.temp_f.toFixed(1)}°F` : '--'}
                  subtitle={weatherData.humidity != null ? `Humidity: ${weatherData.humidity}%` : 'Humidity: --'}
                />
              </Grid>
              <Grid item xs={12} sm={6}>
                <WeatherCard
                  label="Conditions"
                  value={weatherData.icon ? <img src={weatherData.icon} alt="weather" style={{ width: '40px', height: '40px' }} /> : 'N/A'}
                  subtitle={weatherData.description || '--'}
                />
              </Grid>
            </Grid>
          </CardContent>
        </Card>
      )}

      {/* Last Update */}
      <Typography
        variant="caption"
        sx={{
          gridColumn: '1 / -1',
          textAlign: 'center',
          fontSize: '12px',
          color: C.mute,
          display: 'block',
          py: 1.5
        }}
      >
        Last updated: {latest?.timestamp ? new Date(latest.timestamp).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }) : 'Never'}
      </Typography>
    </Box>
  );
};

export default Overview;