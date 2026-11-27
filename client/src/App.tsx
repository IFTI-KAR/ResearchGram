import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Suspense, lazy, useEffect } from 'react';
import { Route, Routes, useLocation, useNavigationType, type Location } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { CollectionPicker } from './components/CollectionPicker';
import { PaperModal } from './components/PaperModal';
import { PostSkeleton } from './components/Skeletons';
import { StoryViewer } from './components/StoryViewer';
import { Toasts } from './components/Toasts';
import { useAppearance } from './hooks/useAppearance';
import type { PaperLocationState } from './hooks/useOpenPaper';

const HomePage = lazy(() => import('./pages/HomePage'));
const ExplorePage = lazy(() => import('./pages/ExplorePage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const SavedPage = lazy(() => import('./pages/SavedPage'));
const TopicsPage = lazy(() => import('./pages/TopicsPage'));
const TopicPage = lazy(() => import('./pages/TopicPage'));
const SourcePage = lazy(() => import('./pages/SourcePage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ReviewPage = lazy(() => import('./pages/ReviewPage'));
const PaperPage = lazy(() => import('./pages/PaperPage'));
const NotFound = lazy(() => import('./pages/NotFound'));

const positions = new Map<string, number>();

/** Scroll to top on new pages, restore the previous position on back/forward. */
function ScrollManager({ location }: { location: Location }) {
  const type = useNavigationType();
  const key = location.key;
  useEffect(() => {
    const save = () => positions.set(key, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [key]);
  useEffect(() => {
    const y = type === 'POP' ? (positions.get(key) ?? 0) : 0;
    window.scrollTo(0, y);
    if (y > 0) {
      const t = setTimeout(() => window.scrollTo(0, y), 120);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [key, type]);
  return null;
}

function PageFallback() {
  return (
    <div className="mx-auto max-w-[470px]" aria-busy="true">
      <PostSkeleton />
    </div>
  );
}

export default function App() {
  useAppearance();
  const location = useLocation();
  const background = (location.state as PaperLocationState | null)?.background;
  const pageLocation = background ?? location;

  return (
    <MotionConfig reducedMotion="user">
      <AppShell>
        <ScrollManager location={pageLocation} />
        <Suspense fallback={<PageFallback />}>
          <AnimatePresence initial={false} mode="wait">
            <motion.div
              key={pageLocation.pathname.split('/').slice(0, 2).join('/')}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
            >
              <Routes location={pageLocation}>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/saved" element={<SavedPage />} />
                <Route path="/topics" element={<TopicsPage />} />
                <Route path="/topic/:key" element={<TopicPage />} />
                <Route path="/source/:source" element={<SourcePage />} />
                <Route path="/review" element={<ReviewPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/paper/:id" element={<PaperPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </motion.div>
          </AnimatePresence>
          {background && (
            <Routes>
              <Route path="/paper/:id" element={<PaperModal />} />
            </Routes>
          )}
        </Suspense>
      </AppShell>
      <StoryViewer />
      <CollectionPicker />
      <Toasts />
    </MotionConfig>
  );
}
