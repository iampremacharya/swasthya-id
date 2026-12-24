import { useEffect, useState } from 'react';
import { HeartPulse, LogOut, Menu, X } from 'lucide-react';

export function Brand() {
  return <div className="flex items-center gap-2.5"><span className="brand-mark"><HeartPulse size={21}/></span><span className="text-lg font-semibold tracking-tight">Swasthya <span className="text-brand-700">ID</span></span></div>;
}

export default function WorkspaceLayout({ label, profile, navigation, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    function closeOnEscape(event) {
      if (event.key === 'Escape') setMenuOpen(false);
    }
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [menuOpen]);
  const initials = (profile || '').split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  return <div className="app-shell lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
    <aside className="workspace-sidebar">
      <div className="sidebar-brand"><Brand/><button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="workspace-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} className="sidebar-toggle btn-secondary px-3">{menuOpen ? <X size={18}/> : <Menu size={18}/>}</button></div>
      <div id="workspace-menu" className={`sidebar-content ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-navigation">
          <p className="eyebrow mb-3 px-3">{label}</p>
          <nav aria-label="Workspace navigation" className="space-y-1">{navigation.map(({ label: title, icon: Icon, href, active, onClick }) => href
            ? <a key={title} className="nav-link" href={href} aria-current={active ? 'location' : undefined} onClick={() => { onClick?.(); setMenuOpen(false); }}><Icon size={19} className="shrink-0"/>{title}</a>
            : <button key={title} className="nav-link w-full" aria-current={active ? 'page' : undefined} onClick={() => { onClick?.(); setMenuOpen(false); }}><Icon size={19} className="shrink-0"/>{title}</button>)}</nav>
        </div>
        <div className="sidebar-account">
          <div className="flex min-w-0 items-center gap-3 px-2"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{initials}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{profile}</p><p className="text-xs text-slate-500">Signed in</p></div></div>
          <button className="nav-link mt-2 w-full" onClick={onSignOut}><LogOut size={18}/>Sign out</button>
        </div>
      </div>
    </aside>
    <main className="min-w-0"><div className="mx-auto w-full max-w-6xl px-5 py-6 sm:px-8 lg:px-10 lg:py-9">{children}</div></main>
  </div>;
}
