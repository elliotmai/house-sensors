/**
 * Export mirrors the chart (same rows, window and page), with sensors under
 * their display names. Disabled sensors keep a column after the enabled ones,
 * headed "disabled", so their readings aren't lost or averaged in unnoticed.
 */
import { isSensorEnabled } from '../config/settingsUtils';
import { round1 } from '../services/exportData';

export const trendExport = (shown, sensors, config) => {
  const columns = [
    { key: 'timestamp', label: 'Timestamp' },
    { key: 'unix_timestamp', label: 'Unix Timestamp' },
    { key: 'time', label: 'Label' },
    ...Object.entries(sensors).map(([key, c]) => ({ key, label: `${c.displayName} (°F)` })),
  ];
  if (shown.some((r) => r.outdoor_temp != null)) {
    columns.push(
      { key: 'outdoor_temp', label: 'Outdoor Temp (°F)' },
      { key: 'outdoor_humidity', label: 'Outdoor Humidity (%)' },
      { key: 'weather_description', label: 'Conditions' },
    );
  }
  Object.entries(config)
    .filter(([key]) => !isSensorEnabled(key, config))
    .forEach(([key, c]) => columns.push({ key, label: `${c.displayName} (°F, disabled)` }));
  const rows = () => shown.map((row) => Object.fromEntries(columns.map(({ key }) => [
    key, key === 'unix_timestamp' ? row[key] : (round1(row[key]) ?? ''),
  ])));
  return { columns, rows };
};
