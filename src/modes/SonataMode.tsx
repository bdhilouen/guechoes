import { useCallback, useEffect, useMemo, useState } from 'react';
import { EchoArtwork } from '../components/EchoArtwork';
import { dictionaries, getLocalizedText } from '../i18n';
import {
  bossEchoes,
  createShuffleBag,
  echoes,
  formatEchoAttributes,
  sonataById,
  sonataSets,
} from '../lib/echo-data';
import { preloadImage } from '../lib/image-preload';
import {
  evaluateSonataGuess,
  getMaxSonataSelection,
  type SonataEvalResult,
} from '../lib/quiz-sonata';
import {
  loadSonataStats,
  saveSonataStats,
  type SonataDifficulty,
  type SonataStats,
} from '../lib/storage';
import type { EchoItem, Locale } from '../types/echo';

interface SonataModeProps {
  locale: Locale;
  onBack: () => void;
  onStatsChange: (difficulty: SonataDifficulty, stats: SonataStats) => void;
}

function getPoolForDifficulty(difficulty: SonataDifficulty): EchoItem[] {
  return difficulty === 'easy' ? bossEchoes : echoes;
}

export default function SonataMode({
  locale,
  onBack,
  onStatsChange,
}: SonataModeProps) {
  const t = dictionaries[locale];
  const copy = t.sonata;
  const shared = t.mc;

  const [difficulty, setDifficulty] = useState<SonataDifficulty>('easy');
  const pool = useMemo(() => getPoolForDifficulty(difficulty), [difficulty]);

  const [bag, setBag] = useState<EchoItem[]>(() =>
    createShuffleBag(getPoolForDifficulty('easy'))
  );
  const [bagIndex, setBagIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [stats, setStats] = useState<SonataStats>(() => loadSonataStats('easy'));
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [phase, setPhase] = useState<'playing' | 'round-clear' | 'gameover'>('playing');
  const [lastResult, setLastResult] = useState<SonataEvalResult | null>(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [limitNotice, setLimitNotice] = useState(false);

  const target = bag[bagIndex];
  const nextEcho = bag[bagIndex + 1];
  const maxSelect = target ? getMaxSonataSelection(target) : 3;

  // Preload all 37 Sonata icons once when entering Mode 4
  useEffect(() => {
    for (const s of sonataSets) {
      preloadImage(s.icon);
    }
  }, []);

  // Preload 1 Echo ahead
  useEffect(() => {
    preloadImage(nextEcho?.image);
  }, [nextEcho?.image]);

  const resetRun = useCallback(
    (nextDifficulty: SonataDifficulty, avoidId?: string) => {
      const nextPool = getPoolForDifficulty(nextDifficulty);
      setDifficulty(nextDifficulty);
      setBag(createShuffleBag(nextPool, avoidId));
      setBagIndex(0);
      setStreak(0);
      setScore(0);
      setStats(loadSonataStats(nextDifficulty));
      setSelectedIds([]);
      setLastResult(null);
      setIsNewBest(false);
      setLimitNotice(false);
      setPhase('playing');
    },
    []
  );

  const handleDifficultyChange = (nextDifficulty: SonataDifficulty) => {
    if (nextDifficulty === difficulty) return;
    resetRun(nextDifficulty);
  };

  const handleToggleSonata = (sonataId: string) => {
    if (phase !== 'playing') return;

    setSelectedIds((prev) => {
      if (prev.includes(sonataId)) {
        setLimitNotice(false);
        return prev.filter((id) => id !== sonataId);
      }
      if (prev.length >= maxSelect) {
        setLimitNotice(true);
        return prev;
      }
      setLimitNotice(false);
      return [...prev, sonataId];
    });
  };

  const handleSubmit = useCallback(() => {
    if (phase !== 'playing' || !target || selectedIds.length === 0) return;

    const evalResult = evaluateSonataGuess(target.sonataSets, selectedIds);
    setLastResult(evalResult);
    setLimitNotice(false);

    const nextScore = score + evalResult.roundScore;
    setScore(nextScore);

    if (evalResult.continues) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setPhase('round-clear');

      if (nextScore > stats.bestScore || nextStreak > stats.bestStreak) {
        const updated: SonataStats = {
          ...stats,
          bestScore: Math.max(stats.bestScore, nextScore),
          bestStreak: Math.max(stats.bestStreak, nextStreak),
        };
        setStats(updated);
        saveSonataStats(difficulty, updated);
        onStatsChange(difficulty, updated);
        if (nextScore > stats.bestScore) {
          setIsNewBest(true);
        }
      }
    } else {
      setPhase('gameover');
      const updated: SonataStats = {
        bestScore: Math.max(stats.bestScore, nextScore),
        bestStreak: Math.max(stats.bestStreak, streak),
        lastScore: nextScore,
        lastStreak: streak,
        gamesPlayed: stats.gamesPlayed + 1,
      };
      if (nextScore > stats.bestScore) {
        setIsNewBest(true);
      }
      setStats(updated);
      saveSonataStats(difficulty, updated);
      onStatsChange(difficulty, updated);
    }
  }, [difficulty, onStatsChange, phase, score, selectedIds, stats, streak, target]);

  const handleNext = useCallback(() => {
    setSelectedIds([]);
    setLastResult(null);
    setLimitNotice(false);
    setPhase('playing');
    if (bagIndex + 1 < bag.length) {
      setBagIndex((prev) => prev + 1);
    } else {
      const nextBag = createShuffleBag(pool, target?.id);
      setBag(nextBag);
      setBagIndex(0);
    }
  }, [bag.length, bagIndex, pool, target?.id]);

  const handleRestart = useCallback(() => {
    resetRun(difficulty, target?.id);
  }, [difficulty, resetRun, target?.id]);

  // Enter advances to next Echo or restarts after game over (armed in next task
  // so pressing Enter on the Submit button never leaks straight into Next/Restart)
  useEffect(() => {
    if (phase === 'playing') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.isComposing) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key !== 'Enter') return;
      const activeEl = document.activeElement;
      if (
        (activeEl instanceof HTMLButtonElement && !activeEl.disabled) ||
        activeEl instanceof HTMLAnchorElement ||
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement
      ) {
        return;
      }

      if (phase === 'round-clear') {
        event.preventDefault();
        handleNext();
      } else if (phase === 'gameover') {
        event.preventDefault();
        handleRestart();
      }
    };
    let armed = false;
    const armTimer = window.setTimeout(() => {
      armed = true;
      window.addEventListener('keydown', onKeyDown);
    }, 0);
    return () => {
      window.clearTimeout(armTimer);
      if (armed) {
        window.removeEventListener('keydown', onKeyDown);
      }
    };
  }, [handleNext, handleRestart, phase]);

  if (!target) return null;

  const targetSetIds = new Set(target.sonataSets);
  const selectedSet = new Set(selectedIds);
  const showResult = phase !== 'playing';

  const targetSonatas = target.sonataSets
    .map((id) => sonataById.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const echoName = getLocalizedText(target.name, locale);

  const selectedLabel = copy.selectedCount
    .replace('{selected}', String(selectedIds.length))
    .replace('{max}', String(maxSelect));

  const limitMessage = copy.limitReached.replace('{max}', String(maxSelect));

  const statsLine = (
    <p className="quiz-stats-line type-label tabular-nums-strict">
      <span className="quiz-stat-streak">
        {shared.streak} <span className="quiz-stat-num">{streak}</span>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {copy.score} <span className="quiz-stat-num">{score}</span>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {shared.best} <span className="quiz-stat-num">{stats.bestScore}</span>
      </span>
    </p>
  );

  return (
    <section aria-label={t.modes.sonata.title} className="quiz-page">
      <div className="quiz-top-nav">
        <button
          type="button"
          onClick={onBack}
          className="btn-text-link type-label focus-ring"
        >
          <span aria-hidden="true">←</span>
          <span>{shared.back}</span>
        </button>

        <div
          role="group"
          aria-label={copy.difficultyLabel}
          className="lang-switcher"
        >
          {(['easy', 'hard'] as const).map((level) => {
            const active = difficulty === level;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={active}
                onClick={() => handleDifficultyChange(level)}
                className="lang-btn type-label focus-ring"
              >
                {copy.difficulties[level]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Below 900px: stats sit above the image */}
      <div className="quiz-stats-mobile">{statsLine}</div>

      <div className="sonata-layout">
        {/* Left column (sticky on desktop): on mobile uses display:contents so the Echo bar sticks across the entire grid */}
        <div className="sonata-left-col">
          <div className="sonata-sticky-head">
            <EchoArtwork
              key={`${difficulty}-${target.id}`}
              src={target.image}
              alt={echoName}
              loadingLabel={shared.loadingImage}
              errorLabel={shared.imageError}
              retryLabel={shared.retry}
              className="sonata-echo-frame"
            />

            <div className="sonata-sticky-meta">
              <div className="sonata-echo-info">
                <h2 className="sonata-echo-name type-title">{echoName}</h2>
                <div className="quiz-stats-desktop">{statsLine}</div>
              </div>

              <div aria-live="polite" className="sr-only">
                {limitNotice && limitMessage}
                {phase === 'round-clear' &&
                  `${lastResult?.isPerfect ? copy.perfect : shared.correct} +${lastResult?.roundScore ?? 0}`}
                {phase === 'gameover' && shared.wrong}
              </div>

              {phase === 'playing' && (
                <div className="sonata-controls">
                  <p className="sonata-selection-meta type-label tabular-nums-strict">
                    <span>{selectedLabel}</span>
                    {limitNotice && (
                      <span className="sonata-limit-notice">{limitMessage}</span>
                    )}
                  </p>

                  <button
                    type="button"
                    disabled={selectedIds.length === 0}
                    onClick={handleSubmit}
                    className="btn-primary sonata-action-btn type-title focus-ring"
                  >
                    {copy.submit}
                  </button>
                </div>
              )}

              {showResult && lastResult && (
                <div className="sonata-sticky-result">
                  <p className="sonata-result-line type-label tabular-nums-strict">
                    {phase === 'round-clear' ? (
                      <span className="answer-status-correct">
                        {lastResult.isPerfect ? copy.perfect : shared.correct}
                      </span>
                    ) : (
                      <span className="answer-status-wrong">{shared.wrong}</span>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      +{lastResult.roundScore} {copy.points}
                    </span>
                    {lastResult.missed > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="sonata-status-missed">
                          {lastResult.missed} {copy.missed.toLowerCase()}
                        </span>
                      </>
                    )}
                    {isNewBest && phase === 'gameover' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="gameover-new-best">{shared.newBest}</span>
                      </>
                    )}
                  </p>

                  {phase === 'round-clear' ? (
                    <button
                      type="button"
                      onClick={handleNext}
                      className="btn-primary sonata-action-btn type-title focus-ring"
                    >
                      {copy.nextEcho}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="btn-primary sonata-action-btn type-title focus-ring"
                    >
                      {shared.playAgain}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {showResult && lastResult && (
            <div className="gameover-panel sonata-detail-panel">
              <div className="gameover-meta">
                {phase === 'gameover' && (
                  <p className="gameover-echo-meta type-label">
                    {shared.cost} {target.cost} · {target.class} · {formatEchoAttributes(target)}
                  </p>
                )}

                <div className="sonata-answer-summary">
                  {targetSonatas.map((s) => {
                    const matched = selectedSet.has(s.id);
                    return (
                      <span key={s.id} className="gameover-sonata-item type-label">
                        <img
                          src={s.icon}
                          alt=""
                          width={18}
                          height={18}
                          style={{ width: 18, height: 18, objectFit: 'contain' }}
                        />
                        <span>{getLocalizedText(s.name, locale)}</span>
                        <span
                          className={
                            matched
                              ? 'answer-status-correct'
                              : 'sonata-status-missed'
                          }
                        >
                          {matched ? shared.correct : copy.missed}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="sonata-result-actions keyboard-only-block">
                <p className="keyboard-hint type-label">
                  {phase === 'round-clear'
                    ? copy.keyboardHintNext
                    : shared.keyboardHintRetry}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right column: prompt + 37 Sonata grid */}
        <div className="sonata-right-col">
          <div className="sonata-grid-header">
            <h3 className="quiz-heading sonata-prompt type-title">{copy.prompt}</h3>
            <p className="sonata-rule-hint type-label">
              {copy.ruleHint.replace('{max}', String(maxSelect))}
            </p>
          </div>

          <div
            role="group"
            aria-label={copy.gridLabel}
            className="sonata-grid"
          >
            {sonataSets.map((set) => {
              const isSelected = selectedSet.has(set.id);
              const isTarget = targetSetIds.has(set.id);

              let stateClass = '';
              let statusText: string | null = null;
              let statusClass = '';

              if (showResult) {
                if (isSelected && isTarget) {
                  stateClass = 'is-correct';
                  statusText = shared.correct;
                  statusClass = 'answer-status-correct';
                } else if (!isSelected && isTarget) {
                  stateClass = 'is-missed';
                  statusText = copy.missed;
                  statusClass = 'sonata-status-missed';
                } else if (isSelected && !isTarget) {
                  stateClass = 'is-wrong';
                  statusText = shared.wrong;
                  statusClass = 'answer-status-wrong';
                } else {
                  stateClass = 'is-dimmed';
                }
              } else if (isSelected) {
                stateClass = 'is-selected';
              }

              return (
                <button
                  key={set.id}
                  type="button"
                  disabled={showResult}
                  aria-pressed={isSelected}
                  onClick={() => handleToggleSonata(set.id)}
                  className={`sonata-tile focus-ring ${stateClass}`}
                >
                  <img
                    src={set.icon}
                    alt=""
                    width={24}
                    height={24}
                    loading="eager"
                    className="sonata-tile-icon"
                  />
                  <span className="sonata-tile-text">
                    <span className="sonata-tile-name type-label">
                      {getLocalizedText(set.name, locale)}
                    </span>
                    {statusText && (
                      <span className={`sonata-tile-status type-label ${statusClass}`}>
                        {statusText}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
