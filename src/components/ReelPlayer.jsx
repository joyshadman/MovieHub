import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';

const YT_ORIGIN = 'https://www.youtube-nocookie.com';
const START_AT = 6;
const SOUND_CHECK_MS = 1200;

// One YouTube trailer for the reels feed. It asks for sound first, then keeps playing muted if the
// browser refuses. The parent owns navigation, this component owns only the embed and sound state.
const ReelPlayer = ({ videoKey, image, fallbackStyle, title, paused = false, onEnded }) => {
  const frameRef = useRef(null);
  const readyRef = useRef(false);
  const endedRef = useRef(false);
  const playingRef = useRef(false);
  const mutedRef = useRef(false);
  const userMutedRef = useRef(false);
  const onEndedRef = useRef(onEnded);
  const [state, setState] = useState({ ready: false, muted: false, failed: false, ended: false });
  const [pageVisible, setPageVisible] = useState(() => typeof document === 'undefined' || !document.hidden);

  useEffect(() => { onEndedRef.current = onEnded; }, [onEnded]);

  const send = useCallback((func, args = []) => {
    frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YT_ORIGIN);
  }, []);

  const applyMuted = useCallback((muted) => {
    mutedRef.current = muted;
    setState((s) => ({ ...s, muted }));
  }, []);

  useEffect(() => {
    if (!videoKey || state.failed) return undefined;
    const onMessage = (event) => {
      if (event.origin !== YT_ORIGIN || event.source !== frameRef.current?.contentWindow) return;
      let data;
      try { data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
      if (!data?.event) return;
      readyRef.current = true;
      const playerState = data.event === 'onStateChange' ? data.info : data.info?.playerState;

      if (data.event === 'onError') {
        setState((s) => ({ ...s, failed: true }));
      }
      if (typeof data.info?.muted === 'boolean') {
        applyMuted(data.info.muted);
      }
      if (playerState === 1) playingRef.current = true;
      if (playerState === 0 || playerState === 2) playingRef.current = false;
      if (playerState === 0 && !endedRef.current) {
        endedRef.current = true;
        setState((s) => ({ ...s, ended: true }));
        onEndedRef.current?.();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [videoKey, state.failed, applyMuted]);

  const handleLoad = () => {
    let tries = 0;
    readyRef.current = false;
    const ping = () => {
      frameRef.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: videoKey, channel: 'widget' }), YT_ORIGIN);
    };
    ping();
    const timer = setInterval(() => {
      tries += 1;
      if (readyRef.current || tries > 40 || !frameRef.current) { clearInterval(timer); return; }
      ping();
    }, 250);
  };

  // Ask for sound as soon as the embed reports ready. If the browser refuses, YouTube reports the
  // player as muted and the timer keeps the reel moving silently with a visible unmute control.
  useEffect(() => {
    if (!state.ready || state.failed || state.ended) return undefined;
    send('setVolume', [70]);
    send('unMute');
    if (!document.hidden) send('playVideo');
    const timer = setTimeout(() => {
      if (endedRef.current || state.failed || userMutedRef.current) return;
      if (mutedRef.current || !playingRef.current) {
        send('mute');
        applyMuted(true);
        if (!document.hidden) send('playVideo');
      }
    }, SOUND_CHECK_MS);
    return () => clearTimeout(timer);
  }, [state.ready, state.failed, state.ended, send, applyMuted]);

  useEffect(() => {
    const onVisibility = () => setPageVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const shouldPlay = state.ready && !state.failed && !state.ended && !paused && pageVisible;
  const pausedByUs = useRef(false);
  useEffect(() => {
    if (!state.ready || state.ended || state.failed) return;
    if (!shouldPlay) {
      send('pauseVideo');
      pausedByUs.current = true;
    } else if (pausedByUs.current) {
      send('playVideo');
      pausedByUs.current = false;
    }
  }, [state.ready, state.ended, state.failed, shouldPlay, send]);

  const toggleSound = () => {
    if (mutedRef.current) {
      userMutedRef.current = false;
      send('unMute');
      send('setVolume', [70]);
      applyMuted(false);
    } else {
      userMutedRef.current = true;
      send('mute');
      applyMuted(true);
    }
  };

  const src = videoKey && !state.failed
    ? `${YT_ORIGIN}/embed/${videoKey}?autoplay=1&mute=0&controls=0&start=${START_AT}` +
      `&playsinline=1&rel=0&iv_load_policy=3&disablekb=1&fs=0&modestbranding=1&enablejsapi=1` +
      `&origin=${encodeURIComponent(window.location.origin)}`
    : null;

  return (
    <div className="absolute inset-0 overflow-hidden bg-canvas [container-type:size]">
      {image ? (
        <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0" style={fallbackStyle} />
      )}

      {src && (
        <iframe
          ref={frameRef}
          key={videoKey}
          src={src}
          title={`${title} trailer`}
          tabIndex={-1}
          allow="autoplay; encrypted-media; picture-in-picture"
          onLoad={handleLoad}
          style={{ width: 'max(100cqw, 177.78cqh)', height: 'max(100cqh, 56.25cqw)', scale: 1.02 }}
          className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 border-0"
        />
      )}

      {state.failed && (
        <p className="absolute inset-x-0 top-1/3 text-center font-body text-sm text-white/70">Trailer unavailable</p>
      )}

      {src && (
        <button
          type="button"
          onClick={toggleSound}
          aria-label={state.muted ? 'Unmute trailer' : 'Mute trailer'}
          title={state.muted ? 'Unmute' : 'Mute'}
          className="absolute right-4 top-24 z-30 flex h-11 w-11 items-center justify-center rounded-full glass text-white hover:bg-white/20 motion-safe:transition-all motion-safe:active:scale-90"
        >
          {state.muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
};

export default ReelPlayer;
