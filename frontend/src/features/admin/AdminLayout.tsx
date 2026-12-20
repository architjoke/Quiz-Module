import {
  ArrowLeft,
  BookOpen,
  FileText,
  FolderTree,
  HelpCircle,
  LogOut,
  Menu,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../auth/auth.store';
import '../../styles/student-layout.css';

const navigation = [
  { label: 'Users', to: '/admin/users', icon: Users },
  { label: 'Catalog', to: '/admin/catalog', icon: FolderTree },
  { label: 'Content', to: '/admin/content', icon: BookOpen },
  { label: 'Questions', to: '/admin/questions', icon: HelpCircle },
  { label: 'Tests', to: '/admin/tests', icon: FileText },
];

function AdminLayout() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="student-layout">
      <button
        className={`student-layout__backdrop${mobileOpen ? ' is-visible' : ''}`}
        type="button"
        aria-label="Dismiss navigation overlay"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        onClick={() => setMobileOpen(false)}
      />
      <aside className={`student-layout__sidebar${mobileOpen ? ' is-open' : ''}`}>
        <div className="student-layout__brand-row">
          <NavLink
            className="student-layout__brand"
            to="/admin/users"
            onClick={() => setMobileOpen(false)}
          >
            <span className="student-layout__brand-mark" aria-hidden="true">
              C
            </span>
            <span>
              <strong>Clearpath</strong>
              <small>ADMIN CONSOLE</small>
            </span>
          </NavLink>
          <button
            className="student-layout__close"
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
          >
            <X size={19} />
          </button>
        </div>
        <div className="student-layout__nav-label">MANAGE</div>
        <nav aria-label="Admin navigation" className="student-layout__nav">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              className={({ isActive }) =>
                `student-layout__nav-link${isActive ? ' is-active' : ''}`
              }
              to={to}
              onClick={() => setMobileOpen(false)}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
          <NavLink className="student-layout__nav-link" to="/student/dashboard">
            <ArrowLeft size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Student portal</span>
          </NavLink>
        </nav>
        <div className="student-layout__sidebar-footer">
          <span className="student-layout__status-dot" aria-hidden="true" />
          <span>{user?.fullName ?? user?.email ?? 'Signed in'}</span>
          <button
            className="student-layout__logout"
            type="button"
            onClick={() => void handleLogout()}
          >
            <LogOut size={15} aria-hidden="true" />
            Sign out
          </button>
        </div>
      </aside>

      <div className="student-layout__main-column">
        <header className="student-layout__header">
          <button
            className="student-layout__menu"
            type="button"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="student-layout__header-label">Admin console</span>
          <span className="student-layout__preview-badge">
            <span aria-hidden="true" />
            {user?.role ?? 'ADMIN'}
          </span>
        </header>
        <main className="student-layout__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default AdminLayout;
