import { config } from './config/index.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(config.port, config.host, () => {
  console.log(`[Swasthya ID Backend] listening on http://${config.host}:${config.port}`);
  if (config.otp.exposeDemoOtp) {
    console.log('[Swasthya ID Backend] OTP running in DEVELOPMENT DEMO mode (never enable in production).');
  }
});
