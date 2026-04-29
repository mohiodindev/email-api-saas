import {
  Card, Box, CircularProgress, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TablePagination, Typography,
} from '@mui/material';

export default function DataCard({
  loading, columns, rows, emptyMessage, renderRow,
  total, page, rowsPerPage, onPageChange, onRowsPerPageChange,
}) {
  return (
    <Card>
      {loading ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  {columns.map((col) => (
                    <TableCell key={col.key || col.label} align={col.align}>
                      {col.label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={columns.length} align="center" sx={{ py: 6 }}>
                      <Typography color="text.secondary">
                        {emptyMessage || 'No data found'}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map(renderRow)
                )}
              </TableBody>
            </Table>
          </TableContainer>
          {total != null && (
            <TablePagination
              component="div"
              count={total}
              page={page}
              onPageChange={onPageChange}
              rowsPerPage={rowsPerPage}
              onRowsPerPageChange={onRowsPerPageChange}
              rowsPerPageOptions={[10, 25, 50, 100]}
            />
          )}
        </>
      )}
    </Card>
  );
}
