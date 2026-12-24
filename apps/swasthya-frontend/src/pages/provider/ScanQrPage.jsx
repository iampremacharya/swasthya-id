import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import jsQR from 'jsqr';
import { Camera, ScanLine, ShieldCheck, Upload } from 'lucide-react';
import { api } from '../../services/api.js';

export function ScanQrPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [tokenInput, setTokenInput] = useState(params.get('token') || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const stopCamera = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => () => stopCamera(), []);

  async function claimToken(raw) {
    if (!raw || !raw.trim()) return;
    setError('');
    setBusy(true);
    stopCamera();
    try {
      const data = await api('/api/share-sessions/claim-qr', {
        method: 'POST',
        body: JSON.stringify({ token: raw.trim() }),
      });
      navigate(`/provider/sessions/${data.sessionId}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function startCamera() {
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanning(true);
      setTimeout(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const tick = () => {
          if (!videoRef.current || !streamRef.current) return;
          if (videoRef.current.readyState === videoRef.current.HAVE_ENOUGH_DATA) {
            canvas.width = videoRef.current.videoWidth;
            canvas.height = videoRef.current.videoHeight;
            ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(imgData.data, imgData.width, imgData.height);
            if (code?.data) {
              setTokenInput(code.data);
              claimToken(code.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      }, 100);
    } catch {
      setError('Camera unavailable or permission denied. Upload a QR screenshot or paste the share URL/token below.');
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      if (code?.data) {
        setTokenInput(code.data);
        claimToken(code.data);
      } else {
        setError('Could not detect a valid QR code in that image.');
      }
    };
    img.src = url;
  }

  return (
    <div className="sw-stack">
      <div>
        <span className="sw-badge sw-badge-plum" style={{ marginBottom: 6 }}>Flow A — Patient-Initiated QR</span>
        <h1 style={{ fontSize: 25 }}>Scan Patient Sharing QR</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Scanning binds your authenticated provider identity and triggers an OTP to the patient.
          No records are returned until the patient verifies OTP and explicitly approves.
        </p>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      <div className="sw-grid-2">
        <div className="sw-card sw-stack" style={{ gap: 12 }}>
          <h2 style={{ fontSize: 17 }}>Camera or Image Scanner</h2>
          {scanning ? (
            <>
              <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 12, background: '#19121f' }} />
              <button type="button" className="sw-btn sw-btn-ghost" onClick={stopCamera}>Stop Camera</button>
            </>
          ) : (
            <div className="sw-stack" style={{ gap: 10 }}>
              <button type="button" className="sw-btn sw-btn-primary" onClick={startCamera}>
                <Camera size={16} /> Start Camera QR Scanner
              </button>
              <label className="sw-btn sw-btn-ghost" style={{ cursor: 'pointer' }}>
                <Upload size={16} /> Upload QR Code Image
                <input type="file" accept="image/*" onChange={handleImageUpload} style={{ display: 'none' }} />
              </label>
            </div>
          )}
        </div>

        <form
          className="sw-card sw-stack"
          style={{ gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault();
            claimToken(tokenInput);
          }}
        >
          <h2 style={{ fontSize: 17 }}>Paste Share URL or Opaque Token</h2>
          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="qr-token-input">QR Link or Token</label>
            <textarea
              id="qr-token-input"
              rows={4}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="http://localhost:5173/provider/scan?token=..."
              required
            />
          </div>
          <div className="sw-alert sw-alert-info">
            <ShieldCheck size={16} style={{ flexShrink: 0 }} />
            <span>QR scanning alone NEVER unlocks clinical records. The patient receives an OTP and approval prompt.</span>
          </div>
          <button type="submit" className="sw-btn sw-btn-mint" disabled={busy || !tokenInput.trim()}>
            <ScanLine size={16} /> {busy ? 'Verifying QR...' : 'Claim QR & Send Patient OTP'}
          </button>
        </form>
      </div>
    </div>
  );
}
