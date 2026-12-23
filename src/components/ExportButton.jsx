import React, { useState } from 'react';
import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import Snackbar from '@mui/material/Snackbar';
import Alert from '@mui/material/Alert';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import TableChartOutlined from '@mui/icons-material/TableChartOutlined';
import DataObjectOutlined from '@mui/icons-material/DataObjectOutlined';
import { exportData } from '../services/exportData';
import { C } from '../config/theme.js';

/**
 * "Export" control shared by every data view: a small button that offers CSV
 * or JSON and downloads whatever the view is currently showing.
 *
 * `rows` and `json` may be functions — a view that computes an expensive
 * payload (Stats) can then build it on click instead of on every render.
 */
const resolve = (value) => (typeof value === 'function' ? value() : value);

const ExportButton = ({
  filename,
  columns = [],
  rows = [],
  json,
  label = 'Export',
  disabled = false,
  size = 'small',
  sx = {},
}) => {
  const [anchorEl, setAnchorEl] = useState(null);
  const [toast, setToast] = useState(null);

  const handleExport = (format) => {
    setAnchorEl(null);
    try {
      const resolvedRows = resolve(rows) || [];
      const count = exportData({
        format,
        filename,
        rows: resolvedRows,
        columns,
        json: resolve(json),
      });
      setToast({
        severity: 'success',
        message: `Exported ${count} row${count === 1 ? '' : 's'} as ${format.toUpperCase()}`,
      });
    } catch (error) {
      // A failed export must not look like a successful one — the browser gives
      // no feedback of its own when the download never starts.
      console.error('Export failed:', error);
      setToast({ severity: 'error', message: 'Export failed — nothing was downloaded.' });
    }
  };

  return (
    <>
      <Button
        size={size}
        startIcon={<FileDownloadOutlined sx={{ fontSize: 16 }} />}
        onClick={(event) => setAnchorEl(event.currentTarget)}
        disabled={disabled}
        sx={{
          textTransform: 'none',
          fontSize: '12px',
          fontWeight: 600,
          color: C.accent,
          minWidth: 44,
          minHeight: 44,
          px: 1.5,
          '&:hover': { bgcolor: C.accentSoft },
          '&.Mui-disabled': { color: C.faint },
          ...sx,
        }}
      >
        {label}
      </Button>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <MenuItem onClick={() => handleExport('csv')} sx={{ fontSize: '13px' }}>
          <ListItemIcon><TableChartOutlined sx={{ fontSize: 18, color: C.accent }} /></ListItemIcon>
          <ListItemText
            primary="CSV"
            secondary="Spreadsheet"
            primaryTypographyProps={{ fontSize: '13px', fontWeight: 600 }}
            secondaryTypographyProps={{ fontSize: '12px' }}
          />
        </MenuItem>
        <MenuItem onClick={() => handleExport('json')} sx={{ fontSize: '13px' }}>
          <ListItemIcon><DataObjectOutlined sx={{ fontSize: 18, color: C.accent }} /></ListItemIcon>
          <ListItemText
            primary="JSON"
            secondary="Raw data"
            primaryTypographyProps={{ fontSize: '13px', fontWeight: 600 }}
            secondaryTypographyProps={{ fontSize: '12px' }}
          />
        </MenuItem>
      </Menu>

      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 80 } }}
      >
        {toast ? (
          <Alert severity={toast.severity} onClose={() => setToast(null)} sx={{ fontSize: '12px' }}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
};

export default ExportButton;
