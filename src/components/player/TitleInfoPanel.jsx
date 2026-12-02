import React, { useEffect, useRef, useState } from 'react';
import { motion as Motion, useReducedMotion } from 'framer-motion';
import { X, Star } from 'lucide-react';
import { movieApi } from '../../services/movieApi';
import { fallbackGradient } from '../../utils/fallbackArt';
import { Spinner } from '../ui/feedback';

const fmtRuntime = (min) => (min ? (min >= 60 ? `${Math.floor(min / 60)}h ${min % 60}m` : `${min}m`) : null);
const names = (list) => (list || []).map((g) => (typeof g === 'string' ? g : g?.name)).filter(Boolean);

// Title info for the player: the story, the rating and the cast, on demand, without leaving the
// video. Room titles only carry an id and a name, so the full details are fetched when they are
// missing and this panel is opened. Everything else (details page, history) already has them.
const TitleInfoPanel = ({ movie, isTV, season, episode, episodeInfo, onClose, position = 'bottom-24 right-3 sm:right-6', style }) => {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const title = movie.title || movie.name || 'Untitled';
  const overview = movie.overview;
  const cast = movie.cast || [];
  const needs = !overview || !cast.length;
  const [fetched, setFetched] = useState(null);
  const [status, setStatus] = useState(needs ? 'loading' : 'ready'); // loading | ready | error
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!needs || !movie.id) return undefined;
    let cancelled = false;
    movieApi.getDetails(isTV ? 'tv' : 'movie', movie.id).then(
      (details) => { if (!cancelled) { setFetched(details); setStatus('ready'); } },
      () => { if (!cancelled) setStatus('error'); },
    );
    return () => { cancelled = true; };
  }, [needs, movie.id, isTV, attempt]);

  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target) && !e.target.closest?.('[data-info-toggle]')) onCloseRef.current?.(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onCloseRef.current?.(); } };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    ref.current?.querySelector('[data-title-info-heading]')?.focus({ preventScroll: true });
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true); };
  }, []);

  const info = fetched || movie;
  const rating = Number(info.vote_average || info.rating || 0);
  const votes = Number(info.votes || 0);
  const genres = names(info.genres).slice(0, 4);
  const people = (info.cast || []).slice(0, 12);
  const year = info.year || String(info.release_date || info.first_air_date || '').slice(0, 4);
  const length = isTV
    ? (info.seasons ? `${info.seasons} season${info.seasons > 1 ? 's' : ''}` : null)
    : fmtRuntime(info.runtime);
  const about = (isTV && episodeInfo?.overview) || info.overview;
  const loading = status === 'loading';
  const empty = !about && !rating && !people.length;
  const retry = () => { setStatus('loading'); setAttempt((a) => a + 1); };

  return (
    <Motion.div
      ref={ref}
      role="dialog"
      aria-labelledby="title-info-heading"
      initial={reduce ? false : { opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={style}
      className={`absolute ${position} z-40 flex w-[min(380px,calc(100vw-24px))] max-h-[min(560px,calc(100svh-140px))] flex-col overflow-hidden rounded-panel border border-white/10 bg-[#111116]/95 font-body text-white shadow-[0_24px_60px_-12px_rgb(0_0_0/0.9)] backdrop-blur-xl`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-white/10 px-4 pb-3 pt-3.5">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-accent-text">About</p>
          <h2 id="title-info-heading" data-title-info-heading tabIndex={-1} className="mt-1 font-display text-xl uppercase leading-tight outline-none">{title}</h2>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-white/55">
            {isTV ? <span>Season {season} · Episode {episode}</span> : null}
            {[year, length, isTV ? 'Series' : 'Movie'].filter(Boolean).map((t) => (
              <span key={t} className="before:mr-2 before:text-white/30 before:content-['·'] first:before:hidden">{t}</span>
            ))}
          </p>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"><X size={18} aria-hidden="true" /></button>
      </header>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-4 hide-scrollbar">
        {loading && !about && (
          <div className="flex justify-center py-8"><Spinner size={28} /></div>
        )}

        {status === 'error' && !about && (
          <div className="rounded-panel border border-white/10 bg-white/[0.03] px-3 py-4 text-center text-sm text-white/65">
            <p>Could not load the details for this title.</p>
            <button type="button" onClick={retry} className="mt-3 inline-flex h-9 items-center rounded-full border border-white/20 px-4 text-xs font-semibold text-white hover:bg-white/10">Try again</button>
          </div>
        )}

        {empty && !loading && status !== 'error' && (
          <p className="text-sm leading-6 text-white/60">No description is available for this title yet.</p>
        )}

        {isTV && episodeInfo?.name && (
          <section aria-labelledby="title-info-episode">
            <p id="title-info-episode" className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/40">This episode</p>
            <p className="mt-1 text-sm font-semibold text-white/90">{episodeInfo.name}</p>
          </section>
        )}

        {about && (
          <section aria-labelledby="title-info-story">
            <h3 id="title-info-story" className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/40">Story</h3>
            <p className="mt-1.5 text-sm leading-6 text-white/75">{about}</p>
          </section>
        )}

        {(rating > 0 || genres.length > 0) && (
          <section aria-labelledby="title-info-rating">
            <h3 id="title-info-rating" className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/40">Rating</h3>
            {rating > 0 && (
              <div className="mt-1.5 flex items-center gap-3">
                <p className="flex items-baseline gap-1">
                  <span className="inline-flex items-center gap-1.5 font-display text-4xl leading-none text-rating"><Star size={22} className="fill-rating text-rating" aria-hidden="true" />{rating.toFixed(1)}</span>
                  <span className="text-sm text-white/45">/10</span>
                </p>
                <span className="text-xs leading-4 text-white/55">{votes > 0 ? `${votes.toLocaleString()} TMDB ratings` : 'TMDB rating'}</span>
              </div>
            )}
            {genres.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Genres">
                {genres.map((g) => <li key={g} className="rounded-full bg-white/[0.07] px-2.5 py-1 text-xs text-white/75">{g}</li>)}
              </ul>
            )}
          </section>
        )}

        {loading && about && people.length === 0 && (
          <p className="flex items-center gap-2 text-xs text-white/45"><Spinner size={14} /> Loading cast…</p>
        )}

        {people.length > 0 && (
          <section aria-labelledby="title-info-cast">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="title-info-cast" className="text-[10px] font-bold uppercase tracking-[0.12em] text-white/40">Cast</h3>
              <span className="text-[10px] tabular-nums text-white/35">{people.length}</span>
            </div>
            <ul className="panel-scroll mt-2 max-h-[216px] space-y-1.5 overflow-y-auto overscroll-contain pr-1.5" aria-label="Cast">
              {people.map((p, i) => (
                <li key={p.id || `${p.name}-${i}`} className="flex items-center gap-2.5 rounded-xl px-1 py-1.5">
                  <span className="block h-10 w-10 shrink-0 overflow-hidden rounded-full bg-raised" style={p.profile ? undefined : { backgroundImage: fallbackGradient(p.id || p.name) }}>
                    {p.profile && <img src={p.profile.replace('/w500/', '/w185/')} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-white/90" title={p.name}>{p.name}</span>
                    {p.character && <span className="block truncate text-[11px] text-white/45" title={p.character}>{p.character}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {status === 'error' && about && (
          <p className="text-xs text-white/40">The cast and rating could not load. <button type="button" onClick={retry} className="font-semibold text-white underline underline-offset-2">Try again</button></p>
        )}
      </div>
    </Motion.div>
  );
};

export default TitleInfoPanel;
