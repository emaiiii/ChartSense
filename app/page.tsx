'use client';

import Link from 'next/link';
import { TAGLINE, DISCLAIMER } from '@/lib/constants';
import { useEffect, useRef } from 'react';

export default function LandingPage() {
  const howItWorksRef = useRef<HTMLElement>(null);
  const honestBandRef = useRef<HTMLElement>(null);
  const finalCtaRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const observerOptions = {
      root: null,
      rootMargin: '0px',
      threshold: 0.15,
    };

    const observerCallback: IntersectionObserverCallback = (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
        }
      });
    };

    const observer = new IntersectionObserver(observerCallback, observerOptions);

    // Observe all reveal elements
    const revealElements = document.querySelectorAll('.reveal');
    revealElements.forEach((el) => observer.observe(el));

    return () => observer.disconnect();
  }, []);

  return (
    <>
      <div className="landing-hero">
        {/* Animated candlestick background visual */}
        <div className="hero-visual" aria-hidden="true">
          <svg className="candlestick-animation" viewBox="0 0 400 200" xmlns="http://www.w3.org/2000/svg">
            {/* Candlestick 1 - Red (down) */}
            <g className="candlestick candlestick-1">
              <line x1="50" y1="40" x2="50" y2="140" stroke="#ef5350" strokeWidth="1" className="wick" />
              <rect x="42" y="60" width="16" height="60" fill="#ef5350" className="body" />
            </g>

            {/* Candlestick 2 - Green (up) */}
            <g className="candlestick candlestick-2">
              <line x1="120" y1="50" x2="120" y2="130" stroke="#26a69a" strokeWidth="1" className="wick" />
              <rect x="112" y="70" width="16" height="50" fill="#26a69a" className="body" />
            </g>

            {/* Candlestick 3 - Red (down) */}
            <g className="candlestick candlestick-3">
              <line x1="190" y1="35" x2="190" y2="125" stroke="#ef5350" strokeWidth="1" className="wick" />
              <rect x="182" y="55" width="16" height="50" fill="#ef5350" className="body" />
            </g>

            {/* Candlestick 4 - Green (up) */}
            <g className="candlestick candlestick-4">
              <line x1="260" y1="60" x2="260" y2="150" stroke="#26a69a" strokeWidth="1" className="wick" />
              <rect x="252" y="80" width="16" height="55" fill="#26a69a" className="body" />
            </g>

            {/* Candlestick 5 - Green (up) */}
            <g className="candlestick candlestick-5">
              <line x1="330" y1="45" x2="330" y2="135" stroke="#26a69a" strokeWidth="1" className="wick" />
              <rect x="322" y="65" width="16" height="60" fill="#26a69a" className="body" />
            </g>
          </svg>
        </div>

        <div className="hero-content">
          {/* Product name */}
          <div className="hero-brand">
            <h1 className="brand-name">ChartSense</h1>
          </div>

          {/* Animated headline */}
          <h2 className="hero-headline">
            <span className="headline-word headline-word-1">Train</span>{' '}
            <span className="headline-word headline-word-2">your</span>{' '}
            <span className="headline-word headline-word-3">chart-reading</span>{' '}
            <span className="headline-word headline-word-4">instinct.</span>{' '}
            <span className="headline-word headline-word-5">See</span>{' '}
            <span className="headline-word headline-word-6">the</span>{' '}
            <span className="headline-word headline-word-7">odds.</span>
          </h2>

          {/* Subhead */}
          <p className="hero-subhead">
            Predict what happens next on real historical charts, then see the actual continuation and what percentage of similar setups moved the same way.
          </p>

          {/* Dual CTAs */}
          <div className="hero-ctas">
            <Link className="hero-cta hero-cta-primary" href="/practice">
              Start practicing
            </Link>
            <Link className="hero-cta hero-cta-secondary" href="/daily">
              Today's challenge
            </Link>
          </div>

          {/* Tagline */}
          <p className="hero-tagline">{TAGLINE}</p>
        </div>
      </div>

      {/* How It Works Section */}
      <section className="how-it-works" ref={howItWorksRef}>
        <div className="how-it-works-content">
          <h2 className="section-title reveal">How It Works</h2>

          <div className="steps">
            <div className="step reveal">
              <div className="step-number">1</div>
              <h3 className="step-title">Read an anonymized chart</h3>
              <p className="step-description">
                Study real historical price action. No dates, no ticker symbols. Just pure chart structure—candlestick patterns, support, resistance, momentum.
              </p>
            </div>

            <div className="step reveal">
              <div className="step-number">2</div>
              <h3 className="step-title">Make your prediction</h3>
              <p className="step-description">
                Call where it goes next vs. the historical odds. Decide if the setup will continue strong, reverse, or stall. Sharpen your pattern recognition.
              </p>
            </div>

            <div className="step reveal">
              <div className="step-number">3</div>
              <h3 className="step-title">See the actual continuation</h3>
              <p className="step-description">
                Reveal what happened and see the base rate: what percentage of similar setups moved the same way. Build intuition with real data.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Honest Framing Band */}
      <section className="honest-band reveal" ref={honestBandRef}>
        <div className="honest-band-content">
          <p className="honest-tagline">{TAGLINE}</p>
          <p className="honest-disclaimer">{DISCLAIMER}</p>
        </div>
      </section>

      {/* Final CTA Section */}
      <section className="final-cta reveal" ref={finalCtaRef}>
        <div className="final-cta-content">
          <h2 className="final-cta-title">Ready to train your eye?</h2>
          <div className="final-cta-buttons">
            <Link className="hero-cta hero-cta-primary" href="/practice">
              Start practicing
            </Link>
            <Link className="hero-cta hero-cta-secondary" href="/daily">
              Today's challenge
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">ChartSense</div>
          <p className="footer-disclaimer">
            Educational tool. Not financial advice. Past performance does not predict future results.
          </p>
        </div>
      </footer>
    </>
  );
}
