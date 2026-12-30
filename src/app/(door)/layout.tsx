// A plain picture: next/image would add inline styles, which our security policy refuses
import { Logo } from '@/ui/logo';
export default function Door({ children }: { children: React.ReactNode }) {
  return (
    <main className="door">
      <div className="door-in">
        <Logo />
        {children}
      </div>
      <div className="door-pic">
        <img src="/view.webp" alt="" width={1536} height={1024} />
      </div>
    </main>
  );
}
