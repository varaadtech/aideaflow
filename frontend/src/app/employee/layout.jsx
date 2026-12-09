'use client';
import { PortalLayout } from '@/components/Protected';

export default function Layout({ children }) {
  return <PortalLayout role="employee">{children}</PortalLayout>;
}
