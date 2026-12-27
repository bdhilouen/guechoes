import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dictionaries, getLocalizedText } from '../i18n';
import { createShuffleBag, regularEchoes, sonataById } from '../lib/echo-data';
import { preloadImage } from '../lib/image-preload';
import { buildMcRound, getDifficultyTier } from '../lib/quiz-mc';
import { loadMcStats, saveMcStats, type StreakStats } from '../lib/storage';
import type { EchoElement, EchoItem, Locale } from '../types/echo';

interface MultipleChoiceModeProps {
  locale: Locale;
  onBack: () => void;
  onStatsChange: (stats: StreakStats) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
const ADVANCE_DELAY_MS = 650;

const ELEMENT_BADGE_STYLE: Record<EchoElement, string> = {
  Aero: 'border-teal-400/35 bg-teal-400/10 text-teal-200',
  Electro: 'border-purple-400/35 bg-purple-400/10 text-purple-200',
  Fusion: 'border-orange-400/35 bg-orange-400/10 text-orange-200',
  Glacio: 'border-sky-400/35 bg-sky-400/10 text-sky-200',
  Havoc: 'border-pink-400/35 bg-pink-400/10 text-pink-200',
  Spectro: 'border-yellow-400/35 bg-yellow-400/10 text-yellow-200',
  Physical: 'border-slate-300/35 bg-slate-300/10 text-slate-200',
};

const TIER_BADGE_STYLE = {
  warmup: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-300',
  standard: 'border-wuwa-cyan/35 bg-wuwa-cyan/10 text-wuwa-cyan',
  master: 'border-wuwa-gold/45 bg-wuwa-gold/15 text-wuwa-gold-light',
} as const;

export default function MultipleChoiceMode({
  locale,
  onBack,
  onStatsChange,
}: MultipleChoiceModeProps) {
  const t = dictionaries[locale];
  const copy = t.mc;

  // Keep Nightmare variants out of the active pool for now (data stays preserved in echoes.json)
  const pool = regularEchoes;

  const [bag, setBag] = useState<EchoItem[]>(() => createShuffleBag(pool));
  const [bagIndex, setBagIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [stats, setStats] = useState<StreakStats>(() => loadMcStats());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [phase, setPhase] = useState<'playing' | 'correct' | 'gameover'>('playing');
  const [isNewBest, setIsNewBest] = useState(false);

  const timerRef = useRef<number | null>(null);

  const target = bag[bagIndex];
  const nextEcho = bag[bagIndex + 1];
  const tier = getDifficultyTier(streak);

  const options = useMemo(
    () => (target ? buildMcRound(target, pool, streak) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target?.id, bag]
  );

  // Preload only 1 Echo ahead for instant transitions without wasting bandwidth
  useEffect(() => {
    preloadImage(nextEcho?.image);
  }, [nextEcho?.image]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const advanceRound = useCallback(() => {
    setSelectedId(null);
    setPhase('playing');
    if (bagIndex + 1 < bag.length) {
      setBagIndex((prev) => prev + 1);
    } else {
      const nextBag = createShuffleBag(pool, target?.id);
      setBag(nextBag);
      setBagIndex(0);
    }
  }, [bag.length, bagIndex, pool, target?.id]);

  const handleSelect = useCallback(
    (optionId: string) => {
      if (phase !== 'playing' || !target) return;

      setSelectedId(optionId);

      if (optionId === target.id) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setPhase('correct');

        if (nextStreak > stats.bestStreak) {
          const updated: StreakStats = {
            ...stats,
            bestStreak: nextStreak,
          };
          setStats(updated);
          saveMcStats(updated);
          onStatsChange(updated);
          setIsNewBest(true);
        }

        timerRef.current = window.setTimeout(() => {
          advanceRound();
        }, ADVANCE_DELAY_MS);
      } else {
        setPhase('gameover');
        const updated: StreakStats = {
          bestStreak: Math.max(stats.bestStreak, streak),
          lastStreak: streak,
          gamesPlayed: stats.gamesPlayed + 1,
        };
        setStats(updated);
        saveMcStats(updated);
        onStatsChange(updated);
      }
    },
    [advanceRound, onStatsChange, phase, stats, streak, target]
  );

  const handleRestart = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const nextBag = createShuffleBag(pool, target?.id);
    setBag(nextBag);
    setBagIndex(0);
    setStreak(0);
    setSelectedId(null);
    setIsNewBest(false);
    setPhase('playing');
  }, [pool, target?.id]);

