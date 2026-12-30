import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { dictionaries } from './i18n';
import { getLocalDateStr, shiftDateStr } from './lib/quiz-echodle';
import {
  getCurrentRoute,
  getModePath,
  navigateTo,
  type ParsedRoute,
} from './lib/router';
import {
  getEffectiveDailyStreak,
  loadAcStats,
  loadDailyStorage,
  loadLocale,
  loadMcStats,
  loadSonataStats,
  saveLocale,
  type DailyStorageV1,
  type SonataDifficulty,
  type SonataStats,
  type StreakStats,
} from './lib/storage';
import type { AppView, Locale } from './types/echo';

const EchodleMode = lazy(() => import('./modes/EchodleMode'));
const MultipleChoiceMode = lazy(() => import('./modes/MultipleChoiceMode'));
const AutocompleteMode = lazy(() => import('./modes/AutocompleteMode'));
const SonataMode = lazy(() => import('./modes/SonataMode'));
const EchoEncyclopedia = lazy(() => import('./components/EchoEncyclopedia'));

const SPLASH_TEXTS = [
  "Double crit why won't you come",
  'Flat DEF again?!',
  'Skill issue? or Echo issue?',
  'Ran out of tuner yet?',
  'Need more of those modifier!',
  'Do people really buy those transducer?',
  'Abby would eat this!',
  'Substat gacha is the real endgame',
  'Also visit encore.moe',
  'See something more at wuthering.gg',
  'Not sponsored by Black Shores',
  'Touch grass? No, farm more echoes',
  'Zero tuners harmed in this quiz',
  'No waveplates required here!',
  '100% pure Echo knowledge (or luck)',
] as const;

