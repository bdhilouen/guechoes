import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { dictionaries } from './i18n';
import { echoes } from './lib/echo-data';
import { getLocalDateStr, shiftDateStr } from './lib/quiz-wordle';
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

const WordleMode = lazy(() => import('./modes/WordleMode'));
const MultipleChoiceMode = lazy(() => import('./modes/MultipleChoiceMode'));
const AutocompleteMode = lazy(() => import('./modes/AutocompleteMode'));
const SonataMode = lazy(() => import('./modes/SonataMode'));
const EchoEncyclopedia = lazy(() => import('./components/EchoEncyclopedia'));

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [activeMode, setActiveMode] = useState<AppView | null>(null);
  const [headerHidden, setHeaderHidden] = useState(false);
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

          <div className="header-actions">
            <button
              type="button"
              onClick={() =>
                setActiveMode((prev) =>
                  prev === 'encyclopedia' ? null : 'encyclopedia'
                )
              }
              aria-pressed={activeMode === 'encyclopedia'}
              className="lang-btn header-nav-btn type-label focus-ring"
            >
              {t.nav.encyclopedia}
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
        </div>
      </header>

      <main className="site-main">
        <div className="app-container">
          {activeMode === 'encyclopedia' ? (
            <Suspense fallback={loadingFallback}>
              <EchoEncyclopedia
                locale={locale}
                onBack={() => setActiveMode(null)}
              />
            </Suspense>
          ) : activeMode === 'wordle' ? (
            <Suspense fallback={loadingFallback}>
              <WordleMode
                locale={locale}
                onBack={() => setActiveMode(null)}
                onStorageChange={setDailyStorage}
              />
            </Suspense>
          ) : activeMode === 'multiple-choice' ? (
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
                      {t.modes.wordle.title}
                    </h2>
                    <p className="featured-mode-desc type-body">
                      {t.modes.wordle.description}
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
                    onClick={() => setActiveMode('wordle')}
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

              <section
                aria-label={t.nav.encyclopedia}
                className="home-encyclopedia-section"
              >
                <button
                  type="button"
                  onClick={() => setActiveMode('encyclopedia')}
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
