import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dictionaries, getLocalizedText } from '../i18n';
import { createShuffleBag, regularEchoes, sonataById } from '../lib/echo-data';
import { preloadImage } from '../lib/image-preload';
import { buildMcRound, getDifficultyTier } from '../lib/quiz-mc';
import { loadMcStats, saveMcStats, type StreakStats } from '../lib/storage';
import type { EchoItem, Locale } from '../types/echo';

interface MultipleChoiceModeProps {
  locale: Locale;
  onBack: () => void;
  onStatsChange: (stats: StreakStats) => void;
}

const ADVANCE_DELAY_MS = 650;

interface EchoArtworkProps {
  src: string;
  alt: string;
  loadingLabel: string;
  errorLabel: string;
  retryLabel: string;
}

function EchoArtwork({
  src,
  alt,
  loadingLabel,
  errorLabel,
  retryLabel,
}: EchoArtworkProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const resolvedSrc = retryCount > 0 ? `${src}?retry=${retryCount}` : src;

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) {
      setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
    }
  }, [resolvedSrc]);

  const handleRetry = () => {
    setStatus('loading');
    setRetryCount((prev) => prev + 1);
  };

  return (
    <div className="echo-image-frame">
      {status === 'loading' && (
        <div
          role="status"
          aria-label={loadingLabel}
          className="echo-image-skeleton"
        />
      )}

      {status === 'error' ? (
        <div role="alert" className="echo-image-error">
          <p className="type-body" style={{ margin: 0 }}>
            {errorLabel}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="btn-surface type-label focus-ring"
          >
            {retryLabel}
          </button>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={alt}
          width={440}
          height={440}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`echo-image-img ${status === 'loaded' ? 'is-loaded' : ''}`}
        />
      )}
    </div>
  );
}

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

  const statsLine = (
    <p className="quiz-stats-line type-label tabular-nums-strict">
      <span className="quiz-stat-streak">
        {copy.streak} <span className="quiz-stat-num">{streak}</span>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {copy.best} <span className="quiz-stat-num">{stats.bestStreak}</span>
      </span>
      <span aria-hidden="true">·</span>
      <span>{copy.tiers[tier]}</span>
    </p>
  );

  return (
    <section aria-label={t.modes.multipleChoice.title} className="quiz-page">
      <div className="quiz-top-nav">
        <button
          type="button"
          onClick={onBack}
          className="btn-text-link type-label focus-ring"
        >
          <span aria-hidden="true">←</span>
          <span>{copy.back}</span>
        </button>
      </div>

      {/* Below 900px: stats sit above the image */}
      <div className="quiz-stats-mobile">{statsLine}</div>

      <div className="quiz-layout">
        {/* Left column (or top on mobile): Echo artwork */}
        <EchoArtwork
          key={target.id}
          src={target.image}
          alt={imgAlt}
          loadingLabel={copy.loadingImage}
          errorLabel={copy.imageError}
          retryLabel={copy.retry}
        />

        {/* Right column: stats (desktop), heading, stacked answers, hint, game over */}
        <div className="quiz-right-col">
          <div className="quiz-stats-desktop">{statsLine}</div>

          <h2 className="quiz-heading type-title">{copy.prompt}</h2>

          <div aria-live="polite" className="sr-only">
            {phase === 'correct' && copy.correct}
            {phase === 'gameover' &&
              `${copy.wrong}. ${getLocalizedText(target.name, locale)}`}
          </div>

          <div className="answer-list">
            {options.map((option, index) => {
              const isSelected = selectedId === option.id;
              const isCorrect = option.id === target.id;
              const showResult = phase !== 'playing';

              let stateClass = '';
              let statusText: string | null = null;
              let statusClass = '';

              if (showResult && isCorrect) {
                stateClass = 'is-correct';
                statusText = copy.correct;
                statusClass = 'answer-status-correct';
              } else if (showResult && isSelected && !isCorrect) {
                stateClass = 'is-wrong';
                statusText = copy.wrong;
                statusClass = 'answer-status-wrong';
              } else if (showResult) {
                stateClass = 'is-dimmed';
              }

              return (
                <button
                  key={option.id}
                  type="button"
                  disabled={phase !== 'playing'}
                  onClick={() => handleSelect(option.id)}
                  className={`answer-row type-title focus-ring ${stateClass}`}
                >
                  <span className="answer-name">
                    {getLocalizedText(option.name, locale)}
                  </span>
                  <span className="answer-right">
                    {statusText ? (
                      <span className={`type-label ${statusClass}`}>
                        {statusText}
                      </span>
                    ) : phase === 'playing' ? (
                      <span
                        aria-hidden="true"
                        className="answer-key-hint type-label tabular-nums-strict keyboard-only"
                      >
                        {index + 1}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>

          {phase === 'playing' && (
            <p className="keyboard-hint type-label keyboard-only-block">
              {copy.keyboardHintPlay}
            </p>
          )}

          {phase === 'gameover' && (
            <div className="gameover-panel">
              <div className="gameover-meta">
                <p className="gameover-echo-meta type-label">
                  {copy.cost} {target.cost} · {target.class} · {target.element}
                  {isNewBest && (
                    <>
                      {' · '}
                      <span className="gameover-new-best">{copy.newBest}</span>
                    </>
                  )}
                </p>

                {targetSonatas.length > 0 && (
                  <div className="gameover-sonatas">
                    {targetSonatas.map((s) => (
                      <span key={s.id} className="gameover-sonata-item type-label">
                        <img
                          src={s.icon}
                          alt=""
                          width={18}
                          height={18}
                          style={{ width: 18, height: 18, objectFit: 'contain' }}
                        />
                        <span>{getLocalizedText(s.name, locale)}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="gameover-actions">
                <button
                  type="button"
                  onClick={handleRestart}
                  className="btn-primary type-title focus-ring"
                >
                  {copy.playAgain}
                </button>
                <p className="keyboard-hint type-label keyboard-only-block">
                  {copy.keyboardHintRetry}
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
