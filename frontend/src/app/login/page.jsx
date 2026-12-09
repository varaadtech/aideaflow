'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth, HOME } from '@/context/AuthContext';
import Login from '@/views/Login';

export default function Page() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && user) router.replace(HOME[user.role]);
  }, [loading, user, router]);
  return <Login />;
}
