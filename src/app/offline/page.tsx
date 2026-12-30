import { Logo } from '@/ui/logo';
export default function Offline() {
  return (
    <main className="narrow on-bg">
      <Logo />
      <h1>No connection</h1>
      <p className="soft">
        Your homes are safe. You can still enter meter readings, and they are sent when you are back online.
      </p>
      <div className="btns">
        <a className="btn" href="/readings">
          Enter readings
        </a>
        <a className="btn quiet" href="/">
          Try again
        </a>
      </div>
    </main>
  );
}
