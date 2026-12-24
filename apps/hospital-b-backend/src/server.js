import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp();

app.listen(config.port, config.host, () => {
  console.log(
    `[Hospital B HMS + FHIR Adapter] listening on http://${config.host}:${config.port} (${config.hospital.name})`
  );
});
