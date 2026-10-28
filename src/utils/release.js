// Whether a TMDB title is out yet. A title is upcoming when its first release (movie) or first
// air date (TV) is still ahead, read as local midnight. A movie with no date at all is also
// upcoming while TMDB's status says it is not out (status only comes with full details).
const NOT_OUT = new Set(['Rumored', 'Planned', 'In Production', 'Post Production']);

export const releaseDateOf = (item) => {
  const d = String(item?.releaseDate || item?.release_date || item?.first_air_date || '');
  return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
};

export const isUpcoming = (item, type = item?.type || item?.media_type) => {
  const date = releaseDateOf(item);
  if (date) return new Date(`${date}T00:00:00`).getTime() > Date.now();
  return type !== 'tv' && NOT_OUT.has(item?.status);
};

// "12 Dec 2026", or null when TMDB has no exact date.
export const formatReleaseDate = (item) => {
  const date = releaseDateOf(item);
  return date ? new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : null;
};
