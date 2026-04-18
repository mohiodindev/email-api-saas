import React from 'react';
import { Card } from '@mui/material';
import { DataGrid, GridToolbar } from '@mui/x-data-grid';

/**
 * TableWrapper supports two modes:
 *  1. Client-side (default): pass `rows` — DataGrid handles pagination/sort/filter internally
 *  2. Server-side: pass `rows`, `rowCount`, `paginationModel`, `onPaginationModelChange`, `loading`
 */
const TableWrapper = ({
  columns,
  rows,
  loading = false,
  rowCount,
  paginationModel,
  onPaginationModelChange,
  paginationMode,
}) => {
  // If server-side props are provided, enable server mode
  const isServerMode = paginationMode === 'server' || !!onPaginationModelChange;

  return (
    <Card sx={{ width: '100%', height: 600, '& .MuiDataGrid-root': { border: 'none' } }}>
      <DataGrid
        rows={rows}
        columns={columns}
        loading={loading}
        rowCount={isServerMode ? rowCount : undefined}
        paginationMode={isServerMode ? 'server' : 'client'}
        paginationModel={isServerMode ? paginationModel : undefined}
        onPaginationModelChange={isServerMode ? onPaginationModelChange : undefined}
        slots={{ toolbar: GridToolbar }}
        slotProps={{
          toolbar: {
            showQuickFilter: true,
            quickFilterProps: { debounceMs: 500 },
          },
        }}
        initialState={
          !isServerMode
            ? { pagination: { paginationModel: { pageSize: 10 } } }
            : undefined
        }
        pageSizeOptions={[10, 25, 50]}
        disableRowSelectionOnClick
      />
    </Card>
  );
};

export default TableWrapper;
