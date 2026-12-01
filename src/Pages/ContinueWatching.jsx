/* eslint-disable react-hooks/exhaustive-deps */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, X, Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import { animate, useReducedMotion } from 'framer-motion';
import { db } from '../components/firebase';
import { doc, updateDoc } from 'firebase/firestore';
import toast from 'react-hot-toast';
import SectionHeader from '../components/ui/SectionHeader';
import { ConfirmDialog } from '../components/ui/Modal';
import { fallbackGradient } from '../utils/fallbackArt';
import { itemType, subscribeHistory, resumeFrom, formatLeft } from '../services/watchHistory';

const artFor = (movie) =>
  movie.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${movie.backdrop_path}`
    : movie.poster_path
    ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
    : movie.backdrop || movie.image || null;

const clamp = (value, max) => Math.max(0, Math.min(value, max));
const DRAG_THRESHOLD = 6;
// Matches the premium easing token in index.css. Duration stays short so a release feels settled.
const SNAP_DURATION = 0.38;
const SNAP_EASE = [0.22, 1, 0.36, 1];

// Figma "Landscape Card": 16:9 art, glass play button, title, episode or type, progress bar.
// A card resumes in the player at the saved episode and second (onResume); without onResume it
// opens the details page as before.
const ContinueWatching = ({ user, onMovieClick, onResume }) => {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  const [clearing, setClearing] = useState(false);

  const scrollRef = useRef(null);
  const reducedMotion = useReducedMotion();
  // One mutable drag record. Pointer moves must not call setState, that re-rendered every card and
  // made the old row stutter. A single frame is scheduled per move to write scrollLeft.
  const drag = useRef({ active: false, engaged: false, pointerId: null, downX: 0, startX: 0, startY: 0, startLeft: 0, x: 0, moved: 0, frame: 0 });
  const scrollAnim = useRef(null);

  useEffect(() => {
    if (!user) {
      setHistory([]);
      setLoading(false);
      return;
    }
    return subscribeHistory(user.uid, (items) => {
      setHistory(items);
      setLoading(false);
    });
  }, [user?.uid]);

  useEffect(() => () => {
    scrollAnim.current?.stop();
    if (drag.current.frame) cancelAnimationFrame(drag.current.frame);
  }, []);

  const animateScrollTo = useCallback((target) => {
    const el = scrollRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const to = clamp(target, max);
    const from = el.scrollLeft;
    scrollAnim.current?.stop();
    scrollAnim.current = null;
    if (reducedMotion || Math.abs(to - from) < 1) {
      el.scrollLeft = to;
      return;
    }
    scrollAnim.current = animate(from, to, {
      duration: SNAP_DURATION,
      ease: SNAP_EASE,
      onUpdate: (value) => { if (scrollRef.current) scrollRef.current.scrollLeft = value; },
      onComplete: () => { scrollAnim.current = null; },
    });
  }, [reducedMotion]);

  const snapToNearestCard = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const edge = el.getBoundingClientRect().left;
    const targets = Array.from(el.children).map((card) =>
      clamp(el.scrollLeft + card.getBoundingClientRect().left - edge - pad, max)
    );
    if (targets.length === 0) { animateScrollTo(el.scrollLeft); return; }
    const nearest = targets.reduce((best, target) =>
      Math.abs(target - el.scrollLeft) < Math.abs(best - el.scrollLeft) ? target : best
    , targets[0]);
    animateScrollTo(nearest);
  }, [animateScrollTo]);

  const scrollByCard = useCallback((direction) => {
    const el = scrollRef.current;
    if (!el) return;
    const card = el.children[0];
    const style = getComputedStyle(el);
    const gap = parseFloat(style.columnGap || style.gap) || 0;
    const step = card ? card.getBoundingClientRect().width + gap : el.clientWidth * 0.8;
    animateScrollTo(el.scrollLeft + direction * step);
  }, [animateScrollTo]);

  const handlePointerDown = (e) => {
    // Touch uses the browser's own horizontal scroll with card snapping. This drag path is mouse
    // only, so it must not claim a finger gesture or block native scrolling on a phone.
    if (e.pointerType !== 'mouse' || reducedMotion) return;
    if (e.button !== 0) return;
    const el = scrollRef.current;
    if (!el) return;
    scrollAnim.current?.stop();
    scrollAnim.current = null;
    const d = drag.current;
    d.active = true;
    d.engaged = false;
    d.pointerId = e.pointerId;
    d.downX = e.clientX;
    d.startX = e.clientX;
    d.startY = e.clientY;
    d.startLeft = el.scrollLeft;
    d.x = e.clientX;
    d.moved = 0;
  };

  const handlePointerMove = (e) => {
    const d = drag.current;
    if (!d.active || e.pointerId !== d.pointerId) return;
    d.x = e.clientX;
    const dx = e.clientX - d.downX;
    const dy = e.clientY - d.startY;
    d.moved = Math.max(d.moved, Math.abs(dx));
    if (!d.engaged) {
      if (Math.abs(dx) < DRAG_THRESHOLD) return;
      if (Math.abs(dx) < Math.abs(dy)) { d.active = false; return; } // let vertical page scroll win
      d.engaged = true;
      d.startX = e.clientX; // start the row at the pointer, so the threshold is not a visible jump
      d.startLeft = scrollRef.current?.scrollLeft ?? d.startLeft;
      scrollRef.current?.setPointerCapture?.(e.pointerId);
      if (scrollRef.current) scrollRef.current.style.userSelect = 'none';
    }
    if (d.frame) return;
    d.frame = requestAnimationFrame(() => {
      d.frame = 0;
      if (scrollRef.current) scrollRef.current.scrollLeft = d.startLeft - (d.x - d.startX);
    });
  };

  const endDrag = (e) => {
    const d = drag.current;
    if (!d.active) return;
    if (e && d.pointerId !== null && e.pointerId !== d.pointerId) return;
    const pointerId = d.pointerId;
    const wasEngaged = d.engaged;
    if (d.frame) { cancelAnimationFrame(d.frame); d.frame = 0; }
    d.active = false;
    d.engaged = false;
    d.pointerId = null;
    if (scrollRef.current) {
      scrollRef.current.style.userSelect = '';
      if (pointerId !== null && scrollRef.current.hasPointerCapture?.(pointerId)) {
        scrollRef.current.releasePointerCapture(pointerId);
      }
    }
    if (wasEngaged) snapToNearestCard();
  };

  const handleKeyDown = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    scrollByCard(e.key === 'ArrowRight' ? 1 : -1);
  };

  // Only the click that follows a pointer drag is suppressed. Keyboard activation arrives with
  // detail 0 and must still work even if an earlier drag left moved above the threshold.
  const isDragClick = (e) => e.detail > 0 && drag.current.moved > 8;

  const handlePlayClick = (movie, e) => {
    e.stopPropagation();
    if (isDragClick(e)) return;
    if (onResume) onResume(movie, resumeFrom(movie));
    else onMovieClick(movie);
  };

  const deleteFromHistory = async (movie, e) => {
    e.stopPropagation();
    if (isDragClick(e)) return;
    try {
      const updated = history.filter(
        (item) => !(String(item.id) === String(movie.id) && itemType(item) === itemType(movie))
      );
      await updateDoc(doc(db, 'history', user.uid), { items: updated });
      toast.success('Removed from Continue Watching');
    } catch {
      toast.error('Could not remove it. Try again.');
    }
  };

  const clearAllHistory = async () => {
    setClearing(true);
    try {
      await updateDoc(doc(db, 'history', user.uid), { items: [] });
      setIsConfirmOpen(false);
      toast.success('Watch history cleared');
    } catch {
      toast.error('Could not clear history. Try again.');
    } finally {
      setClearing(false);
    }
  };

  if (!user || loading || history.length === 0) return null;

  const firstName = (user.displayName || '').split(' ')[0];

  return (
    <section aria-labelledby="continue-watching" className="select-none">
      <div className="px-4 md:px-8 lg:px-16">
        <SectionHeader
          id="continue-watching"
          title={firstName ? `Continue Watching for ${firstName}` : 'Continue Watching'}
          action={
            <button
              type="button"
              onClick={() => setIsConfirmOpen(true)}
              className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-white rounded-full px-2 py-1"
            >
              <Trash2 size={15} aria-hidden="true" /> Clear all
            </button>
          }
        />
      </div>

      <div className="relative group/continue">
        <button
          type="button"
          onClick={() => scrollByCard(-1)}
          aria-label="Scroll Continue Watching left"
          className="hidden md:flex absolute left-3 lg:left-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full bg-black/60 border border-line text-white opacity-0 group-hover/continue:opacity-100 focus-visible:opacity-100 hover:bg-white/20 motion-safe:transition-opacity"
        >
          <ChevronLeft size={22} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => scrollByCard(1)}
          aria-label="Scroll Continue Watching right"
          className="hidden md:flex absolute right-3 lg:right-6 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full bg-black/60 border border-line text-white opacity-0 group-hover/continue:opacity-100 focus-visible:opacity-100 hover:bg-white/20 motion-safe:transition-opacity"
        >
          <ChevronRight size={22} aria-hidden="true" />
        </button>

        <ul
          ref={scrollRef}
          tabIndex={0}
          aria-label="Continue Watching titles"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
          onKeyDown={handleKeyDown}
          onDragStart={(e) => e.preventDefault()}
          className="hide-scrollbar flex gap-3 md:gap-4 overflow-x-auto overscroll-x-contain px-4 md:px-8 lg:px-16 pb-4 scroll-px-4 md:scroll-px-8 lg:scroll-px-16 touch-auto pointer-fine:cursor-grab pointer-fine:active:cursor-grabbing pointer-coarse:snap-x pointer-coarse:snap-mandatory motion-reduce:snap-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          {history.map((movie) => {
            const art = artFor(movie);
            const title = movie.title || movie.name || 'Untitled';
            const resume = resumeFrom(movie);
            const episode = itemType(movie) === 'tv' ? `S${resume.season} · E${resume.episode}` : 'Movie';
            // Old items carried a fixed 90 percent that meant nothing; only real progress shows.
            const progress = resume.duration > 0 ? resume.percent : 0;
            const left = formatLeft(resume.leftSec);
            return (
              <li key={`${itemType(movie)}-${movie.id}`} className="group relative shrink-0 w-[260px] sm:w-[300px] lg:w-[320px] pointer-coarse:snap-start">
                <div
                  className="relative aspect-video overflow-hidden rounded-card border border-line bg-card"
                  style={art ? undefined : { backgroundImage: fallbackGradient(movie.id) }}
                >
                  {art && (
                    <img src={art} alt="" draggable="false" className="h-full w-full object-cover pointer-events-none motion-safe:transition-transform duration-500 motion-safe:group-hover:scale-105" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/10" />
                  <span className="absolute inset-0 m-auto h-12 w-12 rounded-full glass flex items-center justify-center pointer-events-none motion-safe:transition-transform group-hover:scale-110">
                    <Play size={18} className="ml-0.5 fill-white text-white" aria-hidden="true" />
                  </span>
                  <div className="absolute inset-x-0 bottom-0 px-3 pb-3">
                    <div className="flex items-end justify-between gap-3 mb-2">
                      <h3 className="text-sm font-semibold text-white truncate">{title}</h3>
                      <span className="text-[11px] text-muted whitespace-nowrap">{episode}{left && progress > 0 ? ` · ${left}` : ''}</span>
                    </div>
                    <div className="h-1 rounded-full bg-white/20 overflow-hidden" role="progressbar" aria-label={`${title} progress`} aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
                      <div className="h-full bg-accent rounded-full" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => handlePlayClick(movie, e)}
                  aria-label={`Resume ${title}, ${episode}`}
                  className="absolute inset-0 rounded-card"
                />
                <button
                  type="button"
                  onClick={(e) => deleteFromHistory(movie, e)}
                  aria-label={`Remove ${title} from Continue Watching`}
                  className="absolute top-2.5 right-2.5 z-10 h-8 w-8 rounded-full bg-black/55 border border-line backdrop-blur-sm flex items-center justify-center text-white hover:bg-accent hover:border-accent opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:focus-visible:opacity-100 motion-safe:transition-opacity"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <ConfirmDialog
        open={isConfirmOpen}
        onClose={() => setIsConfirmOpen(false)}
        onConfirm={clearAllHistory}
        loading={clearing}
        title="Clear watch history?"
        message="This removes every title from Continue Watching on all your devices. It cannot be undone."
        confirmLabel="Clear history"
      />
    </section>
  );
};

export default ContinueWatching;
