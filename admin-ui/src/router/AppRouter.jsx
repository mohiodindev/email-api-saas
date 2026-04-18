import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from '../layout/AdminLayout';
import Dashboard from '../pages/dashboard/Dashboard';
import UsersList from '../pages/users/UsersList';
import UserDetails from '../pages/users/UserDetails';
import DomainsList from '../pages/domains/DomainsList';
import EmailLogs from '../pages/emails/EmailLogs';
import SystemHealth from '../pages/system/SystemHealth';
import QueueMonitor from '../pages/system/QueueMonitor';
import AuditLogs from '../pages/audit/AuditLogs';

import Login from '../pages/auth/Login';
import ForgotPassword from '../pages/auth/ForgotPassword';
import ResetPassword from '../pages/auth/ResetPassword';

import PlansList from '../pages/plans/PlansList';
import PlanEditor from '../pages/plans/PlanEditor';
import ProvidersList from '../pages/providers/ProvidersList';
import Settings from '../pages/settings/Settings';
import AdminUsersList from '../pages/adminUsers/AdminUsersList';
import ApiKeysList from '../pages/apiKeys/ApiKeysList';

const AppRouter = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      <Route path="/" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="users" element={<UsersList />} />
        <Route path="users/:id" element={<UserDetails />} />
        <Route path="domains" element={<DomainsList />} />
        <Route path="emails" element={<EmailLogs />} />
        <Route path="api-keys" element={<ApiKeysList />} />
        
        <Route path="plans" element={<PlansList />} />
        <Route path="plans/new" element={<PlanEditor />} />
        <Route path="plans/edit/:id" element={<PlanEditor />} />

        <Route path="providers" element={<ProvidersList />} />
        
        <Route path="system">
          <Route path="health" element={<SystemHealth />} />
          <Route path="queues" element={<QueueMonitor />} />
        </Route>
        
        <Route path="settings" element={<Settings />} />
        <Route path="admin-users" element={<AdminUsersList />} />
        <Route path="audit" element={<AuditLogs />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default AppRouter;
