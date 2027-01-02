import { SITE } from '@/lib/site';
/** The papers of Dirisha itself. They live on the public website */
export const Legal = ({ tenant }: { tenant?: boolean }) => (
  <p className="legal noprint">
    {[
      ['/terms', 'Terms'],
      ['/privacy', 'Privacy'],
      tenant ? ['/tenant-information', 'For tenants'] : ['/refunds', 'Refunds'],
    ].map(([to, name]) => (
      <a key={to} href={SITE + to} target="_blank" rel="noopener">
        {name}
      </a>
    ))}
  </p>
);
