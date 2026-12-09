'use client';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from '@/context/AuthContext';

export default function Providers({ children }) {
  return (
    <AuthProvider>
      {children}
      <Toaster position="top-right" toastOptions={{ style: { borderRadius: '12px', fontSize: '14px' }, success: { iconTheme: { primary: '#4f46e5', secondary: '#fff' } } }} />
    </AuthProvider>
  );
}
