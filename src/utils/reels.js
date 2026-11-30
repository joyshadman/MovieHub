import { movieApi } from '../services/movieApi';

const CONCURRENCY = 6;

// Fisher Yates shuffle. Each feed build gets a fresh order from Math.random, so a reload or retry
// can pick a different set of trending titles while still drawing from both daily trending lists.
const shuffle = (items) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// Build the reel feed from daily trending movies and shows. Each type is shuffled before the two
// lists are interleaved, so the first 20 titles with trailer keys change on every load. Titles with
// no trailer key are skipped, and the resolved feed keeps the chosen order.
export const buildReelFeed = async (limit = 20) => {
  const [movies, shows] = await Promise.all([
    movieApi.getTrendingForReels('movie'),
    movieApi.getTrendingForReels('tv'),
  ]);

  const mixedMovies = shuffle(movies);
  const mixedShows = shuffle(shows);
  const candidates = [];
  const longer = Math.max(mixedMovies.length, mixedShows.length);
  for (let index = 0; index < longer; index += 1) {
    if (mixedMovies[index]) candidates.push(mixedMovies[index]);
    if (mixedShows[index]) candidates.push(mixedShows[index]);
  }

  const results = new Array(candidates.length);
  let cursor = 0;
  let found = 0;
  const worker = async () => {
    while (cursor < candidates.length && found < limit) {
      const position = cursor;
      cursor += 1;
      const item = candidates[position];
      const key = await movieApi.getTrailerKey(item.type, item.id);
      results[position] = key ? { ...item, trailerKey: key } : null;
      if (key) found += 1;
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results.filter(Boolean).slice(0, limit);
};
