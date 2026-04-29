import { useState, useEffect, useCallback } from 'react';

export default function useAdminList(fetchFn, { dataKey, defaultFilter = '' } = {}) {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState(defaultFilter);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: rowsPerPage, offset: page * rowsPerPage };
      if (search) params.search = search;
      if (filter) params.status = filter;
      const res = await fetchFn(params);
      const data = res.data.data;
      const list = dataKey ? (data[dataKey] || []) : (Array.isArray(data) ? data : []);
      setItems(list);
      setTotal(data.total || list.length || 0);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [fetchFn, dataKey, page, rowsPerPage, search, filter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSearchChange = (e) => { setSearch(e.target.value); setPage(0); };
  const handleFilterChange = (e) => { setFilter(e.target.value); setPage(0); };
  const handlePageChange = (_, p) => setPage(p);
  const handleRowsPerPageChange = (e) => {
    setRowsPerPage(parseInt(e.target.value, 10));
    setPage(0);
  };

  return {
    items, total, page, rowsPerPage, search, filter, loading, error, setError,
    fetchData, handleSearchChange, handleFilterChange,
    handlePageChange, handleRowsPerPageChange,
  };
}
