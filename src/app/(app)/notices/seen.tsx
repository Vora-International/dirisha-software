'use client';
import { useEffect } from 'react';
import { seenNotices } from '@/actions/account';
/** Once they were on the screen they are no longer new */
export function Seen() {
  useEffect(() => {
    const t = setTimeout(() => void seenNotices().catch(() => {}), 1200);
    return () => clearTimeout(t);
  }, []);
  return null;
}
