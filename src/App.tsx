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
    <div className="flex min-h-screen flex-col text-wuwa-text">
      <header className="border-b border-wuwa-border bg-wuwa-surface/75 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveMode(null)}
            className="group flex items-center gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
          >
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-wuwa-gold/45 bg-wuwa-gold/10 text-sm text-wuwa-gold-light transition-colors group-hover:bg-wuwa-gold/20"
            >
              ◈
            </span>
            <div>
              <h1 className="text-lg font-semibold tracking-wider text-wuwa-gold-light sm:text-xl">
                {t.appName}
              </h1>
              <p className="text-[11px] uppercase tracking-[0.14em] text-wuwa-muted">
                {t.tagline}
              </p>
            </div>
          </button>

          <div
            role="group"
            aria-label="Language switcher"
            className="flex rounded-lg border border-wuwa-border bg-wuwa-bg p-0.5 text-xs"
          >
            {(['en', 'id'] as const).map((code) => {
              const active = locale === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleToggleLocale(code)}
                  aria-pressed={active}
                  className={`min-h-[34px] min-w-[42px] rounded-md px-3 font-semibold uppercase tracking-wide transition-colors ${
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

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-8 sm:px-6 sm:py-12">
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
          <div className="animate-fade-up">
            <section className="mb-8">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-wuwa-gold/40 bg-wuwa-gold/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-wuwa-gold-light">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-wuwa-gold-light" />
                {t.badgeReady}
              </span>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-wuwa-muted sm:text-base">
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
                      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-wuwa-gold/40 bg-wuwa-card p-6 text-left shadow-lg shadow-black/25 transition-all duration-150 hover:-translate-y-0.5 hover:border-wuwa-gold hover:bg-[#1a2232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-wuwa-gold/75 to-transparent"
                      />
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h2 className="flex items-center gap-2.5 text-base font-semibold text-wuwa-text">
                            <span
                              aria-hidden="true"
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-wuwa-gold/35 bg-wuwa-gold/10 text-sm text-wuwa-gold"
                            >
                              {card.symbol}
                            </span>
                            {copy.title}
                          </h2>
                          <span className="rounded-full border border-wuwa-cyan/30 bg-wuwa-cyan/10 px-2.5 py-0.5 text-[11px] font-medium text-wuwa-cyan">
                            {copy.meta}
                          </span>
                        </div>
                        <p className="mt-3 text-sm leading-relaxed text-wuwa-muted">
                          {copy.description}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between border-t border-wuwa-border pt-3.5 text-xs">
                        <span className="font-semibold text-wuwa-gold-light transition-transform group-hover:translate-x-0.5">
                          {t.status.play} →
                        </span>
                        {mcStats.bestStreak > 0 && (
                          <span className="text-wuwa-muted">
                            {t.status.bestStreak}:{' '}
                            <span className="font-bold tabular-nums text-wuwa-cyan">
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
                    className="flex flex-col justify-between rounded-2xl border border-wuwa-border bg-wuwa-card/55 p-6 opacity-65"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="flex items-center gap-2.5 text-base font-semibold text-wuwa-text">
                          <span
                            aria-hidden="true"
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-wuwa-border bg-wuwa-surface text-sm text-wuwa-muted"
                          >
                            {card.symbol}
                          </span>
                          {copy.title}
                        </h2>
                        <span className="text-[11px] text-wuwa-muted">{copy.meta}</span>
                      </div>
                      <p className="mt-3 text-sm leading-relaxed text-wuwa-muted">
                        {copy.description}
                      </p>
                    </div>
                    <p className="mt-5 border-t border-wuwa-border/60 pt-3.5 text-xs text-wuwa-muted">
                      {t.status.comingSoon}
                    </p>
                  </article>
                );
              })}
            </section>
          </div>
        )}
      </main>

      <footer className="border-t border-wuwa-border px-4 py-4 text-center text-xs text-wuwa-muted">
        {t.footer}
      </footer>
    </div>
  );
}
