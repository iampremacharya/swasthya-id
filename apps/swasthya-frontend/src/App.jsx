import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './hooks/useAuth.jsx';
import { I18nProvider, useI18n } from './i18n/index.jsx';
import { PortalLayout } from './layouts/PortalLayout.jsx';
import { LandingPage } from './pages/LandingPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { RegisterPage } from './pages/auth/RegisterPage.jsx';
import { PatientDashboard } from './pages/patient/PatientDashboard.jsx';
import { HealthWalletPage } from './pages/patient/HealthWalletPage.jsx';
import { ConnectedHospitalsPage } from './pages/patient/ConnectedHospitalsPage.jsx';
import { ShareQrPage } from './pages/patient/ShareQrPage.jsx';
import { RequestsPage } from './pages/patient/RequestsPage.jsx';
import { PatientHistoryPage } from './pages/patient/PatientHistoryPage.jsx';
import { EmergencySettingsPage } from './pages/patient/EmergencySettingsPage.jsx';
import { ProviderDashboard } from './pages/provider/ProviderDashboard.jsx';
import { ScanQrPage } from './pages/provider/ScanQrPage.jsx';
import { RequestAccessPage } from './pages/provider/RequestAccessPage.jsx';
import { SessionRecordsPage } from './pages/provider/SessionRecordsPage.jsx';
import { ProviderHistoryPage } from './pages/provider/ProviderHistoryPage.jsx';
import { ProviderEmergencyPage } from './pages/provider/ProviderEmergencyPage.jsx';

function ProtectedPortal({ role, children }) {
  const { session, loading } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  if (loading) {
    return <div style={{ padding: 48, textAlign: 'center', color: '#625b6b' }}>{t('app.checkingSession')}</div>;
  }
  if (!session) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?role=${role}&next=${next}`} replace />;
  }
  if (session.user.role !== role) {
    return <Navigate to={session.user.role === 'PROVIDER' ? '/provider' : '/patient'} replace />;
  }
  return <PortalLayout mode={role}>{children}</PortalLayout>;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      {/* Patient Portal */}
      <Route path="/patient" element={<ProtectedPortal role="PATIENT"><PatientDashboard /></ProtectedPortal>} />
      <Route path="/patient/wallet" element={<ProtectedPortal role="PATIENT"><HealthWalletPage /></ProtectedPortal>} />
      <Route path="/patient/share" element={<ProtectedPortal role="PATIENT"><ShareQrPage /></ProtectedPortal>} />
      <Route path="/patient/requests" element={<ProtectedPortal role="PATIENT"><RequestsPage /></ProtectedPortal>} />
      <Route path="/patient/hospitals" element={<ProtectedPortal role="PATIENT"><ConnectedHospitalsPage /></ProtectedPortal>} />
      <Route path="/patient/emergency" element={<ProtectedPortal role="PATIENT"><EmergencySettingsPage /></ProtectedPortal>} />
      <Route path="/patient/history" element={<ProtectedPortal role="PATIENT"><PatientHistoryPage /></ProtectedPortal>} />

      {/* Provider Portal */}
      <Route path="/provider" element={<ProtectedPortal role="PROVIDER"><ProviderDashboard /></ProtectedPortal>} />
      <Route path="/provider/scan" element={<ProtectedPortal role="PROVIDER"><ScanQrPage /></ProtectedPortal>} />
      <Route path="/provider/request" element={<ProtectedPortal role="PROVIDER"><RequestAccessPage /></ProtectedPortal>} />
      <Route path="/provider/emergency" element={<ProtectedPortal role="PROVIDER"><ProviderEmergencyPage /></ProtectedPortal>} />
      <Route path="/provider/sessions/:id" element={<ProtectedPortal role="PROVIDER"><SessionRecordsPage /></ProtectedPortal>} />
      <Route path="/provider/history" element={<ProtectedPortal role="PROVIDER"><ProviderHistoryPage /></ProtectedPortal>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </I18nProvider>
  );
}
