import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import theme from './theme';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Users from './pages/Users';
import UserDetail from './pages/UserDetail';
import Emails from './pages/Emails';
import EmailDetail from './pages/EmailDetail';
import Suppressions from './pages/Suppressions';
import Bounces from './pages/Bounces';
import BounceDetail from './pages/BounceDetail';
import Organizations from './pages/Organizations';
import OrganizationDetail from './pages/OrganizationDetail';
import Billing from './pages/Billing';
import Mailboxes from './pages/Mailboxes';
import MailboxDetail from './pages/MailboxDetail';
import Providers from './pages/Providers';
import ProviderDetail from './pages/ProviderDetail';
import Domains from './pages/Domains';
import ApiKeys from './pages/ApiKeys';
import Plans from './pages/Plans';
import System from './pages/System';

export default function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Dashboard />} />
              <Route path="/users" element={<Users />} />
              <Route path="/users/:id" element={<UserDetail />} />
              <Route path="/emails" element={<Emails />} />
              <Route path="/emails/:id" element={<EmailDetail />} />
              <Route path="/suppressions" element={<Suppressions />} />
              <Route path="/bounces" element={<Bounces />} />
              <Route path="/bounces/:id" element={<BounceDetail />} />
              <Route path="/organizations" element={<Organizations />} />
              <Route path="/organizations/:id" element={<OrganizationDetail />} />
              <Route path="/billing" element={<Billing />} />
              <Route path="/mailboxes" element={<Mailboxes />} />
              <Route path="/mailboxes/:id" element={<MailboxDetail />} />
              <Route path="/providers" element={<Providers />} />
              <Route path="/providers/:id" element={<ProviderDetail />} />
              <Route path="/domains" element={<Domains />} />
              <Route path="/api-keys" element={<ApiKeys />} />
              <Route path="/plans" element={<Plans />} />
              <Route path="/system" element={<System />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
