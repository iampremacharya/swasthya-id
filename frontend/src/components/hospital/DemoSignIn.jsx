import React, { useState } from 'react';
import { DEMO_ROLES } from '../../features/hospital/hospitalDemoWorkflow.js';

export default function DemoSignIn({ hospitalName, onSignIn, variant = 'city' }) {
  const [selected, setSelected] = useState('receptionist');
  const accent = variant === 'city' ? 'bg-blue-700 hover:bg-blue-800' : 'bg-[#9a5632] hover:bg-[#81452a]';
  return <section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
    <p className="text-xs font-bold uppercase tracking-widest text-slate-600">Simulated demo login</p>
    <h1 className="mt-2 text-2xl font-bold">{hospitalName}</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Choose a fictional staff role to explore this hospital. This simulation provides no real authentication or production security.</p>
    <form className="mt-6" onSubmit={(event) => { event.preventDefault(); onSignIn(selected); }}>
      <fieldset className="space-y-3"><legend className="mb-3 text-sm font-semibold">Demo role</legend>
        {Object.entries(DEMO_ROLES).map(([id, role]) => <label key={id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 text-sm font-semibold ${selected === id ? 'border-slate-500 bg-slate-50' : 'border-slate-200'}`}>
          <input type="radio" name="demo-role" value={id} checked={selected === id} onChange={() => setSelected(id)} />{role.label}
        </label>)}
      </fieldset>
      <button type="submit" className={`mt-5 w-full rounded-xl px-4 py-3 text-sm font-semibold text-white ${accent}`}>Enter demo workspace</button>
    </form>
  </section>;
}
