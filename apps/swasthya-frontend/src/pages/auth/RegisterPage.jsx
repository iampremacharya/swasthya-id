import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Shield } from 'lucide-react';
import { LanguageSwitcher } from '../../components/LanguageSwitcher.jsx';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useI18n } from '../../i18n/index.jsx';

export function RegisterPage() {
  const { registerPatient } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    dateOfBirth: '1995-01-15',
    gender: 'OTHER',
    phone: '+977-98',
    bloodGroup: 'O+',
    address: '',
    emergencyAccessEnabled: false,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await registerPatient(form);
      navigate('/patient');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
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
        <div className="sw-auth-card" style={{ maxWidth: 560 }}>
          <div className="sw-between" style={{ alignItems: 'center', marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 21 }}>{t('auth.registerTitle')}</h2>
              <div className="sw-muted" style={{ marginTop: 2 }}>{t('auth.registerSubtitle')}</div>
            </div>
            <LanguageSwitcher variant="light" compact />
          </div>

          {error && <div className="sw-alert sw-alert-danger" role="alert" style={{ marginBottom: 14 }}>{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="sw-grid-2" style={{ gap: 10 }}>
              <div className="sw-field">
                <label htmlFor="reg-name">{t('auth.fullName')}</label>
                <input id="reg-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
              </div>
              <div className="sw-field">
                <label htmlFor="reg-email">{t('auth.email')}</label>
                <input id="reg-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </div>
              <div className="sw-field">
                <label htmlFor="reg-pass">{t('auth.passwordMin')}</label>
                <div className="sw-input-wrap">
                  <input
                    id="reg-pass"
                    type={showPassword ? 'text' : 'password'}
                    minLength={8}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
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
              <div className="sw-field">
                <label htmlFor="reg-phone">{t('auth.phoneOtp')}</label>
                <input id="reg-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
              </div>
              <div className="sw-field">
                <label htmlFor="reg-dob">{t('auth.dob')}</label>
                <input id="reg-dob" type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
              </div>
              <div className="sw-field">
                <label htmlFor="reg-gender">{t('auth.gender')}</label>
                <select id="reg-gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                  <option value="FEMALE">{t('auth.genderOptions.FEMALE')}</option>
                  <option value="MALE">{t('auth.genderOptions.MALE')}</option>
                  <option value="OTHER">{t('auth.genderOptions.OTHER')}</option>
                  <option value="PREFER_NOT_TO_SAY">{t('auth.genderOptions.PREFER_NOT_TO_SAY')}</option>
                </select>
              </div>
            </div>

            <div className="sw-grid-2" style={{ gap: 10 }}>
              <div className="sw-field">
                <label htmlFor="reg-blood">{t('auth.bloodGroup')}</label>
                <input id="reg-blood" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} placeholder={t('auth.bloodGroupPlaceholder')} />
              </div>
              <div className="sw-field">
                <label htmlFor="reg-addr">{t('auth.address')}</label>
                <input id="reg-addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </div>

            <div
              style={{
                border: '1px solid #e4dde9',
                borderRadius: 10,
                padding: 12,
                background: '#faf9fc',
                marginBottom: 14,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13, color: '#24132f', marginBottom: 4 }}>
                {t('auth.emergencyPrefTitle')}
              </div>
              <p className="sw-muted" style={{ margin: '0 0 8px', fontSize: 12 }}>
                {t('auth.emergencyPrefDesc')}
              </p>
              <div className="sw-row" style={{ gap: 14 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
                  <input
                    type="radio"
                    name="emergencyAccessEnabled"
                    checked={!form.emergencyAccessEnabled}
                    onChange={() => setForm({ ...form, emergencyAccessEnabled: false })}
                  />
                  <span><strong>{t('common.disabled')}</strong> {t('auth.recommendedDefault')}</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
                  <input
                    type="radio"
                    name="emergencyAccessEnabled"
                    checked={form.emergencyAccessEnabled}
                    onChange={() => setForm({ ...form, emergencyAccessEnabled: true })}
                  />
                  <span><strong>{t('common.enabled')}</strong></span>
                </label>
              </div>
            </div>

            <button type="submit" className="sw-btn sw-btn-primary" style={{ width: '100%' }} disabled={busy}>
              {busy ? t('auth.creatingAccount') : t('auth.registerTitle')}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 14, marginBottom: 0 }} className="sw-muted">
            {t('auth.alreadyRegistered')} <Link to="/login"><strong>{t('auth.signInLink')}</strong></Link>
          </p>
        </div>
      </section>
    </div>
  );
}
