import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { canDemoAccess } from './hospitalDemoWorkflow.js';

let server;
let views;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL('../../../', import.meta.url)),
    define: { 'import.meta.env.VITE_HOSPITAL_DEMO_DATA': '"true"' },
    server: { middlewareMode: true },
    appType: 'custom',
  });
  const city = await server.ssrLoadModule('/src/features/hospital/HospitalWorkspace.jsx');
  const koshi = await server.ssrLoadModule('/src/features/koshi-valley/KoshiValleyHospital.jsx');
  views = { city: city.Patients, koshi: koshi.PatientDesk };
});

after(async () => { await server?.close(); });

for (const [hospital, heading] of [['city', 'Patient directory'], ['koshi', 'Patient desk']]) {
  test(`${hospital} shows Add New Patient beside the heading only for Receptionists`, () => {
    for (const role of ['receptionist', 'doctor', 'admin', null]) {
      const html = renderToStaticMarkup(React.createElement(views[hospital], {
        initialId: '', patients: [], can: (view) => canDemoAccess(role, view),
        onRegister: () => {}, onSaveNote: () => {}, documents: {},
      }));
      assert.ok(html.includes(heading));
      if (role === 'receptionist') {
        assert.match(html, /aria-expanded="false"[^>]*>Add New Patient<\/button>/);
        assert.ok(html.indexOf('Add New Patient') < html.indexOf('<form'));
      } else {
        assert.doesNotMatch(html, /Add New Patient/);
      }
    }
  });
}
