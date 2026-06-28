'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { TAGLINE } from '@/lib/constants';
import HeroChart from '@/components/visuals/HeroChart';
import BaseRateBar from '@/components/visuals/BaseRateBar';
import Footer from '@/components/Footer';
import { capture } from '@/lib/analytics';

// Use cases / who it's for — surfaced as a card grid further down the page.
const USE_CASES = [
  {
    k: 'recognition',
    title: 'Train pattern recognition',
    body: 'Rep through breakouts, reversals, and ranges until the read is instant. Pure structure, no ticker, no news, no narrative to lean on.',
  },
  {
    k: 'baserates',
    title: 'Learn the real base rates',
    body: 'Replace gut feel with measured odds. Every reveal shows how often that setup actually followed through across the library.',
  },
  {
    k: 'drill',
    title: 'Drill specific setups',
    body: 'Pick a category and grind one pattern at a time, like a problem set. Weak on failed breakouts? Run a hundred of them.',
  },
  {
    k: 'journal',
    title: 'Journal your reasoning',
    body: 'Write your read before the reveal. Build a record of your thinking, not just your score, and see where your eye drifts.',
  },
] as const;

export default function LandingPage() {
  // Funnel entry: landing view. No-op when analytics is unconfigured.
  useEffect(() => {
    capture('landing_viewed');
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.15 },
    );
    const els = document.querySelectorAll('.reveal');
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-page">
      {/* ---------------------------------------------------------------- Hero */}
      <section className="lp-hero">
        <div className="lp-hero-grid" aria-hidden="true" />
        <div className="lp-hero-inner">
          <div className="lp-hero-copy">
            <span className="lp-eyebrow">Price-action training · base-rate honest</span>
            <h1 className="lp-headline">
              <span className="lp-word" style={{ ['--w' as string]: 0 }}>Train</span>{' '}
              <span className="lp-word" style={{ ['--w' as string]: 1 }}>your</span>{' '}
              <span className="lp-word lp-word--accent" style={{ ['--w' as string]: 2 }}>chart-reading</span>{' '}
              <span className="lp-word" style={{ ['--w' as string]: 3 }}>instinct.</span>{' '}
              <span className="lp-word" style={{ ['--w' as string]: 4 }}>See</span>{' '}
              <span className="lp-word" style={{ ['--w' as string]: 5 }}>the</span>{' '}
              <span className="lp-word lp-word--side" style={{ ['--w' as string]: 6 }}>odds.</span>
            </h1>
            <p className="lp-subhead">
              Predict what happens next on real, anonymized historical charts, then see the
              actual continuation and the base rate: what share of similar setups did the same.
            </p>
            <div className="lp-ctas">
              <Link className="hero-cta hero-cta-primary" href="/problems">
                Browse problems
              </Link>
              <Link className="hero-cta hero-cta-secondary" href="/practice">
                Jump into practice
              </Link>
            </div>
            <p className="lp-tagline">{TAGLINE}</p>
          </div>
          <div className="lp-hero-visual">
            <HeroChart />
            <div className="lp-hero-caption">
              <span className="lp-chip lp-chip--setup">setup</span>
              <span className="lp-chip lp-chip--hidden">hidden future</span>
            </div>
          </div>
        </div>
        <div className="lp-scroll-hint" aria-hidden="true">scroll</div>
      </section>

      {/* ----------------------------------------------------- What is ChartSense */}
      <section className="lp-section lp-about">
        <div className="lp-about-inner">
          <div className="lp-about-copy reveal">
            <span className="lp-kicker">What is ChartSense</span>
            <h2 className="lp-h2">Sharpen your pattern recognition</h2>
            <p className="lp-lead">
              A library of hundreds of historical price setups, stripped of tickers, dates, and
              news, so you train on pure structure. You call the next move, then the data grades
              you against what actually happened and how often that setup pays.
            </p>
            <ul className="lp-points">
              <li><b>Anonymized.</b> No symbol, no date, no hindsight. Just the candles.</li>
              <li><b>No leak.</b> The future is withheld by the server until you commit a read.</li>
              <li><b>Measured.</b> Every answer is scored against the real historical base rate.</li>
            </ul>
          </div>
          <div className="lp-about-visual reveal">
            <BaseRateBar />
            <p className="lp-about-note">
              The odds aren&apos;t a guess — they&apos;re counted across every comparable setup in the library.
            </p>
          </div>
        </div>
      </section>

      {/* ----------------------------------------------------------- How it works */}
      <section className="lp-section lp-how">
        <h2 className="lp-h2 lp-center reveal">How it works</h2>
        <div className="lp-steps">
          <article className="lp-step reveal">
            <span className="lp-step-num">01</span>
            <h3 className="lp-step-title">Read an anonymized chart</h3>
            <p className="lp-step-body">
              Study real historical price action up to a hidden cutoff. No dates, no tickers,
              just structure: trend, support, resistance, momentum.
            </p>
          </article>
          <article className="lp-step reveal">
            <span className="lp-step-num">02</span>
            <h3 className="lp-step-title">Call it against the odds</h3>
            <p className="lp-step-body">
              Bet whether the next window runs over or under the setup&apos;s expected move.
              Write your reasoning first, then commit.
            </p>
          </article>
          <article className="lp-step reveal">
            <span className="lp-step-num">03</span>
            <h3 className="lp-step-title">Reveal the outcome + base rate</h3>
            <p className="lp-step-body">
              See what actually happened and the base rate: what percentage of similar setups
              moved the same way. Build intuition with real data.
            </p>
          </article>
        </div>
      </section>

      {/* ------------------------------------------------------------- Use cases */}
      <section className="lp-section lp-uses">
        <div className="lp-uses-head reveal">
          <span className="lp-kicker">What you can use it for</span>
          <h2 className="lp-h2">Built for traders who want their edge to be earned.</h2>
        </div>
        <div className="lp-uses-grid">
          {USE_CASES.map((u, i) => (
            <article key={u.k} className="lp-use reveal" style={{ ['--d' as string]: i }}>
              <span className="lp-use-index">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="lp-use-title">{u.title}</h3>
              <p className="lp-use-body">{u.body}</p>
            </article>
          ))}
        </div>
      </section>

      {/* -------------------------------------------------------- Honest framing */}
      <section className="honest-band reveal">
        <div className="honest-band-content">
          <p className="honest-tagline">{TAGLINE}</p>
          <p className="honest-disclaimer">
            ChartSense is an educational tool for training chart-reading skill on anonymized
            historical price data. It is not financial advice, not a trading signal, and not a
            recommendation to buy or sell anything.
          </p>
        </div>
      </section>

      {/* --------------------------------------------------------------- Final CTA */}
      <section className="lp-final reveal">
        <div className="lp-final-inner">
          <h2 className="lp-final-title">Ready to train your eye?</h2>
          <p className="lp-final-sub">Start with a mixed set, or drill one pattern until it&apos;s instinct.</p>
          <div className="lp-ctas lp-ctas--center">
            <Link className="hero-cta hero-cta-primary" href="/problems">
              Browse problems
            </Link>
            <Link className="hero-cta hero-cta-secondary" href="/practice">
              Jump into practice
            </Link>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
