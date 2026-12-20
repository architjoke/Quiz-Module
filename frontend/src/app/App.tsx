import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import '../styles/shared.css';
import '../styles/data.css';
import AdminCatalogPage from '../features/admin/AdminCatalogPage';
import AdminContentPage from '../features/admin/AdminContentPage';
import AdminLayout from '../features/admin/AdminLayout';
import AdminQuestionsPage from '../features/admin/AdminQuestionsPage';
import AdminTestsPage from '../features/admin/AdminTestsPage';
import AdminUsersPage from '../features/admin/AdminUsersPage';
import RequireAdmin from '../features/admin/RequireAdmin';
import AuthPage from '../features/auth/AuthPage';
import RequireAuth from '../features/auth/RequireAuth';
import DashboardPage from '../features/dashboard/DashboardPage';
import PracticePage from '../features/practice/PracticePage';
import ProfilePage from '../features/profile/ProfilePage';
import RevisionPage from '../features/revision/RevisionPage';
import StudyTopicPage from '../features/learning/StudyTopicPage';
import SyllabusPage from '../features/learning/SyllabusPage';
import TestAttemptPage from '../features/tests/TestAttemptPage';
import TestResultPage from '../features/tests/TestResultPage';
import TestsPage from '../features/tests/TestsPage';
import StudentLayout from '../layouts/StudentLayout';
import NotFoundPage from './NotFoundPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<AuthPage />} />
        <Route path="/register" element={<AuthPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/student" element={<StudentLayout />}>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="learn" element={<SyllabusPage />} />
            <Route path="learn/:topicId" element={<StudyTopicPage />} />
            <Route path="practice" element={<PracticePage />} />
            <Route path="tests" element={<TestsPage />} />
            <Route path="tests/:attemptId/attempt" element={<TestAttemptPage />} />
            <Route path="results/:attemptId" element={<TestResultPage />} />
            <Route path="revision" element={<RevisionPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminLayout />}>
              <Route index element={<Navigate to="users" replace />} />
              <Route path="users" element={<AdminUsersPage />} />
              <Route path="catalog" element={<AdminCatalogPage />} />
              <Route path="content" element={<AdminContentPage />} />
              <Route path="questions" element={<AdminQuestionsPage />} />
              <Route path="tests" element={<AdminTestsPage />} />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
