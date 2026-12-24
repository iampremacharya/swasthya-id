import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';

export function LoginPage() {
  const { login } = useAuth();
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
        <Link to="/" className="sw-row" style={{ marginBottom: 18, textDecoration: 'none' }}>
          <span className="sw-logo-mark" style={{ background: '#24132f', color: '#62c9b4' }}>
            <Shield size={19} />
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#24132f', fontFamily: 'Plus Jakarta Sans, sans-serif' }}>
              Swasthya ID
            </div>
            <div className="sw-muted">Sign in to Patient or Provider Portal</div>
          </div>
        </Link>

        {error && <div className="sw-alert sw-alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="sw-field">
            <label htmlFor="login-email">Email</label>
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
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" style={{ width: '100%' }} disabled={submitting}>
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <div className="sw-alert sw-alert-info" style={{ marginTop: 18, flexDirection: 'column', gap: 6 }}>
          <strong style={{ fontSize: 12 }}>Local Synthetic Demo Accounts</strong>
          <div className="sw-row" style={{ gap: 6 }}>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('aarav.patient@demo.swasthya.test')}
            >
              Patient: SW-10001
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('dr.adhiraj@hospital-b.demo.swasthya.test')}
            >
              Doctor (Hospital B)
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              onClick={() => setEmail('dr.bhattarai@hospital-a.demo.swasthya.test')}
            >
              Doctor (Hospital A)
            </button>
          </div>
          <div className="sw-muted" style={{ fontSize: 11.5 }}>
            Seeded local-only password is documented in <code>docs/DEMO_GUIDE.md</code>. Never use real patient data.
          </div>
        </div>

        <p style={{ textAlign: 'center', marginTop: 18, marginBottom: 0 }} className="sw-muted">
          New patient? <Link to="/register"><strong>Create your Swasthya ID</strong></Link>
        </p>
      </div>
    </div>
  );
}
