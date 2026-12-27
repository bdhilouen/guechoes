import { lazy, Suspense, useState } from 'react';
import { dictionaries } from './i18n';
import { loadLocale, loadMcStats, saveLocale, type StreakStats } from './lib/storage';
import type { Locale, QuizModeId } from './types/echo';

const MultipleChoiceMode = lazy(() => import('./modes/MultipleChoiceMode'));

interface ModeCard {
  id: QuizModeId;
  key: 'wordle' | 'multipleChoice' | 'autocomplete' | 'sonata';
  symbol: string;
  available: boolean;
}

const MODE_CARDS: ModeCard[] = [
  { id: 'multiple-choice', key: 'multipleChoice', symbol: '◈', available: true },
  { id: 'autocomplete', key: 'autocomplete', symbol: '◎', available: false },
  { id: 'sonata', key: 'sonata', symbol: '✦', available: false },
  { id: 'wordle', key: 'wordle', symbol: '◆', available: false },
];

export default function App() {
  const [locale, setLocale] = useState<Locale>(() => loadLocale());
  const [activeMode, setActiveMode] = useState<QuizModeId | null>(null);
  const [mcStats, setMcStats] = useState<StreakStats>(() => loadMcStats());
  const t = dictionaries[locale];

  const handleToggleLocale = (next: Locale) => {
    setLocale(next);
    saveLocale(next);
  };

  return (
    <div className="min-h-screen flex flex-col bg-wuwa-bg text-wuwa-text">
      <header className="border-b border-wuwa-border bg-wuwa-surface/80">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveMode(null)}
            className="text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold rounded"
          >
            <h1 className="text-xl font-semibold tracking-wide text-wuwa-gold-light">
              {t.appName}
            </h1>
            <p className="text-xs text-wuwa-muted">{t.tagline}</p>
          </button>

          <div
            role="group"
            aria-label="Language switcher"
            className="flex rounded-md border border-wuwa-border bg-wuwa-bg p-0.5 text-xs"
          >
            {(['en', 'id'] as const).map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleToggleLocale(code)}
                  aria-pressed={active}
                  className={`min-h-[36px] min-w-[44px] rounded px-3 font-medium uppercase transition-colors ${
                    active
                      ? 'bg-wuwa-gold text-wuwa-bg'
                      : 'text-wuwa-muted hover:text-wuwa-text'
                  }`}
                >
                  {code}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-10">
        {activeMode === 'multiple-choice' ? (
          <Suspense
            fallback={
              <p className="py-16 text-center text-sm text-wuwa-muted">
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
          <>
            <section className="mb-8">
              <span className="inline-block rounded border border-wuwa-gold/40 bg-wuwa-gold/10 px-2.5 py-0.5 text-xs font-medium text-wuwa-gold-light">
                {t.badgeReady}
              </span>
              <p className="mt-3 max-w-xl text-sm text-wuwa-muted sm:text-base">
                {t.subtitle}
              </p>
            </section>

            <section
              aria-label="Quiz modes"
              className="grid grid-cols-1 gap-4 sm:grid-cols-2"
            >
              {MODE_CARDS.map((card) => {
                const copy = t.modes[card.key];
                if (card.available) {
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setActiveMode(card.id)}
                      className="flex flex-col justify-between rounded-lg border border-wuwa-gold/40 bg-wuwa-card p-5 text-left transition-colors hover:border-wuwa-gold hover:bg-wuwa-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-base font-semibold text-wuwa-text">
                            <span
                              aria-hidden="true"
                              className="mr-2 text-wuwa-gold"
                            >
                              {card.symbol}
                            </span>
                            {copy.title}
                          </h2>
                          <span className="text-xs text-wuwa-cyan">{copy.meta}</span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-wuwa-muted">
                          {copy.description}
                        </p>
                      </div>
                      <div className="mt-4 flex items-center justify-between text-xs">
                        <span className="font-semibold text-wuwa-gold-light">
                          {t.status.play} →
                        </span>
                        {mcStats.bestStreak > 0 && (
                          <span className="text-wuwa-muted">
                            {t.status.bestStreak}:{' '}
                            <span className="font-semibold text-wuwa-cyan">
                              {mcStats.bestStreak}
                            </span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                }

                return (
                  <article
                    key={card.id}
                    aria-disabled="true"
                    className="flex flex-col justify-between rounded-lg border border-wuwa-border bg-wuwa-card/60 p-5 opacity-70"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="text-base font-semibold text-wuwa-text">
                          <span
                            aria-hidden="true"
                            className="mr-2 text-wuwa-muted"
                          >
                            {card.symbol}
                          </span>
                          {copy.title}
                        </h2>
                        <span className="text-xs text-wuwa-muted">{copy.meta}</span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-wuwa-muted">
                        {copy.description}
                      </p>
                    </div>
                    <p className="mt-4 text-xs text-wuwa-muted">
                      {t.status.comingSoon}
                    </p>
                  </article>
                );
              })}
            </section>
          </>
        )}
      </main>

      <footer className="border-t border-wuwa-border py-4 text-center text-xs text-wuwa-muted px-4">
        {t.footer}
      </footer>
    </div>
  );
}
