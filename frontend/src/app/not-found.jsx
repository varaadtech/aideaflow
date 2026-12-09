'use client';
import { RedirectHome } from '@/components/Protected';

// Exported as out/404.html — set it as the S3 error document so unknown paths land here.
export default function NotFound() {
  return <RedirectHome />;
}
