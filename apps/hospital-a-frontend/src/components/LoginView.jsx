import React, { useState } from 'react';
import {
  Activity,
  Building2,
  ChevronDown,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';

/**
 * LoginView renders the Hospital A two-panel clinical sign-in experience
 * preserving Dhading Valley General Hospital's navy-blue brand identity.
 */
export default function LoginView({
  username,
  password,
  loginError,
  busy = false,
  onUsernameChange,
  onPasswordChange,
  onSubmit,
}) {
  const [showPassword, setShowPassword] = useState(false);

  return (
    <div className="ha-login-shell">
      <div className="ha-login-panel ha-login-hero">
        <div className="ha-login-hero-inner">
          <div className="ha-login-badge-row">
            <div className="ha-brand-mark ha-brand-mark-lg" aria-hidden="true">
              <Building2 size={24} />
            </div>
            <span className="ha-login-eyebrow">Hospital Management System</span>
          </div>

          <h1 className="ha-login-title">Dhading Valley General Hospital</h1>
          <p className="ha-login-subtitle">Welcome to Hospital A HMS</p>
          <p className="ha-login-desc">
            Secure clinical workspace for authorized hospital staff to manage patient charts,
            consultations, diagnostic records, and verified Swasthya ID links.
          </p>

          <div className="ha-login-features" aria-label="Workspace capabilities">
            <div className="ha-login-feature">
              <div className="ha-login-feature-icon" aria-hidden="true">
                <Activity size={16} />
              </div>
              <div>
                <strong>Unified Clinical Charting</strong>
                <span>Visits, diagnoses, labs, imaging, prescriptions, and surgical basics.</span>
              </div>
            </div>
            <div className="ha-login-feature">
              <div className="ha-login-feature-icon" aria-hidden="true">
                <FileText size={16} />
              </div>
              <div>
                <strong>Diagnostic Archive</strong>
                <span>Upload and inspect patient PDFs, lab reports, and radiology images.</span>
              </div>
            </div>
            <div className="ha-login-feature">
              <div className="ha-login-feature-icon" aria-hidden="true">
                <ShieldCheck size={16} />
              </div>
              <div>
                <strong>Verified Interoperability</strong>
                <span>Optional Swasthya ID linking under patient consent and hospital governance.</span>
              </div>
            </div>
          </div>
        </div>

        <div className="ha-login-hero-footer">
          <Lock size={13} aria-hidden="true" />
          <span>Authorized hospital clinicians and records personnel only</span>
        </div>
      </div>

      <div className="ha-login-panel ha-login-form-side">
        <div className="ha-login-card">
          <div className="ha-login-card-header">
            <span className="ha-login-card-kicker">Staff Authentication</span>
            <h2>Sign in to clinical workspace</h2>
            <p>Enter your Hospital A staff credentials to access patient records.</p>
          </div>

          {loginError && (
            <div className="ha-alert ha-alert-err" role="alert">
              {loginError}
            </div>
          )}

          <form onSubmit={onSubmit} className="ha-login-form">
            <div className="ha-field">
              <label htmlFor="ha-user">Staff Username</label>
              <input
                id="ha-user"
                value={username}
                onChange={(e) => onUsernameChange(e.target.value)}
                autoComplete="username"
                placeholder="e.g. dr.bhattarai"
                required
              />
            </div>

            <div className="ha-field">
              <label htmlFor="ha-pass">Password</label>
              <div className="ha-input-with-action">
                <input
                  id="ha-pass"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter staff password"
                  required
                />
                <button
                  type="button"
                  className="ha-input-action"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <button type="submit" className="ha-btn ha-btn-primary ha-btn-lg ha-btn-block" disabled={busy}>
              {busy ? 'Signing In...' : 'Sign In to Hospital A HMS'}
            </button>
          </form>

          <details className="ha-demo-disclosure">
            <summary>
              <span>Development / Demo Staff Account</span>
              <ChevronDown size={14} aria-hidden="true" />
            </summary>
            <div className="ha-demo-disclosure-body">
              <div>
                Demo Username: <code>dr.bhattarai</code>
              </div>
              <div className="ha-muted-sm">
                Refer to <code>docs/DEMO_GUIDE.md</code> for the seeded local demo password.
              </div>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
