import { config } from './config/index.js';
import { createApp } from './app.js';
import { expireStaleEmergencySessions } from './services/emergencyService.js';

const app = createApp();

// Periodically expire elapsed 30-minute emergency sessions and record audit events
const expirySweepTimer = setInterval(() => {
  expireStaleEmergencySessions().catch((err) => {
    console.error('[Emergency Expiry Sweep Error]', err?.message || err);
  });
}, 60 * 1000);
expirySweepTimer.unref();

app.listen(config.port, config.host, () => {
  console.log(`[Swasthya ID Backend] listening on http://${config.host}:${config.port}`);
  if (config.otp.exposeDemoOtp) {
    console.log('[Swasthya ID Backend] OTP running in DEVELOPMENT DEMO mode (never enable in production).');
  }
});