  // Keyboard shortcuts: 1–4 to pick an option, Enter to restart after game over
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (phase === 'playing') {
        const idx = ['1', '2', '3', '4'].indexOf(event.key);
        if (idx !== -1 && options[idx]) {
          event.preventDefault();
          handleSelect(options[idx].id);
        }
      } else if (phase === 'gameover' && event.key === 'Enter') {
        event.preventDefault();
        handleRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRestart, handleSelect, options, phase]);

  if (!target) return null;

  const targetSonatas = target.sonataSets
    .map((id) => sonataById.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const imgAlt =
    phase === 'playing' ? copy.mysteryAlt : getLocalizedText(target.name, locale);

  return (
    <section
      aria-label={t.modes.multipleChoice.title}
      className="mx-auto w-full max-w-2xl animate-fade-up"
    >
      {/* Top HUD Bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-wuwa-border bg-wuwa-card px-3.5 text-sm font-medium text-wuwa-text transition-colors hover:border-wuwa-gold/60 hover:bg-wuwa-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
        >
          <span aria-hidden="true" className="text-wuwa-gold">←</span>
          {copy.back}
        </button>

        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <span
            className={`hidden rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider sm:inline-flex ${TIER_BADGE_STYLE[tier]}`}
          >
            {copy.tiers[tier]}
          </span>
          <div className="flex items-center gap-1.5 rounded-lg border border-wuwa-border bg-wuwa-card px-3 py-1.5">
            <span className="text-[11px] uppercase tracking-wider text-wuwa-muted">
              {copy.streak}
            </span>
            <span className="font-bold tabular-nums text-wuwa-gold-light">
              {streak}
            </span>
          </div>
          <div className="flex items-center gap-1.5 rounded-lg border border-wuwa-border bg-wuwa-card px-3 py-1.5">
            <span className="text-[11px] uppercase tracking-wider text-wuwa-muted">
              {copy.best}
            </span>
            <span className="font-bold tabular-nums text-wuwa-cyan">
              {stats.bestStreak}
            </span>
          </div>
        </div>
      </div>

      {/* Main Quiz Card */}
      <div className="relative overflow-hidden rounded-2xl border border-wuwa-border bg-wuwa-card/95 shadow-xl shadow-black/30">
        {/* Subtle gold hairline top accent */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-transparent via-wuwa-gold/65 to-transparent"
        />

        <div className="p-5 sm:p-8">
          <div className="flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-wuwa-gold/90">
            <span aria-hidden="true" className="h-[1px] w-6 bg-wuwa-gold/40" />
            <span>{copy.prompt}</span>
            <span aria-hidden="true" className="h-[1px] w-6 bg-wuwa-gold/40" />
          </div>

          {/* Portrait Stage with WuWa Corner Brackets & Spotlight */}
          <div
            className={`wuwa-portrait-stage relative mx-auto mt-5 flex aspect-square w-52 items-center justify-center rounded-xl border p-4 transition-colors duration-200 sm:w-64 ${
              phase === 'correct'
                ? 'border-status-correct/70 animate-pop'
                : phase === 'gameover'
                  ? 'border-status-wrong/60'
                  : 'border-wuwa-border'
            }`}
          >
            {/* 4 Minimal Corner Brackets */}
            <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 h-3 w-3 border-t-2 border-l-2 border-wuwa-gold/50" />
            <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 h-3 w-3 border-t-2 border-r-2 border-wuwa-gold/50" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b-2 border-l-2 border-wuwa-gold/50" />
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b-2 border-r-2 border-wuwa-gold/50" />

            <img
              key={target.id}
              src={target.image}
              alt={imgAlt}
              width={256}
              height={256}
              className="h-full w-full object-contain drop-shadow-[0_10px_22px_rgba(0,0,0,0.6)] select-none"
            />
          </div>

          {/* Live Feedback Pill */}
          <div
            aria-live="polite"
            className="mt-4 flex min-h-[28px] items-center justify-center text-sm font-medium"
          >
            {phase === 'correct' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-status-correct/40 bg-status-correct/15 px-3 py-0.5 text-xs font-semibold text-status-correct">
                <span aria-hidden="true">✓</span> {copy.correctFeedback}
              </span>
            )}
            {phase === 'gameover' && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-status-wrong/40 bg-status-wrong/15 px-3 py-0.5 text-xs font-semibold text-status-wrong">
                <span aria-hidden="true">✗</span> {copy.wrongFeedback}
              </span>
            )}
            {phase === 'playing' && (
              <span className="text-[11px] uppercase tracking-wider text-wuwa-muted/80">
                {copy.round} {streak + 1}
              </span>
            )}
          </div>

          {/* 4 Answer Options */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {options.map((option, index) => {
              const isSelected = selectedId === option.id;
              const isCorrect = option.id === target.id;
              const showResult = phase !== 'playing';

              let buttonStyle =
                'border-wuwa-border bg-wuwa-surface/90 text-wuwa-text hover:border-wuwa-gold/65 hover:bg-[#1a2232] active:scale-[0.99]';
              let badgeStyle =
                'border-wuwa-border bg-wuwa-bg text-wuwa-gold-light group-hover:border-wuwa-gold/50';
              let statusSymbol: string | null = null;

              if (showResult && isCorrect) {
                buttonStyle =
                  'border-status-correct/80 bg-status-correct/15 text-wuwa-text shadow-[0_0_0_1px_rgba(34,197,94,0.25)]';
                badgeStyle = 'border-status-correct/60 bg-status-correct/20 text-status-correct';
                statusSymbol = '✓';
              } else if (showResult && isSelected && !isCorrect) {
                buttonStyle =
                  'border-status-wrong/80 bg-status-wrong/15 text-wuwa-text';
                badgeStyle = 'border-status-wrong/60 bg-status-wrong/20 text-status-wrong';
                statusSymbol = '✗';
              } else if (showResult) {
                buttonStyle =
                  'border-wuwa-border/60 bg-wuwa-surface/40 text-wuwa-muted opacity-55';
                badgeStyle = 'border-wuwa-border/60 bg-wuwa-bg/60 text-wuwa-muted';
              }

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={phase !== 'playing'}
                  onClick={() => handleSelect(option.id)}
                  className={`group flex min-h-[58px] items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-sm font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold disabled:cursor-default ${buttonStyle}`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors ${badgeStyle}`}
                    >
                      {OPTION_LABELS[index]}
                    </span>
                    <span className="leading-snug">
                      {getLocalizedText(option.name, locale)}
                    </span>
                  </span>
                  {statusSymbol ? (
                    <span aria-hidden="true" className="shrink-0 text-base font-bold">
                      {statusSymbol}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="hidden shrink-0 rounded border border-wuwa-border/70 px-1.5 py-0.5 text-[10px] font-mono text-wuwa-muted/70 sm:inline-block"
                    >
                      {index + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="mt-5 hidden text-center text-[11px] tracking-wide text-wuwa-muted/80 sm:block">
            {copy.keyboardHint}
          </p>
        </div>
      </div>

      {/* Game Over Reveal Card */}
      {phase === 'gameover' && (
        <div className="mt-5 overflow-hidden rounded-2xl border border-wuwa-gold/35 bg-wuwa-card shadow-lg shadow-black/30 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-wuwa-border bg-wuwa-surface/60 px-5 py-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-wuwa-gold/30 bg-wuwa-bg p-1">
                <img
                  src={target.image}
                  alt={getLocalizedText(target.name, locale)}
                  width={56}
                  height={56}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-wuwa-muted">
                  {copy.correctAnswer}
                </p>
                <h3 className="truncate text-lg font-semibold text-wuwa-gold-light">
                  {getLocalizedText(target.name, locale)}
                </h3>
              </div>
            </div>

            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-wuwa-muted">
                {copy.finalStreak}
              </p>
              <div className="flex items-center justify-end gap-2">
                {isNewBest && (
                  <span className="rounded-full border border-wuwa-gold/50 bg-wuwa-gold/15 px-2.5 py-0.5 text-[11px] font-semibold text-wuwa-gold-light">
                    ★ {copy.newBest}
                  </span>
                )}
                <p className="text-2xl font-bold tabular-nums text-wuwa-text">
                  {streak}
                </p>
              </div>
            </div>
          </div>

          <div className="p-5">
            <div className="flex flex-wrap gap-2 text-xs">
              <span className="rounded-full border border-wuwa-gold/35 bg-wuwa-gold/10 px-3 py-1 font-medium text-wuwa-gold-light">
                {copy.cost} {target.cost}
              </span>
              <span className="rounded-full border border-wuwa-border bg-wuwa-surface px-3 py-1 font-medium text-wuwa-text">
                {target.class}
              </span>
              <span
                className={`rounded-full border px-3 py-1 font-medium ${ELEMENT_BADGE_STYLE[target.element]}`}
              >
                {target.element}
              </span>
            </div>

            {targetSonatas.length > 0 && (
              <div className="mt-4">
                <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-wuwa-muted">
                  {copy.sonataSets}
                </p>
                <div className="flex flex-wrap gap-2">
                  {targetSonatas.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-wuwa-border bg-wuwa-surface px-3 py-1 text-xs text-wuwa-text"
                    >
                      <img
                        src={s.icon}
                        alt=""
                        width={18}
                        height={18}
                        className="h-4.5 w-4.5 object-contain"
                      />
                      {getLocalizedText(s.name, locale)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={handleRestart}
                className="min-h-[46px] flex-1 rounded-xl bg-wuwa-gold px-5 text-sm font-semibold text-wuwa-bg transition-colors hover:bg-wuwa-gold-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
              >
                {copy.playAgain}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[46px] rounded-xl border border-wuwa-border bg-wuwa-surface px-5 text-sm font-medium text-wuwa-text transition-colors hover:border-wuwa-gold/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
              >
                {copy.backToMenu}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
