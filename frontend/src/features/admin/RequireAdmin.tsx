import { Navigate, Outlet } from 'react-router-dom';
import { useAuthStore } from '../auth/auth.store';
import { isAdminUser } from './admin.access';

/** Must be rendered inside `RequireAuth` so the user is already loaded. */
function RequireAdmin() {
  const user = useAuthStore((state) => state.user);

  if (!isAdminUser(user)) {
    return <Navigate to="/student/dashboard" replace />;
  }

  return <Outlet />;
}

export default RequireAdmin;
