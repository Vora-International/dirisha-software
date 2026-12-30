'use client';
export default function Oops({ reset }: { reset: () => void }) {
  return (
    <main className="narrow on-bg">
      <h1>One moment</h1>
      <p className="soft">Something went wrong on our side. Nothing you saved is lost.</p>
      <div className="btns">
        <button className="btn" onClick={reset}>
          Try again
        </button>
        <a className="btn quiet" href="/">
          Go to my homes
        </a>
      </div>
    </main>
  );
}
