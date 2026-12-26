import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileLock2,
  FolderSync,
  Lock,
  QrCode,
  Search,
  Shield,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCheck,
} from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher.jsx';
import { useI18n } from '../i18n/index.jsx';

export function LandingPage() {
  const { t } = useI18n();

  return (
    <div className="sw-landing">
      <section className="sw-hero">
        <div className="sw-hero-inner">
          <header className="sw-topbar">
            <Link to="/" className="sw-logo">
              <span className="sw-logo-mark"><Shield size={20} /></span>
              <span>{t('app.brand')}</span>
            </Link>

            <nav className="sw-landing-nav" aria-label="Landing sections">
              <a href="#problem" className="sw-landing-anchor">{t('landing.navHowItWorks')}</a>
              <a href="#safeguards" className="sw-landing-anchor">{t('landing.navSecurity')}</a>
              <a href="#portals" className="sw-landing-anchor">{t('landing.navPortals')}</a>
            </nav>

            <div className="sw-row">
              <LanguageSwitcher variant="dark" />
              <Link to="/login" className="sw-btn sw-btn-outline-light sw-btn-sm">{t('landing.signIn')}</Link>
              <Link to="/register" className="sw-btn sw-btn-mint sw-btn-sm">{t('landing.createPatientId')}</Link>
            </div>
          </header>

          <div className="sw-hero-layout">
            <div>
              <span className="sw-badge" style={{ background: 'rgba(98,201,180,0.2)', color: '#b5e9d9', marginBottom: 16 }}>
                {t('landing.heroBadge')}
              </span>
              <h1>{t('landing.heroTitle')}</h1>
              <p className="sw-hero-sub">{t('landing.heroSubtitle')}</p>
              <div className="sw-row">
                <Link to="/login" className="sw-btn sw-btn-mint">
                  {t('landing.launchPortal')} <ArrowRight size={16} />
                </Link>
                <Link to="/register" className="sw-btn sw-btn-outline-light">
                  {t('landing.registerAsPatient')}
                </Link>
              </div>
            </div>

            <div className="sw-hero-summary-card" aria-label={t('landing.safeguardsTitle')}>
              <div className="sw-hero-stat-row">
                <ShieldCheck size={18} />
                <div>
                  <strong>{t('landing.safeguard1Title')}</strong>
                  <span>{t('landing.safeguard1Desc')}</span>
                </div>
              </div>
              <div className="sw-hero-stat-row">
                <Lock size={18} />
                <div>
                  <strong>{t('landing.safeguard2Title')}</strong>
                  <span>{t('landing.safeguard2Desc')}</span>
                </div>
              </div>
              <div className="sw-hero-stat-row">
                <Siren size={18} />
                <div>
                  <strong>{t('landing.safeguard3Title')}</strong>
                  <span>{t('landing.safeguard3Desc')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="portals" className="sw-role-grid">
        <div className="sw-card" style={{ padding: 26 }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-plum"><UserCheck size={13} /> {t('landing.patientCardBadge')}</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>{t('landing.patientCardTitle')}</h2>
          <p style={{ color: '#5c5566', margin: '0 0 18px' }}>{t('landing.patientCardDesc')}</p>
          <Link to="/login?role=PATIENT" className="sw-btn sw-btn-primary">
            {t('landing.openPatientPortal')} <ArrowRight size={15} />
          </Link>
        </div>

        <div className="sw-card" style={{ padding: 26, borderTop: '4px solid #62c9b4' }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-mint"><Stethoscope size={13} /> {t('landing.providerCardBadge')}</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>{t('landing.providerCardTitle')}</h2>
          <p style={{ color: '#5c5566', margin: '0 0 18px' }}>{t('landing.providerCardDesc')}</p>
          <Link to="/login?role=PROVIDER" className="sw-btn sw-btn-mint">
            {t('landing.openProviderPortal')} <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <section id="problem" className="sw-section">
        <div className="sw-section-inner">
          <div className="sw-section-head">
            <span className="sw-badge sw-badge-plum">{t('landing.problemEyebrow')}</span>
            <h2>{t('landing.problemTitle')}</h2>
            <p>{t('landing.problemDesc')}</p>
          </div>

          <div className="sw-grid-3">
            <div className="sw-card">
              <Building2 size={21} color="#49265c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.problemCard1Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.problemCard1Desc')}</p>
            </div>
            <div className="sw-card">
              <Activity size={21} color="#49265c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.problemCard2Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.problemCard2Desc')}</p>
            </div>
            <div className="sw-card">
              <FolderSync size={21} color="#1d7f6c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.problemCard3Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.problemCard3Desc')}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sw-section-alt">
        <div className="sw-section-inner">
          <div className="sw-section-head">
            <h2>{t('landing.howTitle')}</h2>
            <p>{t('landing.howSubtitle')}</p>
          </div>

          <div className="sw-feature-grid">
            <div className="sw-card">
              <QrCode size={22} color="#49265c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.flowATitle')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.flowADesc')}</p>
            </div>
            <div className="sw-card">
              <Search size={22} color="#49265c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.flowBTitle')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.flowBDesc')}</p>
            </div>
            <div className="sw-card">
              <Building2 size={22} color="#1d7f6c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.independentDbsTitle')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>
                {t('landing.independentDbsDescPrefix')}
                <code>swasthya_hospital_a</code>
                {t('landing.independentDbsDescMid')}
                <code>swasthya_hospital_b</code>
                {t('landing.independentDbsDescSuffix')}
              </p>
            </div>
            <div className="sw-card">
              <FileLock2 size={22} color="#1d7f6c" />
              <h3 style={{ marginTop: 10, marginBottom: 6, fontSize: 16 }}>{t('landing.oneConsentTitle')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.oneConsentDesc')}</p>
            </div>
          </div>

          <div className="sw-steps-rail">
            <div className="sw-step-tile">
              <span className="sw-step-num">1</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#24132f' }}>{t('landing.stepShare1')}</span>
            </div>
            <div className="sw-step-tile">
              <span className="sw-step-num">2</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#24132f' }}>{t('landing.stepShare2')}</span>
            </div>
            <div className="sw-step-tile">
              <span className="sw-step-num">3</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#24132f' }}>{t('landing.stepShare3')}</span>
            </div>
            <div className="sw-step-tile">
              <span className="sw-step-num">4</span>
              <span style={{ fontSize: 13.5, fontWeight: 600, color: '#24132f' }}>{t('landing.stepShare4')}</span>
            </div>
          </div>
        </div>
      </section>

      <section id="safeguards" className="sw-section">
        <div className="sw-section-inner">
          <div className="sw-section-head">
            <h2>{t('landing.safeguardsTitle')}</h2>
            <p>{t('landing.safeguardsSubtitle')}</p>
          </div>

          <div className="sw-grid-2">
            <div className="sw-card">
              <h3 style={{ fontSize: 15.5, marginBottom: 6 }}>{t('landing.safeguard1Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.safeguard1Desc')}</p>
            </div>
            <div className="sw-card">
              <h3 style={{ fontSize: 15.5, marginBottom: 6 }}>{t('landing.safeguard2Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.safeguard2Desc')}</p>
            </div>
            <div className="sw-card">
              <h3 style={{ fontSize: 15.5, marginBottom: 6 }}>{t('landing.safeguard3Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.safeguard3Desc')}</p>
            </div>
            <div className="sw-card">
              <h3 style={{ fontSize: 15.5, marginBottom: 6 }}>{t('landing.safeguard4Title')}</h3>
              <p className="sw-muted" style={{ margin: 0 }}>{t('landing.safeguard4Desc')}</p>
            </div>
          </div>
        </div>
      </section>

      <footer style={{ textAlign: 'center', padding: '18px 24px 36px', color: '#7a7385', fontSize: 12.5, borderTop: '1px solid #e4dde9', background: '#ffffff' }}>
        <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 5, color: '#1d7f6c' }} />
        {t('landing.footerNoticePrefix')}
        <strong>{t('landing.footerNoticeBold')}</strong>
        {t('landing.footerNoticeSuffix')}
      </footer>
    </div>
  );
}
