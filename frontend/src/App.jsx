import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth, HOME } from './context/AuthContext';
import AppLayout from './layouts/AppLayout';
import { PageLoader } from './components/ui';
import Login from './pages/Login';
import NotificationsPage from './pages/NotificationsPage';
import IdeaDetailsPage from './pages/IdeaDetailsPage';
import EmployeeDashboard from './pages/employee/EmployeeDashboard';
import ProjectWorkspace from './pages/employee/ProjectWorkspace';
import MyIdeasPage from './pages/employee/MyIdeasPage';
import ReviewerDashboard from './pages/reviewer/ReviewerDashboard';
import AssignedProjects from './pages/reviewer/AssignedProjects';
import ProjectIdeas from './pages/reviewer/ProjectIdeas';
import ReviewWorkspace from './pages/reviewer/ReviewWorkspace';
import ReviewHistory from './pages/reviewer/ReviewHistory';
import ReviewerInsights from './pages/reviewer/ReviewerInsights';
import AdminDashboard from './pages/admin/AdminDashboard';
import OrgIdeas from './pages/admin/OrgIdeas';
import ProjectManagement from './pages/admin/ProjectManagement';
import UserManagement from './pages/admin/UserManagement';
import ReviewerAssignment from './pages/admin/ReviewerAssignment';
import ImplementationTracking from './pages/admin/ImplementationTracking';
import ImplementationDetail from './pages/admin/ImplementationDetail';
import ImpactDashboard from './pages/admin/ImpactDashboard';
import Reports from './pages/admin/Reports';

function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (role && user.role !== role) return <Navigate to={HOME[user.role]} replace />;
  return children;
}

export default function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={!loading && user ? <Navigate to={HOME[user.role]} replace /> : <Login />} />

      <Route path="/employee" element={<Protected role="employee"><AppLayout /></Protected>}>
        <Route index element={<EmployeeDashboard />} />
        <Route path="projects/:projectId" element={<ProjectWorkspace />} />
        <Route path="ideas" element={<MyIdeasPage />} />
        <Route path="ideas/:id" element={<IdeaDetailsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      <Route path="/reviewer" element={<Protected role="reviewer"><AppLayout /></Protected>}>
        <Route index element={<ReviewerDashboard />} />
        <Route path="projects" element={<AssignedProjects />} />
        <Route path="projects/:projectId" element={<ProjectIdeas />} />
        <Route path="queue" element={<ProjectIdeas queue />} />
        <Route path="ideas/:id" element={<ReviewWorkspace />} />
        <Route path="history" element={<ReviewHistory />} />
        <Route path="insights" element={<ReviewerInsights />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      <Route path="/admin" element={<Protected role="admin"><AppLayout /></Protected>}>
        <Route index element={<AdminDashboard />} />
        <Route path="ideas" element={<OrgIdeas />} />
        <Route path="ideas/:id" element={<ReviewWorkspace admin />} />
        <Route path="projects" element={<ProjectManagement />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="assignments" element={<ReviewerAssignment />} />
        <Route path="implementation" element={<ImplementationTracking />} />
        <Route path="implementation/:ideaId" element={<ImplementationDetail />} />
        <Route path="impact" element={<ImpactDashboard />} />
        <Route path="reports" element={<Reports />} />
        <Route path="notifications" element={<NotificationsPage />} />
      </Route>

      <Route path="*" element={<Navigate to={user ? HOME[user.role] : '/login'} replace />} />
    </Routes>
  );
}
