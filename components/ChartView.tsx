'use client';

// ChartView wraps TradingView lightweight-charts (v4 API).
// Renders the setup candles. When `revealed` is true and `future` candles are
// supplied, it appends them a few at a time on an interval (a brief reveal
// animation) and draws a vertical cutoff marker at the last setup candle so the
// user can see where the "future" begins.

import { useEffect, useRef } from 'react';
import {
  createChart,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type IPriceLine,
  type CandlestickData,
  type UTCTimestamp,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import { NORMALIZE_BASE } from '@/lib/constants';
import type { Candle, Benchmark } from '@/lib/challenge';

interface ChartViewProps {
  setup: Candle[];
  future?: Candle[];
  revealed?: boolean;
  benchmark?: Benchmark;
}

// Our Candle uses a bare integer relative index `t`. lightweight-charts v4 wants
// a Time value; a plain int can be ambiguous, so we synthesize a strictly
// ascending UTCTimestamp (one hour per index — the base timeframe is 1h).
const HOUR_SECONDS = 3600;

function toChartData(candle: Candle): CandlestickData<Time> {
  return {
    time: (candle.t * HOUR_SECONDS) as UTCTimestamp,
    open: candle.o,
    high: candle.h,
    low: candle.l,
    close: candle.c,
  };
}

// How many future candles to reveal per animation tick, and the tick interval.
const REVEAL_BATCH = 2;
const REVEAL_INTERVAL_MS = 90;

export default function ChartView({ setup, future, revealed, benchmark }: ChartViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const benchmarkLineRef = useRef<IPriceLine | null>(null);
  const revealTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  // Guards the reveal animation so it runs exactly once per challenge, even if
  // the parent passes a fresh `future` array reference on re-render (the API
  // returns a new object each request). Reset when a new setup (challenge) loads.
  const animatedRef = useRef(false);

  // Create the chart once and render the setup candles. Re-runs if the setup
  // identity changes (i.e. a new challenge loads).
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // New challenge loaded: allow its reveal animation to play once.
    animatedRef.current = false;

    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight || 360,
      layout: {
        background: { color: '#0e1117' },
        textColor: '#c9d1d9',
      },
      grid: {
        vertLines: { color: '#1b212b' },
        horzLines: { color: '#1b212b' },
      },
      rightPriceScale: { borderColor: '#30363d' },
      timeScale: { borderColor: '#30363d', visible: false },
      crosshair: { horzLine: { visible: false }, vertLine: { visible: false } },
    });

    const series = chart.addCandlestickSeries({
      upColor: '#26a69a',
      downColor: '#ef5350',
      borderUpColor: '#26a69a',
      borderDownColor: '#ef5350',
      wickUpColor: '#26a69a',
      wickDownColor: '#ef5350',
    });

    series.setData(setup.map(toChartData));
    chart.timeScale().fitContent();

    chartRef.current = chart;
    seriesRef.current = series;

    // Keep the chart sized to its container.
    const handleResize = () => {
      chart.applyOptions({
        width: container.clientWidth,
        height: container.clientHeight || 360,
      });
    };
    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(handleResize);
      observer.observe(container);
    }
    window.addEventListener('resize', handleResize);

    return () => {
      if (revealTimer.current) {
        clearInterval(revealTimer.current);
        revealTimer.current = null;
      }
      window.removeEventListener('resize', handleResize);
      observer?.disconnect();
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
    };
  }, [setup]);

  // Benchmark reference line: a dashed horizontal line at the "typical" (median)
  // move target for the hidden setup type, so the player can SEE what they're
  // betting against before answering. The cutoff close is normalized to
  // NORMALIZE_BASE, so the target price = base * (1 + median%/100). Re-runs when
  // a new challenge (setup) loads or the benchmark changes.
  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    if (benchmarkLineRef.current) {
      series.removePriceLine(benchmarkLineRef.current);
      benchmarkLineRef.current = null;
    }
    if (!benchmark) return;
    const target = NORMALIZE_BASE * (1 + benchmark.median / 100);
    benchmarkLineRef.current = series.createPriceLine({
      price: target,
      color: '#8b949e',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `typical ${benchmark.median >= 0 ? '+' : ''}${benchmark.median.toFixed(2)}%`,
    });
  }, [benchmark, setup]);

  // Reveal animation: when revealed flips true (and future exists), draw the
  // cutoff marker and stream future candles onto the series a batch at a time.
  useEffect(() => {
    const series = seriesRef.current;
    const chart = chartRef.current;
    if (!series || !chart) return;
    if (!revealed || !future || future.length === 0) return;
    // Only animate once per challenge — ignore re-runs from a new `future` ref.
    if (animatedRef.current) return;
    animatedRef.current = true;

    // Mark the cutoff at the last setup candle so the boundary is obvious.
    const lastSetup = setup[setup.length - 1];
    if (lastSetup) {
      const marker: SeriesMarker<Time> = {
        time: (lastSetup.t * HOUR_SECONDS) as UTCTimestamp,
        position: 'aboveBar',
        color: '#e3b341',
        shape: 'arrowDown',
        text: 'cutoff',
      };
      series.setMarkers([marker]);
    }

    const futureData = future.map(toChartData);
    // Always keep the full setup as the base; append a growing slice of future.
    const baseData = setup.map(toChartData);
    let shown = 0;

    const step = () => {
      shown = Math.min(shown + REVEAL_BATCH, futureData.length);
      series.setData([...baseData, ...futureData.slice(0, shown)]);
      chart.timeScale().fitContent();
      if (shown >= futureData.length && revealTimer.current) {
        clearInterval(revealTimer.current);
        revealTimer.current = null;
      }
    };

    // Kick off immediately, then on an interval for the brief animation.
    step();
    revealTimer.current = setInterval(step, REVEAL_INTERVAL_MS);

    return () => {
      if (revealTimer.current) {
        clearInterval(revealTimer.current);
        revealTimer.current = null;
      }
    };
  }, [revealed, future, setup]);

  return (
    <div
      ref={containerRef}
      className="chart-view"
      data-testid="chart-view"
      style={{ width: '100%', height: '100%', minHeight: 280 }}
    />
  );
}
