'use client';
import { api } from '../../services/api';
import { useAsync } from '../../hooks/useAsync';
import { ErrorState, PageHeader, PageLoader } from '../../components/ui';
import { ReviewerProjectGrid } from './ReviewerDashboard';

export default function AssignedProjects() {
  const { data, loading, error, reload } = useAsync(() => api.projects(), []);
  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} onRetry={reload} />;
  return (
    <>
      <PageHeader eyebrow="Reviewer portal" title="Assigned projects" subtitle="Open a project to review its ideas" />
      <ReviewerProjectGrid projects={data.projects} />
    </>
  );
}
