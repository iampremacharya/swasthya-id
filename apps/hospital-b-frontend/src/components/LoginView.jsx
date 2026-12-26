import React, { useState } from 'react';
import {
  ChevronDown,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileImage,
  HeartPulse,
  Lock,
  ShieldCheck,
} from 'lucide-react';

/**
 * LoginView retains KMCH CareOS's two-panel teal/green design while removing
 * developer-oriented infrastructure details from the clinician sign-in flow.
 */
export default function LoginView({
  email,
  password,
  loginError,
  busy = false,
  onEmailChange,
  onPasswordChange,
  onSubmit,
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="hb-login">
      <div className="hb-login-hero">
        <div className="hb-login-hero-inner">
          <div className="hb-login-brand">
            <div className="hb-login-logo" aria-hidden="true">
              <HeartPulse size={26} />
            </div>
            <div>
              <div className="hb-login-kicker">KMCH CareOS</div>
              <div className="hb-login-subbrand">Hospital B Clinical Platform</div>
            </div>
          </div>

          <h1 className="hb-login-title">Kathmandu Metro Care Hospital</h1>
          <p className="hb-login-desc">
            Integrated clinical workstation for physicians, specialists, and care teams to review
            longitudinal encounters, laboratory studies, diagnostic imaging, medication orders, and
            verified Swasthya ID links.
          </p>

          <div className="hb-login-highlights" aria-label="Hospital B workspace features">
            <div className="hb-login-highlight">
              <ClipboardCheck size={17} aria-hidden="true" />
              <div>
                <strong>Structured Clinical Charting</strong>
                <span>Organized encounters, conditions, lab trends, and medication orders.</span>
              </div>
            </div>
            <div className="hb-login-highlight">
              <FileImage size={17} aria-hidden="true" />
              <div>
                <strong>Reports & Medical Imaging</strong>
                <span>Dedicated PDF document and diagnostic image preview workflow.</span>
              </div>
            </div>
            <div className="hb-login-highlight">
              <ShieldCheck size={17} aria-hidden="true" />
              <div>
                <strong>Consent-Based Continuity</strong>
                <span>Hospital-owned care records with optional patient-verified Swasthya ID links.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="hb-login-hero-footer">
          <Lock size={13} aria-hidden="true" />
          <span>Authorized Kathmandu Metro Care Hospital clinicians only</span>
        </div>
      </div>

      <div className="hb-login-form-wrap">
        <div className="hb-login-card">
          <div className="hb-login-card-head">
            <span className="hb-login-card-eyebrow">Clinician Portal</span>
            <h2>Clinician Sign In</h2>
            <p>Sign in with your Hospital B clinician account to open KMCH CareOS.</p>
          </div>

          {loginError && (
            <div className="hb-alert hb-alert-err" role="alert">
              {loginError}
            </div>
          )}

          <form onSubmit={onSubmit}>
            <div className="hb-field">
              <label htmlFor="hb-email">Clinician Email</label>
              <input
                id="hb-email"
                type="email"
                value={email}
                onChange={(e) => onEmailChange(e.target.value)}
                autoComplete="username"
                placeholder="name@kmch.demo"
                required
              />
            </div>

            <div className="hb-field">
              <label htmlFor="hb-pass">Password</label>
              <div className="hb-input-with-action">
                <input
                  id="hb-pass"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter clinician password"
                  required
                />
                <button
                  type="button"
                  className="hb-input-action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button type="submit" className="hb-btn hb-btn-teal hb-btn-lg hb-btn-block" disabled={busy}>
              {busy ? 'Signing In...' : 'Enter KMCH Workstation'}
            </button>
          </form>

          <details className="hb-demo-disclosure">
            <summary>
              <span>Development / Demo Clinician Account</span>
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="hb-demo-disclosure-body">
              <div>
                Demo Email: <code>dr.adhikari@kmch.demo</code>
              </div>
              <div className="hb-muted-sm">
                See <code>docs/DEMO_GUIDE.md</code> for seeded demo credentials.
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
