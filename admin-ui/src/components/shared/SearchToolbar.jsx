import {
  Card, CardContent, Grid, TextField, InputAdornment,
  FormControl, InputLabel, Select, MenuItem,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

export default function SearchToolbar({ search, onSearchChange, placeholder, filter }) {
  const hasFilter = !!filter;
  return (
    <Card sx={{ mb: 3 }}>
      <CardContent sx={{ py: 2 }}>
        {hasFilter ? (
          <Grid container spacing={2} alignItems="center">
            <Grid size={{ xs: 12, md: 8 }}>
              <TextField
                fullWidth
                size="small"
                placeholder={placeholder || 'Search...'}
                value={search}
                onChange={onSearchChange}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon />
                      </InputAdornment>
                    ),
                  },
                }}
              />
            </Grid>
            <Grid size={{ xs: 12, md: 4 }}>
              <FormControl fullWidth size="small">
                <InputLabel>{filter.label}</InputLabel>
                <Select
                  value={filter.value}
                  label={filter.label}
                  onChange={filter.onChange}
                >
                  {filter.options.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>
        ) : (
          <TextField
            fullWidth
            size="small"
            placeholder={placeholder || 'Search...'}
            value={search}
            onChange={onSearchChange}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
              },
            }}
          />
        )}
      </CardContent>
    </Card>
  );
}
