import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="landing">
      <h1>LeetCode for chart reading.</h1>
      <p>
        Read an anonymized historical price chart, predict what happens next, then
        see the real continuation and the historical odds for that setup.
      </p>
      <div className="cta-row">
        <Link className="cta" href="/practice">
          Practice
        </Link>
        <Link className="cta" href="/daily">
          Daily challenge
        </Link>
      </div>
    </div>
  );
}
