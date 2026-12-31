import { kes, num } from '@/lib/format';
import { Go } from '@/ui/kit';

/** After a payment: a thank you that knows whether it was all, a part, or more than was open */
export function Thanks({
  name,
  landlord,
  month,
  amount,
  owed,
  said,
}: {
  name: string;
  landlord: string;
  month: string;
  amount: number;
  owed: number;
  said: string;
}) {
  const left = Math.max(0, Math.round((owed - amount) * 100) / 100),
    extra = Math.max(0, Math.round((amount - owed) * 100) / 100);
  return (
    <div className={'thanks ' + (left ? 'some' : '')} role="status">
      <div>
        <i>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </i>
        <h2>Asante, {name}</h2>
        <p className="num">KSh {num(amount)}</p>
        <p>
          {left
            ? `That is a good start. ${kes(left)} is left${month ? ' for ' + month : ''}.`
            : owed && extra
              ? `That covers ${month || 'everything'}, and ${kes(extra)} goes to the months ahead.`
              : owed
                ? `That covers ${month || 'everything that was open'}.`
                : 'You are paying ahead. One thing less to think about.'}
        </p>
        <p>
          {landlord} looks at it next. {said.replace(/^Sent\. /, '')}
        </p>
      </div>
      <Go href="/" kind="on">
        Done
      </Go>
    </div>
  );
}
