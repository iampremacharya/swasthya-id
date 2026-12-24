import { useState } from 'react';
import { HeartPulse, LogOut, Menu, X } from 'lucide-react';

export function Brand() {
  return <div className="flex items-center gap-2.5"><span className="brand-mark"><HeartPulse size={21}/></span><span className="text-lg font-semibold tracking-tight">Swasthya <span className="text-brand-700">ID</span></span></div>;
}

export default function WorkspaceLayout({ label, profile, navigation, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="app-shell lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
    <aside className="border-b border-slate-200 bg-white px-5 py-4 lg:flex lg:flex-col lg:border-r lg:border-b-0 lg:py-7">
      <div className="flex items-center justify-between"><Brand/><button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} className="btn-secondary lg:hidden">{menuOpen ? <X size={18}/> : <Menu size={18}/>}</button></div>
      <div className={`${menuOpen ? 'block' : 'hidden'} lg:flex lg:flex-1 lg:flex-col`}>
        <p className="eyebrow mt-9 mb-3 px-3">{label}</p>
        <nav aria-label="Workspace navigation" className="space-y-1">{navigation.map(({ label: title, icon: Icon, href, active, onClick }) => href
          ? <a key={title} className="nav-link" href={href} aria-current={active ? 'page' : undefined} onClick={() => { onClick?.(); setMenuOpen(false); }}><Icon size={19}/>{title}</a>
          : <button key={title} className="nav-link w-full" aria-current={active ? 'page' : undefined} onClick={() => { onClick?.(); setMenuOpen(false); }}><Icon size={19}/>{title}</button>)}</nav>
        <div className="mt-6 border-t border-slate-200 pt-4 lg:mt-auto">
          <p className="px-3 text-sm font-semibold">{profile}</p>
          <button className="nav-link mt-1 w-full" onClick={onSignOut}><LogOut size={18}/>Sign out</button>
        </div>
      </div>
    </aside>
    <main className="min-w-0"><div className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 lg:px-10 lg:py-9">{children}</div></main>
  </div>;
}
