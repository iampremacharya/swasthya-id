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
import { useAuth } from '../hooks/useAuth.jsx';

export function PortalLayout({ mode, children }) {
  const { session, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  const isProvider = mode === 'PROVIDER';

  const patientLinks = [
    { to: '/patient', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/patient/wallet', label: 'Health Wallet', icon: FileHeart },
    { to: '/patient/share', label: 'Share My Records (QR)', icon: QrCode },
    { to: '/patient/requests', label: 'Requests & Sessions', icon: ClipboardCheck },
    { to: '/patient/hospitals', label: 'Connected Hospitals', icon: Building2 },
    { to: '/patient/emergency', label: 'Emergency Access', icon: Siren },
    { to: '/patient/history', label: 'Access History', icon: History },
  ];

  const providerLinks = [
    { to: '/provider', label: 'Provider Dashboard', icon: LayoutDashboard, end: true },
    { to: '/provider/scan', label: 'Scan Patient QR (Flow A)', icon: ScanLine },
    { to: '/provider/request', label: 'Request Access (Flow B)', icon: Search },
    { to: '/provider/emergency', label: 'Emergency Access', icon: Siren },
    { to: '/provider/history', label: 'Access History', icon: Activity },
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
          Swasthya ID {isProvider ? 'Provider' : 'Patient'}
        </div>
        <button
          className="sw-btn sw-btn-outline-light sw-btn-sm"
          onClick={() => setMenuOpen((o) => !o)}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
        </button>
      </div>

      <div className="sw-shell">
        <aside className={`sw-sidebar ${isProvider ? 'provider' : ''} ${menuOpen ? 'open' : ''}`}>
          <div style={{ padding: '6px 8px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="sw-logo-mark" style={{ background: isProvider ? 'rgba(98,201,180,0.2)' : '#24132f', color: '#62c9b4' }}>
              <Shield size={19} />
            </span>
            <div>
              <div style={{ fontWeight: 800, fontFamily: 'Plus Jakarta Sans, sans-serif', fontSize: 16, color: isProvider ? '#fff' : '#24132f' }}>
                Swasthya ID
              </div>
              <div style={{ fontSize: 11, color: isProvider ? '#b5e9d9' : '#704a83', fontWeight: 600 }}>
                {isProvider ? 'PROVIDER PORTAL' : 'PATIENT PORTAL'}
              </div>
            </div>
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
              background: isProvider ? 'rgba(255,255,255,0.06)' : '#f4eef8',
              fontSize: 12,
            }}
          >
            <div style={{ fontWeight: 700, color: isProvider ? '#fff' : '#24132f' }}>
              {session?.profile?.fullName || session?.user?.email}
            </div>
            <div style={{ opacity: 0.78, marginTop: 2 }}>
              {isProvider
                ? session?.profile?.hospital?.name
                : `Swasthya ID: ${session?.profile?.swasthyaId || ''}`}
            </div>
            <button
              className={`sw-btn sw-btn-sm ${isProvider ? 'sw-btn-outline-light' : 'sw-btn-ghost'}`}
              style={{ width: '100%', marginTop: 10 }}
              onClick={handleLogout}
            >
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </aside>

        <main className="sw-main">{children}</main>
      </div>
    </>
  );
}
