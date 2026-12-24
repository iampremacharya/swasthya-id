import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Shield } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';

export function RegisterPage() {
  const { registerPatient } = useAuth();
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
  });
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
    <div className="sw-auth-page">
      <div className="sw-auth-card" style={{ maxWidth: 540 }}>
        <Link to="/" className="sw-row" style={{ marginBottom: 16, textDecoration: 'none' }}>
          <span className="sw-logo-mark" style={{ background: '#24132f', color: '#62c9b4' }}><Shield size={19} /></span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 18, color: '#24132f' }}>Create Swasthya ID</div>
            <div className="sw-muted">Register a synthetic demo patient account</div>
          </div>
        </Link>

        {error && <div className="sw-alert sw-alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="sw-grid-2" style={{ gap: 10 }}>
            <div className="sw-field">
              <label htmlFor="reg-name">Full Name</label>
              <input id="reg-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-email">Email</label>
              <input id="reg-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-pass">Password (min 8 chars)</label>
              <input id="reg-pass" type="password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-phone">Phone (for OTP demo channel)</label>
              <input id="reg-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-dob">Date of Birth</label>
              <input id="reg-dob" type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} required />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-gender">Gender</label>
              <select id="reg-gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
              </select>
            </div>
          </div>
          <div className="sw-grid-2" style={{ gap: 10 }}>
            <div className="sw-field">
              <label htmlFor="reg-blood">Blood Group</label>
              <input id="reg-blood" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} placeholder="e.g. O+" />
            </div>
            <div className="sw-field">
              <label htmlFor="reg-addr">Address</label>
              <input id="reg-addr" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Creating...' : 'Create Swasthya ID'}
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 14, marginBottom: 0 }} className="sw-muted">
          Already registered? <Link to="/login"><strong>Sign in</strong></Link>
        </p>
      </div>
    </div>
  );
}
