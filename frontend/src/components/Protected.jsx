'use client';
import { Suspense, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, HOME } from '@/context/AuthContext';
import { PageLoader } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { routes } from '@/lib/routes';

/** Client-side guard: the static site has no server, so auth is checked in the browser. */
export function Protected({ role, children }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const allowed = !loading && user && (!role || user.role === role);
  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(routes.login);
    else if (role && user.role !== role) router.replace(HOME[user.role]);
  }, [loading, user, role, router]);
  if (!allowed) return <PageLoader label="Checking your session…" />;
  return children;
}

/** Shared layout for the three role portals. */
export function PortalLayout({ role, children }) {
  return (
    <Protected role={role}>
      <AppLayout>
        <Suspense fallback={<PageLoader />}>{children}</Suspense>
      </AppLayout>
    </Protected>
  );
}

/** Sends the visitor to their home portal, or to login. */
export function RedirectHome() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading) router.replace(user ? HOME[user.role] : routes.login);
  }, [loading, user, router]);
  return <PageLoader />;
}
