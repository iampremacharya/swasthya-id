import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ChevronDown, Eye, EyeOff, Shield } from 'lucide-react';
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
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="sw-auth-shell">
      <section className="sw-auth-hero">
        <div className="sw-auth-hero-inner">
          <div className="sw-between" style={{ alignItems: 'center' }}>
            <Link to="/" className="sw-logo">
              <span className="sw-logo-mark"><Shield size={20} /></span>
              <span>{t('app.brand')}</span>
            </Link>
            <LanguageSwitcher variant="dark" compact />
          </div>

          <h1>{t('auth.heroHeading')}</h1>
          <p>{t('auth.heroBody')}</p>

          <div className="sw-auth-points">
            <div className="sw-auth-point">
              <CheckCircle2 size={16} />
              <span>{t('auth.heroPoint1')}</span>
            </div>
            <div className="sw-auth-point">
              <CheckCircle2 size={16} />
              <span>{t('auth.heroPoint2')}</span>
            </div>
            <div className="sw-auth-point">
              <CheckCircle2 size={16} />
              <span>{t('auth.heroPoint3')}</span>
            </div>
          </div>
        </div>

        <div style={{ marginTop: 28 }}>
          <Link to="/" className="sw-btn sw-btn-outline-light sw-btn-sm">
            <ArrowLeft size={14} /> {t('auth.backToHome')}
          </Link>
        </div>
      </section>

      <section className="sw-auth-form-side">
        <div className="sw-auth-card" style={{ maxWidth: 460 }}>
          <div className="sw-between" style={{ alignItems: 'center', marginBottom: 18 }}>
            <div>
              <h2 style={{ fontSize: 22 }}>{t('auth.signIn')}</h2>
              <div className="sw-muted" style={{ marginTop: 2 }}>{t('auth.loginSubtitle')}</div>
            </div>
            <LanguageSwitcher variant="light" compact />
          </div>

          {error && <div className="sw-alert sw-alert-danger" role="alert" style={{ marginBottom: 14 }}>{error}</div>}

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
              <div className="sw-input-wrap">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('auth.passwordPlaceholder')}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="sw-input-icon-btn"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button type="submit" className="sw-btn sw-btn-primary" style={{ width: '100%' }} disabled={submitting}>
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>

          <details className="sw-demo-details" open>
            <summary>
              <span>{t('auth.demoAccountsTitle')}</span>
              <ChevronDown size={14} />
            </summary>
            <div className="sw-demo-details-body">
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
          </details>

          <p style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }} className="sw-muted">
            {t('auth.newPatient')} <Link to="/register"><strong>{t('auth.createYourId')}</strong></Link>
          </p>
        </div>
      </section>
    </div>
  );
}
