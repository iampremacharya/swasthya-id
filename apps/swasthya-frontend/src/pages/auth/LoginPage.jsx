import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { LanguageSwitcher } from '../../components/LanguageSwitcher.jsx';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useI18n } from '../../i18n/index.jsx';

export function LoginPage() {
  const { login } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const suggestedRole = params.get('role');
  const nextPath = params.get('next');

  const [email, setEmail] = useState(
    suggestedRole === 'PROVIDER'
      ? 'dr.adhiraj@hospital-b.demo.swasthya.test'
      : 'aarav.patient@demo.swasthya.test'
  );
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const data = await login(email, password);
      if (nextPath && nextPath.startsWith('/')) {
        navigate(nextPath);
      } else if (data.user.role === 'PROVIDER') {
        navigate('/provider');
      } else {
        navigate('/patient');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="sw-auth-page">
      <div className="sw-auth-card">
        <div className="sw-between" style={{ alignItems: 'center', marginBottom: 18 }}>
          <Link to="/" className="sw-row" style={{ textDecoration: 'none' }}>
            <span className="sw-logo-mark" style={{ background: '#24132f', color: '#62c9b4' }}>
              <Shield size={19} />
            </span>
            <div>
              <div style={{ fontWeight: 800, fontSize: 18, color: '#24132f', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
                {t('app.brand')}
              </div>
              <div className="sw-muted">{t('auth.loginSubtitle')}</div>
            </div>
          </Link>
          <LanguageSwitcher variant="light" compact />
        </div>

        {error && <div className="sw-alert sw-alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="sw-field">
            <label htmlFor="login-email">{t('auth.email')}</label>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>
          <div className="sw-field">
            <label htmlFor="login-password">{t('auth.password')}</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t('auth.passwordPlaceholder')}
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? t('auth.signingIn') : t('auth.signIn')}
          </button>
        </form>

        <div className="sw-alert sw-alert-info" style={{ marginTop: 18, flexDirection: 'column', gap: 6 }}>
          <strong style={{ fontSize: 12 }}>{t('auth.demoAccountsTitle')}</strong>
          <div className="sw-row" style={{ gap: 6 }}>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('aarav.patient@demo.swasthya.test')}
            >
              {t('auth.demoPatientBtn')}
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('dr.adhiraj@hospital-b.demo.swasthya.test')}
            >
              {t('auth.demoDoctorBBtn')}
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('dr.bhattarai@hospital-a.demo.swasthya.test')}
            >
              {t('auth.demoDoctorABtn')}
            </button>
          </div>
          <div className="sw-muted" style={{ fontSize: 11.5 }}>
            {t('auth.demoPasswordHintPrefix')}
            <code>docs/DEMO_GUIDE.md</code>
            {t('auth.demoPasswordHintSuffix')}
          </div>
        </div>

        <p style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }} className="sw-muted">
          {t('auth.newPatient')} <Link to="/register"><strong>{t('auth.createYourId')}</strong></Link>
        </p>
      </div>
    </div>
  );
}
