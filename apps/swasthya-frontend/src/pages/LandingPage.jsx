import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CheckCircle2, FileLock2, QrCode, Search, Shield, Stethoscope, UserCheck } from 'lucide-react';

export function LandingPage() {
  return (
    <div className="sw-landing">
      <section className="sw-hero">
        <div className="sw-hero-inner">
          <div className="sw-topbar">
            <div className="sw-logo">
              <span className="sw-logo-mark"><Shield size={20} /></span>
              Swasthya ID
            </div>
            <div className="sw-row">
              <Link to="/login" className="sw-btn sw-btn-outline-light sw-btn-sm">Sign In</Link>
              <Link to="/register" className="sw-btn sw-btn-mint sw-btn-sm">Create Patient ID</Link>
            </div>
          </div>

          <span className="sw-badge" style={{ background: 'rgba(98,201,180,0.18)', color: '#b5e9d9', marginBottom: 16 }}>
            Synthetic Interoperability MVP · Three Independent Systems
          </span>
          <h1>One health identity. Multiple independent hospitals. Patient-controlled access.</h1>
          <p className="sw-hero-sub">
            Patients keep full control over who reads their medical records across independent participating hospitals.
            Share via Patient-Initiated QR or review Provider-Initiated requests — both protected by OTP verification,
            explicit consent, scoped authorization, and instant revocation.
          </p>
          <div className="sw-row">
            <Link to="/login" className="sw-btn sw-btn-mint">
              Launch Swasthya ID Portal <ArrowRight size={16} />
            </Link>
            <Link to="/register" className="sw-btn sw-btn-outline-light">
              Register as Patient
            </Link>
          </div>
        </div>
      </section>

      <section className="sw-role-grid">
        <div className="sw-card" style={{ padding: 26 }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-plum"><UserCheck size={13} /> Patient Portal</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>You own every access decision</h2>
          <p style={{ color: '#625b6b', margin: '0 0 18px' }}>
            View records aggregated from Swasthya ID, Hospital A, and Hospital B. Generate a time-limited QR code
            (Flow A), verify incoming doctor requests with OTP (Flow B), and revoke access anytime.
          </p>
          <Link to="/login?role=PATIENT" className="sw-btn sw-btn-primary">
            Open Patient Portal <ArrowRight size={15} />
          </Link>
        </div>

        <div className="sw-card" style={{ padding: 26, borderTop: '4px solid #62c9b4' }}>
          <div className="sw-row" style={{ marginBottom: 12 }}>
            <span className="sw-badge sw-badge-mint"><Stethoscope size={13} /> Provider Portal</span>
          </div>
          <h2 style={{ fontSize: 21, marginBottom: 8 }}>Scoped, audited clinical retrieval</h2>
          <p style={{ color: '#625b6b', margin: '0 0 18px' }}>
            Scan a patient&apos;s opaque sharing QR code or request records by Swasthya ID. Records are pulled over
            authenticated FHIR R4 subset APIs only after explicit patient OTP verification and approval.
          </p>
          <Link to="/login?role=PROVIDER" className="sw-btn sw-btn-mint">
            Open Provider Portal <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <section className="sw-feature-grid">
        <div className="sw-card">
          <QrCode size={22} color="#49265c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>Flow A: Patient-Initiated QR</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>
            Patient selects sources, categories, dates, and duration. QR stores only an opaque token hash — never medical data.
          </p>
        </div>
        <div className="sw-card">
          <Search size={22} color="#49265c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>Flow B: Doctor Request</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>
            Doctor searches Swasthya ID and declares purpose and scope. Access stays locked until OTP and approval.
          </p>
        </div>
        <div className="sw-card">
          <Building2 size={22} color="#1d7f6c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>Independent Hospital DBs</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>
            Hospital A (:4101 / <code>swasthya_hospital_a</code>) and Hospital B (:4102 / <code>swasthya_hospital_b</code>) retain distinct schemas and APIs.
          </p>
        </div>
        <div className="sw-card">
          <FileLock2 size={22} color="#1d7f6c" />
          <h3 style={{ marginTop: 10, fontSize: 16 }}>One Consent Engine</h3>
          <p className="sw-muted" style={{ marginBottom: 0 }}>
            Every read enforces identity, OTP, explicit approval, source & category scope, expiry, revocation, and audit logs.
          </p>
        </div>
      </section>

      <footer style={{ textAlign: 'center', padding: '0 24px 36px', color: '#898293', fontSize: 12.5 }}>
        <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
        Hackathon MVP using <strong>synthetic demo records only</strong>. Not for real clinical care or production deployment.
      </footer>
    </div>
  );
}
