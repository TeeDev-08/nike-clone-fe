import { CONFIG } from '@config';
import { notFound } from 'next/navigation';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  if (!CONFIG.AUTH_ENABLED) notFound();

  return children;
}
