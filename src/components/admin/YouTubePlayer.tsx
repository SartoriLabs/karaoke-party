"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

/* Minimal typings for the YouTube IFrame Player API. */
type YTPlayer = {
  loadVideoById: (id: string) => void;
  cueVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  destroy: () => void;
};
type YTNamespace = {
  Player: new (
    el: HTMLElement,
    opts: {
      width?: string;
      height?: string;
      host?: string;
      playerVars?: Record<string, number | string>;
      events?: {
        onReady?: () => void;
        onStateChange?: (e: { data: number }) => void;
        onError?: (e: { data: number }) => void;
      };
    },
  ) => YTPlayer;
};
declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTNamespace> | null = null;
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT!);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return apiPromise;
}

export type PlayerHandle = {
  cue: (videoId: string) => void;
  play: () => void;
  pause: () => void;
  stop: () => void;
};

type Props = {
  onEnded: () => void;
  onError: (code: number) => void;
  onPlaying?: () => void;
};

export const YouTubePlayer = forwardRef<PlayerHandle, Props>(function YouTubePlayer(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const ready = useRef(false);
  const pending = useRef<(() => void)[]>([]);
  const cbs = useRef(props);
  useEffect(() => {
    cbs.current = props;
  });

  useEffect(() => {
    let destroyed = false;
    loadApi().then((YT) => {
      if (destroyed || !host.current) return;
      const el = document.createElement("div");
      host.current.appendChild(el);
      player.current = new YT.Player(el, {
        width: "100%",
        height: "100%",
        // Regular youtube.com (not youtube-nocookie.com) so a viewer signed in
        // to YouTube in this browser is recognized by the embed.
        host: "https://www.youtube.com",
        playerVars: {
          autoplay: 0,
          controls: 1,
          rel: 0,
          playsinline: 1,
          fs: 0,
          enablejsapi: 1,
          origin: window.location.origin,
          widget_referrer: window.location.href,
        },
        events: {
          onReady: () => {
            ready.current = true;
            pending.current.splice(0).forEach((fn) => fn());
          },
          onStateChange: (e) => {
            if (e.data === 0) cbs.current.onEnded();
            if (e.data === 1) cbs.current.onPlaying?.();
          },
          onError: (e) => cbs.current.onError(e.data),
        },
      });
    });
    return () => {
      destroyed = true;
      player.current?.destroy();
      player.current = null;
      ready.current = false;
    };
  }, []);

  useImperativeHandle(ref, () => {
    const run = (fn: (p: YTPlayer) => void) => {
      if (ready.current && player.current) fn(player.current);
      else pending.current.push(() => player.current && fn(player.current));
    };
    return {
      cue: (id) => run((p) => p.cueVideoById(id)),
      play: () => run((p) => p.playVideo()),
      pause: () => run((p) => p.pauseVideo()),
      stop: () => run((p) => p.stopVideo()),
    };
  }, []);

  return <div ref={host} className="size-full [&>div]:size-full [&>iframe]:size-full" />;
});
