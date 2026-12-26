import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Building2,
  ClipboardCheck,
  FileHeart,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ScanLine,
  Search,
  Shield,
  Siren,
  X,
} from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher.jsx';
import { useAuth } from '../hooks/useAuth.jsx';
import { useI18n } from '../i18n/index.jsx';

export function PortalLayout({ mode, children }) {
  const { session, logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isProvider = mode === 'PROVIDER';

  const patientLinks = [
    { to: '/patient', label: t('nav.patient.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/patient/wallet', label: t('nav.patient.wallet'), icon: FileHeart },
    { to: '/patient/share', label: t('nav.patient.share'), icon: QrCode },
    { to: '/patient/requests', label: t('nav.patient.requests'), icon: ClipboardCheck },
    { to: '/patient/hospitals', label: t('nav.patient.hospitals'), icon: Building2 },
    { to: '/patient/emergency', label: t('nav.patient.emergency'), icon: Siren },
    { to: '/patient/history', label: t('nav.patient.history'), icon: History },
  ];

  const providerLinks = [
    { to: '/provider', label: t('nav.provider.dashboard'), icon: LayoutDashboard, end: true },
    { to: '/provider/scan', label: t('nav.provider.scan'), icon: ScanLine },
    { to: '/provider/request', label: t('nav.provider.request'), icon: Search },
    { to: '/provider/emergency', label: t('nav.provider.emergency'), icon: Siren },
    { to: '/provider/history', label: t('nav.provider.history'), icon: Activity },
  ];

  const links = isProvider ? providerLinks : patientLinks;

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <>
      <div className="sw-mobile-header">
        <div className="sw-logo" style={{ fontSize: 16 }}>
          <span className="sw-logo-mark" style={{ width: 32, height: 32 }}><Shield size={16} /></span>
          {isProvider ? t('app.mobileProviderTitle') : t('app.mobilePatientTitle')}
        </div>
        <div className="sw-row" style={{ gap: 8 }}>
          <LanguageSwitcher variant="dark" compact />
          <button
            type="button"
            className="sw-btn sw-btn-outline-light sw-btn-sm"
            onClick={() => setMenuOpen((o) => !o)}
            aria-label={t('app.toggleMenu')}
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div
          className="sw-drawer-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <div className="sw-shell">
        <aside className={`sw-sidebar ${isProvider ? 'provider' : ''} ${menuOpen ? 'open' : ''}`}>
          <div style={{ padding: '6px 8px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className="sw-logo-mark"
              style={{
                background: isProvider ? 'rgba(98,201,180,0.2)' : '#24132f',
                color: '#62c9b4',
              }}
            >
              <Shield size={19} />
            </span>
            <div>
              <div
                style={{
                  fontWeight: 800,
                  fontFamily: 'Plus Jakarta Sans, Inter, Noto Sans Devanagari, sans-serif',
                  fontSize: 16,
                  color: isProvider ? '#ffffff' : '#24132f',
                }}
              >
                {t('app.brand')}
              </div>
              <div
                style={{
                  fontSize: 11,
                  color: isProvider ? '#b5e9d9' : '#704a83',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                }}
              >
                {isProvider ? t('app.providerPortalTag') : t('app.patientPortalTag')}
              </div>
            </div>
          </div>

          <div style={{ padding: '0 6px 10px' }}>
            <LanguageSwitcher variant={isProvider ? 'dark' : 'light'} />
          </div>

          <nav style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {links.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `sw-nav-link ${isActive ? 'active' : ''}`}
                onClick={() => setMenuOpen(false)}
              >
                <Icon size={17} />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>

          <div
            style={{
              marginTop: 'auto',
              padding: 12,
              borderRadius: 12,
              background: isProvider ? 'rgba(255,255,255,0.08)' : '#f4eef8',
              border: isProvider ? '1px solid rgba(255,255,255,0.12)' : '1px solid #e4dde9',
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: isProvider ? '#ffffff' : '#24132f' }}>
              {session?.profile?.fullName || session?.user?.email}
            </div>
            <div style={{ opacity: 0.84, marginTop: 2 }}>
              {isProvider
                ? session?.profile?.hospital?.name
                : t('app.swasthyaIdLabel', { id: session?.profile?.swasthyaId || '' })}
            </div>
            <button
              type="button"
              className={`sw-btn sw-btn-sm ${isProvider ? 'sw-btn-outline-light' : 'sw-btn-ghost'}`}
              style={{ width: '100%', marginTop: 10 }}
              onClick={handleLogout}
            >
              <LogOut size={14} /> {t('app.signOut')}
            </button>
          </div>
        </aside>

        <main className="sw-main">{children}</main>
      </div>
    </>
  );
}
