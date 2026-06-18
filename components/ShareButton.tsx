'use client';

// components/ShareButton.tsx
// Self-contained share control for the result card (spec §4, §8). Given the
// user's ShareStats it builds the spoiler-free share image URL via lib/share.ts
// and offers: Copy link, native share (when available), and Download image.
//
// This is a drop-in: the pages import and place it during Phase 7. It is NOT
// wired into any page here, by design.

import { useState } from 'react';
import { shareImageUrl, type ShareStats } from '@/lib/share';

interface ShareButtonProps {
  stats: ShareStats;
}

const SHARE_TITLE = 'ChartSense';
const SHARE_TEXT = 'Training my chart-reading eye on ChartSense.';

export default function ShareButton({ stats }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  // Absolute URL when we can build one (browser), else root-relative. The OG
  // image URL is itself the shareable artifact — it carries no spoilers.
  const origin =
    typeof window !== 'undefined' ? window.location.origin : undefined;
  const imageUrl = shareImageUrl(stats, origin);

  function flashCopied() {
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(imageUrl);
      flashCopied();
    } catch {
      // Clipboard can be blocked (insecure context / permissions). Fall back to
      // opening the image so the user can still grab the link.
      window.open(imageUrl, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleNativeShare() {
    const data: ShareData = {
      title: SHARE_TITLE,
      text: SHARE_TEXT,
      url: imageUrl,
    };
    try {
      if (
        typeof navigator.canShare === 'function' &&
        !navigator.canShare(data)
      ) {
        // Browser says it can't share this payload — fall back to copy.
        await handleCopy();
        return;
      }
      await navigator.share(data);
    } catch {
      // User cancelled or share failed — no-op (cancellation isn't an error).
    }
  }

  function handleDownload() {
    window.open(imageUrl, '_blank', 'noopener,noreferrer');
  }

  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div className="share-button">
      <button type="button" className="share-btn" onClick={handleCopy}>
        {copied ? 'Copied!' : 'Copy link'}
      </button>

      {canNativeShare && (
        <button
          type="button"
          className="share-btn"
          onClick={handleNativeShare}
        >
          Share
        </button>
      )}

      <button type="button" className="share-btn" onClick={handleDownload}>
        Download image
      </button>
    </div>
  );
}
