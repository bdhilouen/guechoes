import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { dictionaries } from './i18n';
import { echoes } from './lib/echo-data';
import {
  loadAcStats,
  loadLocale,
  loadMcStats,
  loadSonataStats,
  saveLocale,
  type SonataDifficulty,
  type SonataStats,
  type StreakStats,
} from './lib/storage';
import type { Locale, QuizModeId } from './types/echo';

const MultipleChoiceMode = lazy(() => import('./modes/MultipleChoiceMode'));
const AutocompleteMode = lazy(() => import('./modes/AutocompleteMode'));
const SonataMode = lazy(() => import('./modes/SonataMode'));

const UPCOMING_MODES = ['wordle'] as const;

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [activeMode, setActiveMode] = useState<QuizModeId | null>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
  const lastScrollYRef = useRef(0);
  const scrollAnchorYRef = useRef(0);
  const scrollDirRef = useRef<1 | -1 | 0>(0);
  const [mcStats, setMcStats] = useState<StreakStats>(() => loadMcStats());
  const [acStats, setAcStats] = useState<StreakStats>(() => loadAcStats());
  const [sonataEasyStats, setSonataEasyStats] = useState<SonataStats>(() =>
    loadSonataStats('easy')
  );
  const [sonataHardStats, setSonataHardStats] = useState<SonataStats>(() =>
    loadSonataStats('hard')
  );

  const t = dictionaries[locale];

  // Auto-hide header when scrolling down on mobile, reveal on scroll up
  // Uses directional hysteresis (>=24px) so minor layout reflows don't jitter the header
  useEffect(() => {
    setHeaderHidden(false);
    const initialY = Math.max(0, window.scrollY);
    lastScrollYRef.current = initialY;
    scrollAnchorYRef.current = initialY;
    scrollDirRef.current = 0;

    const handleScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      if (window.innerWidth >= 900) {
        setHeaderHidden(false);
        lastScrollYRef.current = currentY;
        scrollAnchorYRef.current = currentY;
        scrollDirRef.current = 0;
        return;
      }

      if (currentY <= 8) {
        setHeaderHidden(false);
        lastScrollYRef.current = currentY;
        scrollAnchorYRef.current = currentY;
        scrollDirRef.current = 0;
        return;
      }

      const step = currentY - lastScrollYRef.current;
      if (step === 0) return;

      const dir: 1 | -1 = step > 0 ? 1 : -1;
      if (dir !== scrollDirRef.current) {
        scrollDirRef.current = dir;
        scrollAnchorYRef.current = lastScrollYRef.current;
      }

      const travel = currentY - scrollAnchorYRef.current;
      if (travel >= 24 && currentY > 72) {
        setHeaderHidden(true);
        scrollAnchorYRef.current = currentY;
      } else if (travel <= -24) {
        setHeaderHidden(false);
        scrollAnchorYRef.current = currentY;
      }

      lastScrollYRef.current = currentY;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [activeMode]);

  const handleToggleLocale = (next: Locale) => {
    setLocale(next);
    saveLocale(next);
  };

  const handleSonataStatsChange = (
    difficulty: SonataDifficulty,
    nextStats: SonataStats
  ) => {
    if (difficulty === 'easy') {
      setSonataEasyStats(nextStats);
    } else {
      setSonataHardStats(nextStats);
    }
  };

  const introText = t.home.introTemplate.replace(
    '{count}',
    String(echoes.length)
  );

  const loadingFallback = (
    <p
      className="type-label"
      style={{ paddingBlock: 'var(--space-xl)', color: 'var(--color-muted)' }}
    >
      {t.status.loading}
    </p>
  );

  return (
    <div className={`app-shell ${headerHidden ? 'is-header-hidden' : ''}`}>
      <header className="site-header">
        <div className="app-container site-header-inner">
          <button
            type="button"
            onClick={() => setActiveMode(null)}
            className="wordmark-btn type-title focus-ring"
          >
            {t.appName}
          </button>

          <div
            role="group"
            aria-label={t.languageSwitcherLabel}
            className="lang-switcher"
          >
            {(['en', 'id'] as const).map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleToggleLocale(code)}
                  aria-pressed={active}
                  className="lang-btn type-label focus-ring"
                >
                  {code.toUpperCase()}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="site-main">
        <div className="app-container">
          {activeMode === 'multiple-choice' ? (
            <Suspense fallback={loadingFallback}>
              <MultipleChoiceMode
                locale={locale}
                onBack={() => setActiveMode(null)}
                onStatsChange={setMcStats}
              />
            </Suspense>
          ) : activeMode === 'autocomplete' ? (
            <Suspense fallback={loadingFallback}>
              <AutocompleteMode
                locale={locale}
                onBack={() => setActiveMode(null)}
                onStatsChange={setAcStats}
              />
            </Suspense>
          ) : activeMode === 'sonata' ? (
            <Suspense fallback={loadingFallback}>
              <SonataMode
                locale={locale}
                onBack={() => setActiveMode(null)}
                onStatsChange={handleSonataStatsChange}
              />
            </Suspense>
          ) : (
            <div className="home-page">
              <h1 className="home-intro type-display">{introText}</h1>

              <section aria-label={t.home.modesLabel} className="playable-modes-list">
                <div className="featured-mode-row">
                  <div className="featured-mode-info">
                    <h2 className="type-title" style={{ margin: 0 }}>
                      {t.modes.multipleChoice.title}
                    </h2>
                    <p className="featured-mode-desc type-body">
                      {t.modes.multipleChoice.description}
                    </p>
                    <p className="featured-mode-streak type-label tabular-nums-strict">
                      {t.home.bestStreak}{' '}
                      <span className="featured-mode-streak-value">
                        {mcStats.bestStreak}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveMode('multiple-choice')}
                    className="btn-primary featured-mode-cta type-title focus-ring"
                  >
                    {t.home.play}
                  </button>
                </div>

                <div className="featured-mode-row">
                  <div className="featured-mode-info">
                    <h2 className="type-title" style={{ margin: 0 }}>
                      {t.modes.autocomplete.title}
                    </h2>
                    <p className="featured-mode-desc type-body">
                      {t.modes.autocomplete.description}
                    </p>
                    <p className="featured-mode-streak type-label tabular-nums-strict">
                      {t.home.bestStreak}{' '}
                      <span className="featured-mode-streak-value">
                        {acStats.bestStreak}
                      </span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveMode('autocomplete')}
                    className="btn-primary featured-mode-cta type-title focus-ring"
                  >
                    {t.home.play}
                  </button>
                </div>

                <div className="featured-mode-row">
                  <div className="featured-mode-info">
                    <h2 className="type-title" style={{ margin: 0 }}>
                      {t.modes.sonata.title}
                    </h2>
                    <p className="featured-mode-desc type-body">
                      {t.modes.sonata.description}
                    </p>
                    <p className="featured-mode-streak type-label tabular-nums-strict">
                      {t.home.bestScore}{' '}
                      <span className="featured-mode-streak-value">
                        {sonataEasyStats.bestScore}
                      </span>{' '}
                      ({t.sonata.difficulties.easy}) ·{' '}
                      <span className="featured-mode-streak-value">
                        {sonataHardStats.bestScore}
                      </span>{' '}
                      ({t.sonata.difficulties.hard})
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveMode('sonata')}
                    className="btn-primary featured-mode-cta type-title focus-ring"
                  >
                    {t.home.play}
                  </button>
                </div>
              </section>

              <section aria-label={t.home.upcomingHeading} className="upcoming-section">
                <h2 className="upcoming-heading type-label">
                  {t.home.upcomingHeading}
                </h2>
                <ul className="upcoming-list">
                  {UPCOMING_MODES.map((key) => (
                    <li key={key} className="upcoming-item">
                      <span className="upcoming-name type-body">
                        {t.modes[key].title}
                      </span>
                      <span className="upcoming-status type-label">
                        {t.home.soon}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>
          )}
        </div>
      </main>

      <footer className="site-footer">
        <div className="app-container">
          <p className="site-footer-text type-label">{t.footer}</p>
        </div>
      </footer>
    </div>
  );
}
