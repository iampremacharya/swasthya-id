import { useEffect, useState } from 'react';
import { HeartPulse, LogOut, Menu, X, ChevronRight, FlaskConical } from 'lucide-react';

export function Brand() {
  return <div className="brand-lockup"><span className="brand-mark"><HeartPulse size={23}/></span><span><strong>Swasthya ID</strong><small>Connected care</small></span></div>;
}

export default function WorkspaceLayout({ label, profile, navigation, onSignOut, children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [current, setCurrent] = useState('Overview');
  useEffect(() => {
    if (!menuOpen) return;
    function close(event) { if (event.key === 'Escape') setMenuOpen(false); }
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);
  const initials = (profile || '').split(' ').filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const activeTitle = navigation.find((item) => item.active)?.label || current;
  function follow(title, onClick) { setCurrent(title); onClick?.(); setMenuOpen(false); }
  return <div className="app-shell">
    <aside className="workspace-sidebar">
      <div className="sidebar-brand"><Brand/><button onClick={() => setMenuOpen(!menuOpen)} aria-expanded={menuOpen} aria-controls="workspace-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} className="sidebar-toggle btn-secondary">{menuOpen ? <X size={19}/> : <Menu size={19}/>}</button></div>
      <div id="workspace-menu" className={'sidebar-content ' + (menuOpen ? 'sidebar-open' : '')}>
        <div className="sidebar-navigation"><p className="eyebrow">{label}</p>
          <nav aria-label="Workspace navigation">{navigation.map(({ label: title, icon: Icon, href, active, onClick }) => href
            ? <a key={title} className="nav-link" href={href} aria-current={active ? 'page' : undefined} onClick={(event) => { if (onClick) { event.preventDefault(); follow(title, onClick); } else setMenuOpen(false); }}><Icon size={19}/>{title}</a>
            : <button key={title} className="nav-link" aria-current={active ? 'page' : undefined} onClick={() => follow(title, onClick)}><Icon size={19}/>{title}</button>)}</nav>
        </div>
        <div className="sidebar-account"><div className="account-profile"><span className="account-avatar">{initials}</span><div className="min-w-0"><strong className="block truncate">{profile}</strong><small>Demo account</small></div></div>
          <button className="nav-link" onClick={onSignOut}><LogOut size={18}/>Sign out</button>
        </div>
      </div>
    </aside>
    <main className="workspace-main">
      <div className="workspace-topbar"><div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{activeTitle}</strong></div><span className="demo-badge"><FlaskConical size={14}/> Demo workspace</span></div>
      <div className="workspace-content">{children}</div>
    </main>
  </div>;
}
