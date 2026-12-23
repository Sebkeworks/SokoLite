'use client';

import { useCallback, useRef, useState } from 'react';

// Grabs one small frame from a reel video as a tiny JPEG data URL. The viewer
// blurs and stretches it behind the reel, so each reel needs only one video
// element. The video must load with crossOrigin="anonymous" for this to work.
export function useReelPosters() {
  const [posters, setPosters] = useState<Record<string, string>>({});
  const postersRef = useRef<Record<string, string>>({});

  const capturePoster = useCallback(
    (id: string, video: HTMLVideoElement | null) => {
      if (!video || postersRef.current[id]) return;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;

      try {
        const width = 128;
        const height = Math.max(
          1,
          Math.round((width * video.videoHeight) / video.videoWidth)
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, width, height);
        const url = canvas.toDataURL('image/jpeg', 0.6);
        postersRef.current[id] = url;
        setPosters((prev) => ({ ...prev, [id]: url }));
      } catch {
        // The frame cannot be read. Keep the plain dark backdrop.
      }
    },
    []
  );

  return { posters, capturePoster };
}
