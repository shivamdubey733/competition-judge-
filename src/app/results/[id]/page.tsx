'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { Loader2 } from 'lucide-react';

export default function ResultsRedirectPage() {
  const { id } = useParams();
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    if (user?.role === 'admin') {
      router.replace(`/admin/competitions/${id}/results`);
    } else {
      router.replace(`/public/${id}`);
    }
  }, [user, loading, router, id]);

  return (
    <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
      <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
    </div>
  );
}
