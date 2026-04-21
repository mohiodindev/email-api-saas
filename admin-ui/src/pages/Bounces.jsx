import { useNavigate } from 'react-router-dom';
import { TableCell, TableRow, Chip, IconButton, Tooltip, Alert } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import { listBounces } from '../services/api';
import useAdminList from '../hooks/useAdminList';
import PageHeader from '../components/shared/PageHeader';
import SearchToolbar from '../components/shared/SearchToolbar';
import DataCard from '../components/shared/DataCard';

const BOUNCE_COLORS = { hard: 'error', soft: 'warning', complaint: 'info' };

const COLUMNS = [
  { key: 'email', label: 'Email' },
  { key: 'type', label: 'Type' },
  { key: 'provider', label: 'Provider' },
  { key: 'user', label: 'User' },
  { key: 'date', label: 'Date' },
  { key: 'actions', label: 'Actions', align: 'right' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'hard', label: 'Hard' },
  { value: 'soft', label: 'Soft' },
  { value: 'complaint', label: 'Complaint' },
];

function bounceFetcher(params) {
  const mapped = { ...params };
  if (mapped.status) {
    mapped.bounceType = mapped.status;
    delete mapped.status;
  }
  return listBounces(mapped);
}

export default function Bounces() {
  const navigate = useNavigate();
  const list = useAdminList(bounceFetcher, { dataKey: 'bounces' });

  return (
    <>
      <PageHeader title="Bounce Events" onRefresh={list.fetchData} />
      <SearchToolbar
        search={list.search}
        onSearchChange={list.handleSearchChange}
        placeholder="Search by email..."
        filter={{
          label: 'Bounce Type',
          value: list.filter,
          onChange: list.handleFilterChange,
          options: TYPE_OPTIONS,
        }}
      />
      {list.error && <Alert severity="error" sx={{ mb: 2 }}>{list.error}</Alert>}
      <DataCard
        loading={list.loading}
        columns={COLUMNS}
        rows={list.items.length ? list.items : (list.loading ? [] : list.items)}
        emptyMessage="No bounce events found"
        total={list.total}
        page={list.page}
        rowsPerPage={list.rowsPerPage}
        onPageChange={list.handlePageChange}
        onRowsPerPageChange={list.handleRowsPerPageChange}
        renderRow={(b) => (
          <TableRow key={b.id} hover>
            <TableCell>{b.email || b.recipient_email || '\u2014'}</TableCell>
            <TableCell>
              <Chip size="small" color={BOUNCE_COLORS[b.bounce_type] || 'default'} label={b.bounce_type || '\u2014'} />
            </TableCell>
            <TableCell>{b.provider || '\u2014'}</TableCell>
            <TableCell>{b.user_email || b.user_name || '\u2014'}</TableCell>
            <TableCell>{b.created_at ? new Date(b.created_at).toLocaleDateString() : '\u2014'}</TableCell>
            <TableCell align="right">
              <Tooltip title="View Details">
                <IconButton size="small" onClick={() => navigate(`/bounces/${b.id}`)}>
                  <VisibilityIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </TableCell>
          </TableRow>
        )}
      />
    </>
  );
}
