import { lazy, Suspense, useState } from 'react';
import { dictionaries } from './i18n';
import { regularEchoes } from './lib/echo-data';
import { loadLocale, loadMcStats, saveLocale, type StreakStats } from './lib/storage';
import type { Locale, QuizModeId } from './types/echo';

const MultipleChoiceMode = lazy(() => import('./modes/MultipleChoiceMode'));

const UPCOMING_MODES = ['autocomplete', 'sonata', 'wordle'] as const;

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [activeMode, setActiveMode] = useState<QuizModeId | null>(null);
  const [mcStats, setMcStats] = useState<StreakStats>(() => loadMcStats());
  const t = dictionaries[locale];

  const handleToggleLocale = (next: Locale) => {
    setLocale(next);
    saveLocale(next);
  };

  const introText = t.home.introTemplate.replace(
    '{count}',
    String(regularEchoes.length)
  );

  return (
    <div className="app-shell">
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
            <Suspense
              fallback={
                <p
                  className="type-label"
                  style={{ paddingBlock: 'var(--space-xl)', color: 'var(--color-muted)' }}
                >
                  {t.status.loading}
                </p>
              }
            >
              <MultipleChoiceMode
                locale={locale}
                onBack={() => setActiveMode(null)}
                onStatsChange={setMcStats}
              />
            </Suspense>
          ) : (
            <div className="home-page">
              <h1 className="home-intro type-display">{introText}</h1>

              <section aria-label={t.home.modesLabel}>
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
