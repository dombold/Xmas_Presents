"use client";

import { useState } from "react";

/**
 * A wishlist idea's picture, linking to the product. Falls back to a gift tile when there's no
 * picture or the shop won't serve it. Loaded straight from the shop with no referrer.
 */
export default function WishThumbnail({ imageUrl, url, label }: { imageUrl: string | null; url: string | null; label: string }) {
  const [failed, setFailed] = useState(false);
  const showImage = imageUrl && !failed;
  const tile = (
    <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white sm:size-20">
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- any shop's CDN; next/image would need every host allow-listed
        <img
          src={imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="size-full object-contain p-1 transition-transform duration-200 group-hover:scale-105"
        />
      ) : (
        <span aria-hidden className="text-3xl opacity-70">
          🎁
        </span>
      )}
    </span>
  );
  if (!url) return tile;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${label} (new tab)`}
      className="group shrink-0 rounded-lg"
    >
      {tile}
    </a>
  );
}
