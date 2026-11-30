import React, { useCallback, useEffect, useState } from 'react';
import { motion as Motion, useReducedMotion } from 'framer-motion';
import { Helmet } from 'react-helmet';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronDown, ChevronUp, Film, Play, Plus, RotateCcw } from 'lucide-react';
import ReelPlayer from '../components/ReelPlayer';
import Button, { IconButton } from '../components/ui/Button';
import { EmptyState, ErrorState } from '../components/ui/feedback';
import { useWatchlist } from '../context/WatchlistContext';
import { fallbackGradient } from '../utils/fallbackArt';
import { buildReelFeed } from '../utils/reels';

const ReelSkeleton = () => (
  <div role="status" className="relative h-[100svh] w-full overflow-hidden bg-canvas">
    <span className="sr-only">Loading trailers</span>
    <div className="absolute inset-0 motion-safe:animate-pulse bg-card" />
    <div className="absolute inset-x-5 bottom-24 mx-auto max-w-lg space-y-3 md:left-16 md:right-auto md:bottom-28">
      <div className="h-10 w-2/3 rounded-control bg-raised motion-safe:animate-pulse" />
      <div className="h-4 w-1/3 rounded-control bg-raised motion-safe:animate-pulse" />
      <div className="flex gap-3">
        <div className="h-11 w-28 rounded-full bg-raised motion-safe:animate-pulse" />
        <div className="h-11 w-24 rounded-full bg-raised motion-safe:animate-pulse" />
      </div>
    </div>
  </div>
);

const Reels = () => {
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const watchlist = useWatchlist();
  const [reels, setReels] = useState([]);
  const [status, setStatus] = useState('loading');
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const reload = () => {
    setStatus('loading');
    setReels([]);
    setIndex(0);
    setFinished(false);
    setAttempt((current) => current + 1);
  };

  useEffect(() => {
    let cancelled = false;
    buildReelFeed(20).then((feed) => {
      if (cancelled) return;
      setReels(feed);
      setStatus(feed.length ? 'ready' : 'empty');
    }).catch(() => {
      if (!cancelled) setStatus('error');
    });
    return () => { cancelled = true; };
  }, [attempt]);

  const move = useCallback((delta) => {
    setFinished(false);
    setIndex((current) => Math.min(Math.max(current + delta, 0), reels.length - 1));
  }, [reels.length]);

  const handleEnded = useCallback(() => {
    if (index >= reels.length - 1) setFinished(true);
    else setIndex(index + 1);
  }, [index, reels.length]);

  const replay = () => {
    setFinished(false);
    setIndex(0);
  };

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault();
        move(1);
      }
      if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault();
        move(-1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const openPlayer = () => {
    const reel = reels[index];
    if (reel) navigate(`/details/${reel.type}/${reel.id}`, { state: { play: true } });
  };

  const reel = reels[index];
  const saved = reel ? watchlist?.isSaved(reel.id) : false;
  const canGoBack = index > 0;
  const canGoNext = index < reels.length - 1;

  return (
    <div className="relative h-[100svh] w-full overflow-hidden bg-canvas font-body text-white">
      <Helmet><title>Reels · MovieHub</title></Helmet>

      {status === 'loading' && <ReelSkeleton />}

      {status === 'error' && (
        <div className="flex h-full items-center justify-center px-5">
          <ErrorState
            title="Reels could not load"
            message="The trending feed did not answer. Try again in a moment."
            onRetry={reload}
            className="w-full max-w-md border-line bg-sheet"
          />
        </div>
      )}

      {status === 'empty' && (
        <div className="flex h-full items-center justify-center px-5">
          <EmptyState
            icon={<Film size={28} aria-hidden="true" />}
            title="No trailers right now"
            message="None of today's trending titles have a trailer ready. Browse the catalogue instead."
            action={<Button to="/movies" variant="light" size="sm">Browse movies</Button>}
            className="w-full max-w-md border-line bg-sheet"
          />
        </div>
      )}

      {status === 'ready' && reel && (
        <Motion.div
          key={reel.trailerKey}
          initial={reducedMotion ? false : { opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
          drag={reducedMotion ? false : 'y'}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={0.16}
          onDragEnd={(_, info) => {
            if (info.offset.y < -80) move(1);
            if (info.offset.y > 80) move(-1);
          }}
          className="absolute inset-0"
        >
          <ReelPlayer
            videoKey={reel.trailerKey}
            image={reel.backdrop || reel.image}
            fallbackStyle={{ backgroundImage: fallbackGradient(reel.id) }}
            title={reel.title}
            onEnded={handleEnded}
          />

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-canvas via-canvas/70 to-transparent" aria-hidden="true" />
          <div className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/70 to-transparent" aria-hidden="true" />

          <div className="absolute left-4 top-24 z-20 md:left-16 md:top-28">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
              {index + 1} of {reels.length}
            </p>
          </div>

          <div className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2" aria-hidden="true">
            {reels.map((item, position) => (
              <span
                key={`${item.type}-${item.id}`}
                className={`w-1 rounded-full motion-safe:transition-all ${position === index ? 'h-5 bg-white' : 'h-1 bg-white/40'}`}
              />
            ))}
          </div>

          <div className="absolute right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col gap-2 md:right-10">
            <IconButton label="Previous reel" variant="glass" size="sm" disabled={!canGoBack} onClick={() => move(-1)}>
              <ChevronUp size={20} aria-hidden="true" />
            </IconButton>
            <IconButton label="Next reel" variant="glass" size="sm" disabled={!canGoNext} onClick={() => move(1)}>
              <ChevronDown size={20} aria-hidden="true" />
            </IconButton>
          </div>

          {finished && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-canvas/45">
              <Button variant="light" icon={<RotateCcw size={17} aria-hidden="true" />} onClick={replay}>
                Watch again
              </Button>
            </div>
          )}

          <div className="absolute inset-x-0 bottom-0 z-20 px-5 pb-28 pt-10 md:px-16 md:pb-16">
            <div className="mx-auto max-w-2xl md:mx-0">
              <div className="mb-3 h-0.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-white/80 motion-safe:transition-all"
                  style={{ width: `${((index + 1) / reels.length) * 100}%` }}
                />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/65">
                {reel.type === 'tv' ? 'Series' : 'Movie'} · {reel.year}
              </p>
              <h1 className="mt-1 font-display text-display-md uppercase leading-none drop-shadow-lg md:text-display-lg">
                {reel.title}
              </h1>
              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                <Button variant="light" icon={<Play size={16} className="fill-current" aria-hidden="true" />} onClick={openPlayer}>
                  Play
                </Button>
                <Button variant="glass" onClick={() => navigate(`/details/${reel.type}/${reel.id}`)}>
                  Details
                </Button>
                <IconButton
                  label={saved ? 'Remove from My List' : 'Add to My List'}
                  variant="glass"
                  active={!!saved}
                  aria-pressed={!!saved}
                  disabled={watchlist?.isPending(reel.id)}
                  onClick={() => watchlist?.toggle(reel)}
                >
                  {saved ? <Check size={19} aria-hidden="true" /> : <Plus size={19} aria-hidden="true" />}
                </IconButton>
              </div>
            </div>
          </div>
        </Motion.div>
      )}
    </div>
  );
};

export default Reels;
