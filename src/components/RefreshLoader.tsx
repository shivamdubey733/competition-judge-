'use client';

import React, { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { BrandLoader } from './BrandLoader';

/**
 * Displays a clean branded loader on initial page load / refresh,
 * fading out smoothly as soon as auth hydration completes.
 */
export const RefreshLoader: React.FC = () => {
  const { loading } = useAuth();
  const [minElapsed, setMinElapsed] = useState(false);
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const minTimer = setTimeout(() => setMinElapsed(true), 600);
    return () => clearTimeout(minTimer);
  }, []);

  useEffect(() => {
    if (!loading && minElapsed) {
      setFading(true);
      const hideTimer = setTimeout(() => setVisible(false), 320);
      return () => clearTimeout(hideTimer);
    }
  }, [loading, minElapsed]);

  if (!visible) return null;

  return <BrandLoader message="Preparing your workspace..." fading={fading} />;
};
