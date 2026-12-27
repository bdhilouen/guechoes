import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dictionaries, getLocalizedText } from '../i18n';
import { createShuffleBag, regularEchoes, sonataById } from '../lib/echo-data';
import { preloadImage } from '../lib/image-preload';
import { buildMcRound } from '../lib/quiz-mc';
import { loadMcStats, saveMcStats, type StreakStats } from '../lib/storage';
import type { EchoItem, Locale } from '../types/echo';

interface MultipleChoiceModeProps {
  locale: Locale;
  onBack: () => void;
  onStatsChange: (stats: StreakStats) => void;
}

const OPTION_LABELS = ['A', 'B', 'C', 'D'] as const;
const ADVANCE_DELAY_MS = 650;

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

  const options = useMemo(
    () => (target ? buildMcRound(target, pool, streak) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [target?.id, bag]
  );

  // Preload only 1 Echo ahead for instant transitions without wasting bandwidth
  useEffect(() => {
    preloadImage(nextEcho?.image);
  }, [nextEcho?.image]);

  // Clear pending advance timer on unmount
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

  // Keyboard shortcuts: 1-4 to pick an option, Enter to restart after game over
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
    <section aria-label={t.modes.multipleChoice.title} className="mx-auto w-full max-w-2xl">
      {/* Top Bar */}
      <div className="mb-6 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[40px] rounded-md border border-wuwa-border bg-wuwa-card px-3.5 text-sm font-medium text-wuwa-text transition-colors hover:border-wuwa-gold/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
        >
          ← {copy.back}
        </button>

        <div className="flex items-center gap-3 text-sm">
          <div className="rounded-md border border-wuwa-border bg-wuwa-card px-3 py-1.5">
            <span className="text-wuwa-muted">{copy.streak}: </span>
            <span className="font-semibold text-wuwa-gold-light">{streak}</span>
          </div>
          <div className="rounded-md border border-wuwa-border bg-wuwa-card px-3 py-1.5">
            <span className="text-wuwa-muted">{copy.best}: </span>
            <span className="font-semibold text-wuwa-cyan">{stats.bestStreak}</span>
          </div>
        </div>
      </div>

      {/* Echo Image Stage */}
      <div className="rounded-xl border border-wuwa-border bg-wuwa-card p-6 text-center">
        <h2 className="text-base font-medium text-wuwa-muted">{copy.prompt}</h2>

        <div className="mx-auto mt-4 flex aspect-square w-48 items-center justify-center rounded-lg border border-wuwa-border bg-wuwa-surface p-3 sm:w-56">
          <img
            key={target.id}
            src={target.image}
            alt={imgAlt}
            width={256}
            height={256}
            className="h-full w-full object-contain select-none"
          />
        </div>

        {/* Live Feedback Status */}
        <div
          aria-live="polite"
          className="mt-4 min-h-[24px] text-sm font-medium"
        >
          {phase === 'correct' && (
            <span className="text-status-correct">✓ {copy.correctFeedback}</span>
          )}
          {phase === 'gameover' && (
            <span className="text-status-wrong">✗ {copy.wrongFeedback}</span>
          )}
        </div>

        {/* 4 Choice Buttons */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {options.map((option, index) => {
            const isSelected = selectedId === option.id;
            const isCorrect = option.id === target.id;
            const showResult = phase !== 'playing';

            let buttonStyle =
              'border-wuwa-border bg-wuwa-surface text-wuwa-text hover:border-wuwa-gold/60 hover:bg-wuwa-bg';
            let statusSymbol: string | null = null;

            if (showResult && isCorrect) {
              buttonStyle =
                'border-status-correct bg-status-correct/15 text-wuwa-text';
              statusSymbol = '✓';
            } else if (showResult && isSelected && !isCorrect) {
              buttonStyle =
                'border-status-wrong bg-status-wrong/15 text-wuwa-text';
              statusSymbol = '✗';
            } else if (showResult) {
              buttonStyle =
                'border-wuwa-border bg-wuwa-surface/50 text-wuwa-muted opacity-65';
            }

            return (
              <button
                key={option.id}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => handleSelect(option.id)}
                className={`flex min-h-[54px] items-center justify-between gap-3 rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold disabled:cursor-default ${buttonStyle}`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-wuwa-border bg-wuwa-bg text-xs text-wuwa-gold-light"
                  >
                    {OPTION_LABELS[index]}
                  </span>
                  <span className="truncate">
                    {getLocalizedText(option.name, locale)}
                  </span>
                </span>
                {statusSymbol && (
                  <span aria-hidden="true" className="shrink-0 font-bold">
                    {statusSymbol}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <p className="mt-4 hidden text-xs text-wuwa-muted sm:block">
          {copy.keyboardHint}
        </p>
      </div>

      {/* Game Over Summary */}
      {phase === 'gameover' && (
        <div className="mt-5 rounded-xl border border-wuwa-gold/35 bg-wuwa-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs uppercase tracking-wider text-wuwa-muted">
                {copy.correctAnswer}
              </p>
              <h3 className="text-lg font-semibold text-wuwa-gold-light">
                {getLocalizedText(target.name, locale)}
              </h3>
            </div>
            <div className="text-right">
              <p className="text-xs text-wuwa-muted">{copy.finalStreak}</p>
              <p className="text-xl font-bold text-wuwa-text">
                {streak}
                {isNewBest && (
                  <span className="ml-2 rounded border border-wuwa-gold/40 bg-wuwa-gold/15 px-2 py-0.5 text-xs font-medium text-wuwa-gold-light">
                    {copy.newBest}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-md border border-wuwa-border bg-wuwa-surface p-2.5">
              <p className="text-wuwa-muted">{copy.cost}</p>
              <p className="mt-0.5 font-semibold text-wuwa-text">{target.cost}</p>
            </div>
            <div className="rounded-md border border-wuwa-border bg-wuwa-surface p-2.5">
              <p className="text-wuwa-muted">{copy.class}</p>
              <p className="mt-0.5 font-semibold text-wuwa-text">{target.class}</p>
            </div>
            <div className="rounded-md border border-wuwa-border bg-wuwa-surface p-2.5">
              <p className="text-wuwa-muted">{copy.element}</p>
              <p className="mt-0.5 font-semibold text-wuwa-text">{target.element}</p>
            </div>
          </div>

          {targetSonatas.length > 0 && (
            <div className="mt-3">
              <p className="mb-1.5 text-xs text-wuwa-muted">{copy.sonataSets}</p>
              <div className="flex flex-wrap gap-2">
                {targetSonatas.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-wuwa-border bg-wuwa-surface px-2.5 py-1 text-xs text-wuwa-text"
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
              className="min-h-[44px] flex-1 rounded-lg bg-wuwa-gold px-4 text-sm font-semibold text-wuwa-bg transition-colors hover:bg-wuwa-gold-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
            >
              {copy.playAgain}
            </button>
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] rounded-lg border border-wuwa-border bg-wuwa-surface px-5 text-sm font-medium text-wuwa-text transition-colors hover:border-wuwa-gold/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-wuwa-gold"
            >
              {copy.backToMenu}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
