import React, { useState, useEffect, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { auth } from './components/firebase';
import { writePresence, markOffline, activityFor, getDeviceModel, getBrowser, getIpAddress, HEARTBEAT_MS } from './services/presence';
import { onAuthStateChanged, getRedirectResult } from 'firebase/auth';
import { Toaster } from 'react-hot-toast';

import LoadingScreen from './components/LoadingScreen';
import Navbar from './components/Navbar';
import Tour from './components/Tour';
import Footer from './components/Footer';
import { WatchlistProvider } from './context/WatchlistContext';
import { Spinner } from './components/ui/feedback';
import Maintenance from './components/Maintenance';
import AiChat from './components/AiChat';
import { subscribeSiteConfig } from './services/siteConfig';
import { isOwner } from './config/owner';

const Home = lazy(() => import('./Pages/Home'));
const SearchPage = lazy(() => import('./Pages/Search'));
const MyList = lazy(() => import('./Pages/MyList'));
const Categories = lazy(() => import('./Pages/Categories'));
const CategoryPage = lazy(() => import('./Pages/CategoryPage'));
const CollectionPage = lazy(() => import('./Pages/CollectionPage'));
const BrowsePage = lazy(() => import('./Pages/BrowsePage'));
const MovieDetails = lazy(() => import('./Pages/MovieDetails'));
const About = lazy(() => import('./Pages/About'));
const Login = lazy(() => import('./Pages/auth/Login'));
const Signup = lazy(() => import('./Pages/auth/Signup'));
const ForgotPassword = lazy(() => import('./Pages/auth/ForgotPassword'));
const NotFound = lazy(() => import('./Pages/NotFound'));
const Admin = lazy(() => import('./Pages/Admin'));
const TogetherRoom = lazy(() => import('./Pages/TogetherRoom'));
const Anime = lazy(() => import('./Pages/Anime'));
const AnimeRedirect = lazy(() => import('./Pages/AnimeRedirect'));
const Reels = lazy(() => import('./Pages/Reels'));

const AUTH_PATHS = ['/login', '/signup', '/forgot-password'];

// Signed in visitors have no reason to see the auth pages.
const GuestOnly = ({ user, children }) => (user ? <Navigate to="/" replace /> : children);

const RouteFallback = () => (
  <div className="font-body min-h-[70vh] flex flex-col items-center justify-center bg-canvas text-white gap-4 px-6">
    <Spinner size={36} />
    <p className="text-[11px] uppercase tracking-[0.08em] font-medium text-muted">Loading</p>
  </div>
);

const ScrollToTop = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

const AppContent = ({ user, authReady, site, isAppReady }) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Visitor tracker (src/services/presence.js): the current page on every route change,
  // a heartbeat while the tab is visible, and offline when the tab is hidden or closed.
  useEffect(() => {
    if (!user || !isAppReady) return;
    writePresence(user, {
      isOnline: true,
      deviceModel: getDeviceModel(),
      browser: getBrowser(),
      currentPage: location.pathname,
      watching: activityFor(location.pathname),
    });
  }, [user, location.pathname, isAppReady]);

  // IP address for the owner's tracker: once per sign in and tab session.
  useEffect(() => {
    if (!user || !isAppReady) return undefined;
    let cancelled = false;
    getIpAddress().then((ip) => { if (ip && !cancelled) writePresence(user, { ip }); });
    return () => { cancelled = true; };
  }, [user, isAppReady]);

  useEffect(() => {
    if (!user || !isAppReady) return undefined;
    const beat = () => { if (!document.hidden) writePresence(user, { isOnline: true }); };
    const timer = setInterval(beat, HEARTBEAT_MS);
    const onVisibility = () => writePresence(user, { isOnline: !document.hidden });
    const onPageHide = () => markOffline(user);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [user, isAppReady]);

  const handleMovieClick = (movie) => {
    if (!movie || !movie.id) return;
    const type = movie.type || movie.media_type || (movie.first_air_date ? 'tv' : 'movie');
    navigate(`/details/${type}/${movie.id}`);
  };

  const isAuthPage = AUTH_PATHS.includes(location.pathname);
  const isReelsPage = location.pathname === '/reels';

  // Keyed by path so every route change replays a soft fade in.
  const routes = (
    <div key={location.pathname} className="motion-safe:animate-page">
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/movies" element={<BrowsePage key="movie" type="movie" />} />
        <Route path="/tv" element={<BrowsePage key="tv" type="tv" />} />
        <Route path="/search" element={<SearchPage onMovieClick={handleMovieClick} />} />
        <Route path="/mylist" element={<MyList user={user} onMovieClick={handleMovieClick} />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/categories/:genreId" element={<CategoryPage />} />
        <Route path="/collection/:slug" element={<CollectionPage />} />
        <Route path="/anime" element={<Anime />} />
        <Route path="/anime/:id" element={<AnimeRedirect />} />
        <Route path="/anime/:id/:episode" element={<AnimeRedirect />} />
        <Route path="/reels" element={<Reels />} />
        <Route path="/about" element={<About user={user} />} />
        <Route path="/admin" element={<Admin user={user} site={site} />} />
        <Route path="/together/:roomId" element={<TogetherRoom user={user} />} />
        <Route path="/details/:type/:id" element={<MovieDetails />} />
        <Route path="/movie/:id" element={<MovieDetails />} />
        <Route path="/tv/:id" element={<MovieDetails />} />
        <Route path="/login" element={<GuestOnly user={user}><Login /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly user={user}><Signup /></GuestOnly>} />
        <Route path="/forgot-password" element={<GuestOnly user={user}><ForgotPassword /></GuestOnly>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
    </div>
  );

  // Maintenance (spec 0003): everyone but the owner gets the maintenance screen. The sign in pages
  // stay reachable so the owner can get in. Nothing shows until auth and the switch are known, so
  // the owner never sees a flash of it and visitors never see a flash of the site.
  const owner = isOwner(user);
  if (site.maintenance && !owner && !isAuthPage) {
    return authReady ? <Maintenance message={site.message} /> : <div className="min-h-screen bg-canvas" />;
  }
  if (!site.loaded && !isAuthPage) return <div className="min-h-screen bg-canvas" />;

  return (
    <div className="min-h-screen bg-canvas text-white font-body">
      <ScrollToTop />
      {owner && site.maintenance && (
        <a href="/admin" onClick={(e) => { e.preventDefault(); navigate('/admin'); }} className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+8px)] z-[140] -translate-x-1/2 rounded-full border border-accent/50 bg-accent/90 px-4 py-1.5 text-xs font-semibold text-white shadow-card backdrop-blur-md">
          Maintenance is on · only you can see the site
        </a>
      )}
      {isAuthPage ? (
        routes
      ) : (
        <>
          <Navbar user={user} />
          <main id="main" className={isReelsPage ? '' : 'pb-20 md:pb-0'}>
            {routes}
            {!isReelsPage && <Footer />}
          </main>
          <AiChat key={user?.uid || 'guest'} user={user} limit={site.aiDailyLimit} />
        </>
      )}
    </div>
  );
};

const App = () => {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [site, setSite] = useState({ maintenance: false, message: '', loaded: false });
  const [showLoading, setShowLoading] = useState(() => {
    return !sessionStorage.getItem('hasLoadedBefore');
  });
  const [isAppReady, setIsAppReady] = useState(() => {
    return !!sessionStorage.getItem('hasLoadedBefore');
  });

  useEffect(() => {
    getRedirectResult(auth).catch((err) => console.error('Redirect sign-in:', err));
    const unsubscribe = onAuthStateChanged(auth, (u) => { setUser(u); setAuthReady(true); });
    return () => unsubscribe();
  }, []);

  // Site switches (maintenance) live from config/site; fails open, see services/siteConfig.js.
  // A slow or offline read never holds the site back for more than a few seconds.
  useEffect(() => {
    const unsubscribe = subscribeSiteConfig(setSite);
    const fallback = setTimeout(() => setSite((s) => (s.loaded ? s : { ...s, loaded: true })), 4000);
    return () => { unsubscribe(); clearTimeout(fallback); };
  }, []);

  useEffect(() => {
    if (showLoading) {
      const timer = setTimeout(() => {
        sessionStorage.setItem('hasLoadedBefore', 'true');
        setShowLoading(false);
        setIsAppReady(true);
      }, 2800);
      return () => clearTimeout(timer);
    }
  }, [showLoading]);

  return (
    <Router>
      {showLoading && (
        <LoadingScreen
          minDuration={2800}
          logoText="MovieHub"
          tagline="Stream Everything"
          loadingLabel="Loading"
        />
      )}

      <Tour isAppReady={isAppReady} user={user} />

      <Toaster
        position="bottom-center"
        containerStyle={{ bottom: 88 }}
        toastOptions={{
          style: {
            background: 'var(--color-sheet)',
            color: '#fff',
            border: '1px solid var(--color-line-strong)',
            borderRadius: '12px',
            fontFamily: 'var(--font-body)',
            fontSize: '14px',
            padding: '10px 14px',
          },
          success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
          error: { iconTheme: { primary: 'var(--color-accent)', secondary: '#fff' } },
        }}
      />
      <WatchlistProvider user={user}>
        <AppContent user={user} authReady={authReady} site={site} isAppReady={isAppReady} />
      </WatchlistProvider>
    </Router>
  );
};

export default App;