import {
  BookOpen,
  ChartNoAxesCombined,
  ClipboardCheck,
  FileText,
  LogOut,
  Menu,
  RotateCcw,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { isAdminUser } from '../features/admin/admin.access';
import { useAuthStore } from '../features/auth/auth.store';
import '../styles/student-layout.css';

const navigation = [
  { label: 'Dashboard', to: '/student/dashboard', icon: ChartNoAxesCombined },
  { label: 'Learn', to: '/student/learn', icon: BookOpen },
  { label: 'Practice', to: '/student/practice', icon: ClipboardCheck },
  { label: 'Tests', to: '/student/tests', icon: FileText },
  { label: 'Revision', to: '/student/revision', icon: RotateCcw },
  { label: 'Profile', to: '/student/profile', icon: UserRound },
];

function StudentLayout() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const sidebarRef = useRef<HTMLElement>(null);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  const closeMobileMenu = () => {
    setMobileOpen(false);
    if (window.matchMedia('(max-width: 720px)').matches) menuButtonRef.current?.focus();
  };

  useEffect(() => {
    if (!mobileOpen) return;

    sidebarRef.current?.querySelector<HTMLAnchorElement>('a')?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <div className="student-layout">
      <button
        className={`student-layout__backdrop${mobileOpen ? ' is-visible' : ''}`}
        type="button"
        aria-label="Dismiss navigation overlay"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        onClick={closeMobileMenu}
      />
      <aside
        className={`student-layout__sidebar${mobileOpen ? ' is-open' : ''}`}
        id="student-navigation"
        ref={sidebarRef}
      >
        <div className="student-layout__brand-row">
          <NavLink
            className="student-layout__brand"
            to="/student/dashboard"
            onClick={closeMobileMenu}
          >
            <span className="student-layout__brand-mark" aria-hidden="true">
              C
            </span>
            <span>
              <strong>Clearpath</strong>
              <small>CMA STUDY</small>
            </span>
          </NavLink>
          <button
            className="student-layout__close"
            type="button"
            aria-label="Close navigation"
            onClick={(event) => {
              event.stopPropagation();
              closeMobileMenu();
            }}
          >
            <X size={19} />
          </button>
        </div>
        <div className="student-layout__nav-label">STUDY SPACE</div>
        <nav aria-label="Student navigation" className="student-layout__nav">
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink
              key={to}
              className={({ isActive }) =>
                `student-layout__nav-link${isActive ? ' is-active' : ''}`
              }
              to={to}
              onClick={closeMobileMenu}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
          {isAdminUser(user) && (
            <NavLink className="student-layout__nav-link" to="/admin" onClick={closeMobileMenu}>
              <ShieldCheck size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>Admin console</span>
            </NavLink>
          )}
        </nav>
        <div className="student-layout__sidebar-footer">
          <span className="student-layout__status-dot" aria-hidden="true" />
          <span>{user?.fullName ?? user?.email ?? 'Signed in'}</span>
          <button
            className="student-layout__logout"
            type="button"
            onClick={() => void handleLogout()}
            disabled={loggingOut}
          >
            <LogOut size={15} aria-hidden="true" />
            {loggingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </aside>

      <div className="student-layout__main-column">
        <header className="student-layout__header">
          <button
            className="student-layout__menu"
            type="button"
            aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
            aria-controls="student-navigation"
            aria-expanded={mobileOpen}
            ref={menuButtonRef}
            onClick={() => setMobileOpen((open) => !open)}
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <span className="student-layout__header-label">Student portal</span>
          <span className="student-layout__preview-badge">
            <span aria-hidden="true" />
            {user?.email ?? 'Signed in'}
          </span>
        </header>
        <main className="student-layout__content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export default StudentLayout;
