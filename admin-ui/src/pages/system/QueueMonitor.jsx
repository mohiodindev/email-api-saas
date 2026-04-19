import React from 'react';
import { Grid, Box } from '@mui/material';
import PageHeader from '../../components/PageHeader';
import StatCard from '../../components/StatCard';
import PauseCircleIcon from '@mui/icons-material/PauseCircle';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import CancelIcon from '@mui/icons-material/Cancel';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';

const QueueMonitor = () => {
  return (
    <Box>
      <PageHeader 
        title="Queue Monitor" 
        subtitle="Real-time metrics for BullMQ worker jobs."
      />
      
      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="Pending Jobs" value="1,402" icon={<PauseCircleIcon fontSize="large" />} color="#9c27b0" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="Active Jobs" value="45" icon={<PlayCircleIcon fontSize="large" />} color="#1976d2" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="Failed Jobs" value="12" icon={<CancelIcon fontSize="large" />} color="#d32f2f" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard title="Delayed Jobs" value="3" icon={<HourglassEmptyIcon fontSize="large" />} color="#ed6c02" />
        </Grid>
      </Grid>
    </Box>
  );
};

export default QueueMonitor;