function pickRandomSplash(exclude?: string): string {
  if (SPLASH_TEXTS.length <= 1) return SPLASH_TEXTS[0];
  const pool = exclude
    ? SPLASH_TEXTS.filter((text) => text !== exclude)
    : SPLASH_TEXTS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [route, setRoute] = useState<ParsedRoute>(() => getCurrentRoute());
  const activeMode: AppView | null = route.view;
  const [splashText, setSplashText] = useState<string>(() => pickRandomSplash());
  const prevActiveModeRef = useRef<AppView | null>(activeMode);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const lastScrollYRef = useRef(0);
  const scrollAnchorYRef = useRef(0);
  const scrollDirRef = useRef<1 | -1 | 0>(0);
  const [dailyStorage, setDailyStorage] = useState<DailyStorageV1>(() =>
    loadDailyStorage()
  );
  const [mcStats, setMcStats] = useState<StreakStats>(() => loadMcStats());
  const [acStats, setAcStats] = useState<StreakStats>(() => loadAcStats());
  const [sonataEasyStats, setSonataEasyStats] = useState<SonataStats>(() =>
    loadSonataStats('easy')
  );
  const [sonataHardStats, setSonataHardStats] = useState<SonataStats>(() =>
    loadSonataStats('hard')
  );

  const t = dictionaries[locale];

  const handleNavigate = useCallback((url: string, replace = false) => {
    navigateTo(url, replace);
    setRoute(getCurrentRoute());
    window.scrollTo({ top: 0 });
  }, []);

  // Keep React state in sync with browser Back / Forward buttons
  useEffect(() => {
    const handlePopState = () => {
      setRoute(getCurrentRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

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

  // Close language dropdown on outside click or Escape
  useEffect(() => {
    if (!langMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        langMenuRef.current &&
        !langMenuRef.current.contains(event.target as Node)
      ) {
        setLangMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [langMenuOpen]);

  const handleToggleLocale = (next: Locale) => {
    setLocale(next);
    saveLocale(next);
    setLangMenuOpen(false);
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

  const todayStr = getLocalDateStr();
  const yesterdayStr = shiftDateStr(todayStr, -1);
  const dailyStreak = getEffectiveDailyStreak(
    dailyStorage,
    todayStr,
    yesterdayStr
  );
  const todayRun =
    dailyStorage.run && dailyStorage.run.date === todayStr
      ? dailyStorage.run
      : null;
  const isDailyFinishedToday =
    todayRun?.status === 'won' || todayRun?.status === 'gave-up';

  // Refresh splash text whenever returning to the main menu
  useEffect(() => {
    if (prevActiveModeRef.current !== null && activeMode === null) {
      setSplashText((prev) => pickRandomSplash(prev));
    }
    prevActiveModeRef.current = activeMode;
  }, [activeMode]);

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
            onClick={() => handleNavigate('/')}
            className="wordmark-btn type-title focus-ring"
          >
            {t.appName}
          </button>

          <div className="header-actions">
            <div ref={langMenuRef} className="lang-dropdown">
              <button
                type="button"
                aria-label={t.languageSwitcherLabel}
                aria-haspopup="menu"
                aria-expanded={langMenuOpen}
                onClick={() => setLangMenuOpen((prev) => !prev)}
                className="lang-btn lang-dropdown-trigger type-label focus-ring"
              >
                <span>{locale.toUpperCase()}</span>
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  focusable="false"
                  className={`lang-dropdown-chevron ${
                    langMenuOpen ? 'is-open' : ''
                  }`}
                >
                  <path d="M4 6l4 4 4-4" />
                </svg>
              </button>

              {langMenuOpen && (
                <div
                  role="menu"
                  aria-label={t.languageSwitcherLabel}
                  className="lang-dropdown-menu"
                >
                  {(
                    [
                      { code: 'en', label: 'English' },
                      { code: 'id', label: 'Indonesia' },
                    ] as const
                  ).map(({ code, label }) => {
                    const active = locale === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => handleToggleLocale(code)}
                        className={`lang-dropdown-item type-label focus-ring ${
                          active ? 'is-active' : ''
                        }`}
                      >
                        <span>{label}</span>
                        <span className="lang-dropdown-code">
                          {code.toUpperCase()}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="site-main">
        <div className="app-container">
          {route.view === 'encyclopedia' ? (
            <Suspense fallback={loadingFallback}>
              <EchoEncyclopedia
                locale={locale}
                routeTab={route.tab}
                routeEchoId={route.echoId}
                routeSonataFilter={route.sonataFilter}
                onNavigate={handleNavigate}
                onBack={() => handleNavigate('/')}
              />
            </Suspense>
          ) : route.view === 'echodle' ? (
            <Suspense fallback={loadingFallback}>
              <EchodleMode
                locale={locale}
                onBack={() => handleNavigate('/')}
                onStorageChange={setDailyStorage}
              />
            </Suspense>
          ) : route.view === 'multiple-choice' ? (
            <Suspense fallback={loadingFallback}>
              <MultipleChoiceMode
                locale={locale}
                onBack={() => handleNavigate('/')}
                onStatsChange={setMcStats}
              />
            </Suspense>
          ) : route.view === 'autocomplete' ? (
            <Suspense fallback={loadingFallback}>
              <AutocompleteMode
                locale={locale}
                onBack={() => handleNavigate('/')}
                onStatsChange={setAcStats}
              />
            </Suspense>
          ) : route.view === 'sonata' ? (
            <Suspense fallback={loadingFallback}>
              <SonataMode
                locale={locale}
                onBack={() => handleNavigate('/')}
                onStatsChange={handleSonataStatsChange}
              />
            </Suspense>
          ) : (
            <div className="home-page">
              <h1 className="home-intro type-display">{splashText}</h1>

              <section aria-label={t.home.modesLabel} className="playable-modes-list">
                <div className="featured-mode-row">
                  <div className="featured-mode-info">
                    <h2 className="type-title" style={{ margin: 0 }}>
                      {t.modes.echodle.title}
                    </h2>
                    <p className="featured-mode-desc type-body">
                      {t.modes.echodle.description}
                    </p>
                    <p className="featured-mode-streak type-label tabular-nums-strict">
                      {todayRun?.status === 'won' ? (
                        <>
                          {t.home.todaySolved.replace(
                            '{count}',
                            String(todayRun.guesses.length)
                          )}{' '}
                          · {t.mc.streak}{' '}
                          <span className="featured-mode-streak-value">
                            {dailyStreak}
                          </span>
                        </>
                      ) : todayRun?.status === 'gave-up' ? (
                        <>
                          {t.home.todayGaveUp} · {t.home.best}{' '}
                          <span className="featured-mode-streak-value">
                            {dailyStorage.bestStreak}
                          </span>
                        </>
                      ) : (
                        <>
                          {t.home.dailyStreak}{' '}
                          <span className="featured-mode-streak-value">
                            {dailyStreak}
                          </span>{' '}
                          · {t.home.best}{' '}
                          <span className="featured-mode-streak-value">
                            {dailyStorage.bestStreak}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleNavigate(getModePath('echodle'))}
                    className="btn-primary featured-mode-cta type-title focus-ring"
                  >
                    {isDailyFinishedToday ? t.home.view : t.home.play}
                  </button>
                </div>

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
                    onClick={() => handleNavigate(getModePath('multiple-choice'))}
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
                    onClick={() => handleNavigate(getModePath('autocomplete'))}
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
                    onClick={() => handleNavigate(getModePath('sonata'))}
                    className="btn-primary featured-mode-cta type-title focus-ring"
                  >
                    {t.home.play}
                  </button>
                </div>
              </section>

              <section
                aria-label={t.nav.encyclopedia}
                className="home-encyclopedia-section"
              >
                <button
                  type="button"
                  onClick={() => handleNavigate('/encyclopedia')}
                  aria-label={t.home.echoCtaLead}
                  className="home-echo-cta focus-ring"
                >
                  <span className="home-echo-lead">{t.home.echoCtaLead}</span>
                  <span aria-hidden="true" className="home-echo-repeat-1">
                    {t.home.echoCtaEcho}
                  </span>
                  <span aria-hidden="true" className="home-echo-repeat-2">
                    {t.home.echoCtaEcho}
                  </span>
                </button>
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
