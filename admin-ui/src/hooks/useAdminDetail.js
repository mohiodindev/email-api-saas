import { useState, useEffect, useCallback } from 'react';

export default function useAdminDetail(fetchFn, id) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetchFn(id);
      setData(res.data.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Failed to load data');
    } finally {
      setLoading(false);
    }
  }, [fetchFn, id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const executeAction = async (actionFn, ...args) => {
    setActionLoading(true);
    setError('');
    try {
      await actionFn(...args);
      await fetchData();
    } catch (err) {
      setError(err.response?.data?.error?.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  return { data, loading, error, setError, actionLoading, fetchData, executeAction };
}
