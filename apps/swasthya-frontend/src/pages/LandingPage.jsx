import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, FileLock2, QrCode, Search, Shield, Stethoscope, UserCheck } from 'lucide-react';
import { LanguageSwitcher } from '../components/LanguageSwitcher.jsx';
import { useI18n } from '../i18n/index.jsx';

export function LandingPage() {
  const { t } = useI18n();

  return (
    <div className="sw-landing">
      <section className="sw-hero">
        <div className="sw-hero-inner">
          <div className="sw-topbar">
            <div className="sw-logo">
              <span className="sw-logo-mark"><Shield size={20} /></span>
              {t('app.brand')}
            </div>
            <div className="sw-row">
              <LanguageSwitcher variant="dark" />
              <Link to="/login" className="sw-btn sw-btn-outline-light sw-btn-sm">{t('landing.signIn')}</Link>
              <Link to="/register" className="sw-btn sw-btn-mint sw-btn-sm">{t('landing.createPatientId')}</Link>
            </div>
          </div>

          <span className="sw-badge" style={{ background: 'rgba(98,201,180,0.18)', color: '#b5e9d9', marginBottom: 16 }}>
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
      </section>

      <section className="sw-role-grid">
        <div className="sw-card" style={{ padding: 26 }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-plum"><UserCheck size={13} /> {t('landing.patientCardBadge')}</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>{t('landing.patientCardTitle')}</h2>
          <p style={{ color: '#625b6b', margin: '0 0 18px' }}>{t('landing.patientCardDesc')}</p>
          <Link to="/login?role=PATIENT" className="sw-btn sw-btn-primary">
            {t('landing.openPatientPortal')} <ArrowRight size={15} />
          </Link>
        </div>

        <div className="sw-card" style={{ padding: 26, borderTop: '4px solid #62c9b4' }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-mint"><Stethoscope size={13} /> {t('landing.providerCardBadge')}</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>{t('landing.providerCardTitle')}</h2>
          <p style={{ color: '#625b6b', margin: '0 0 18px' }}>{t('landing.providerCardDesc')}</p>
          <Link to="/login?role=PROVIDER" className="sw-btn sw-btn-mint">
            {t('landing.openProviderPortal')} <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <section className="sw-feature-grid">
        <div className="sw-card">
          <QrCode size={22} color="#49265c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>{t('landing.flowATitle')}</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>{t('landing.flowADesc')}</p>
        </div>
        <div className="sw-card">
          <Search size={22} color="#49265c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>{t('landing.flowBTitle')}</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>{t('landing.flowBDesc')}</p>
        </div>
        <div className="sw-card">
          <Building2 size={22} color="#1d7f6c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>{t('landing.independentDbsTitle')}</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>
            {t('landing.independentDbsDescPrefix')}
            <code>swasthya_hospital_a</code>
            {t('landing.independentDbsDescMid')}
            <code>swasthya_hospital_b</code>
            {t('landing.independentDbsDescSuffix')}
          </p>
        </div>
        <div className="sw-card">
          <FileLock2 size={22} color="#1d7f6c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>{t('landing.oneConsentTitle')}</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>{t('landing.oneConsentDesc')}</p>
        </div>
      </section>

      <footer style={{ textAlign: 'center', padding: '0 24px 36px', color: '#898293', fontSize: 12.5 }}>
        <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
        {t('landing.footerNoticePrefix')}
        <strong>{t('landing.footerNoticeBold')}</strong>
        {t('landing.footerNoticeSuffix')}
      </footer>
    </div>
  );
}
