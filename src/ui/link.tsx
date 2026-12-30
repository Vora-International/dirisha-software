import Next from 'next/link';
/** A link that loads its page when tapped. Loading every home in advance would cost one request for each window on the page */
export default function Link(p: React.ComponentProps<typeof Next>) {
  return <Next prefetch={false} {...p} />;
}
