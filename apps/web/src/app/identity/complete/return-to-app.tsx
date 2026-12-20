'use client';
import { useEffect } from 'react';

export function ReturnToApp({ href }: { href: string }) {
  useEffect(() => {
    const t = setTimeout(() => { window.location.href = href; }, 600);
    return () => clearTimeout(t);
  }, [href]);
  return <a className="btn primary" href={href} style={{ marginTop: 16 }}>Return to Nestmate</a>;
}
