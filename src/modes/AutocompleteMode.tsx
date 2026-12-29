import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { EchoArtwork } from '../components/EchoArtwork';
import { SearchIcon } from '../components/SearchIcon';
import { dictionaries, getLocalizedText } from '../i18n';
import {
  createShuffleBag,
  echoes,
  formatEchoAttributes,
  sonataById,
} from '../lib/echo-data';
import { preloadImage } from '../lib/image-preload';
import { createEchoSearchIndex } from '../lib/quiz-search';
import { loadAcStats, saveAcStats, type StreakStats } from '../lib/storage';
import type { EchoItem, Locale } from '../types/echo';

interface AutocompleteModeProps {
  locale: Locale;
  onBack: () => void;
  onStatsChange: (stats: StreakStats) => void;
}

const ADVANCE_DELAY_MS = 650;
const MAX_SUGGESTIONS = 6;

export default function AutocompleteMode({
  locale,
  onBack,
  onStatsChange,
}: AutocompleteModeProps) {
  const t = dictionaries[locale];
  const copy = t.ac;
  const shared = t.mc;

  // Include all Echoes (regular + Nightmare variants) for a larger pool
  const pool = echoes;

  const [bag, setBag] = useState<EchoItem[]>(() => createShuffleBag(pool));
  const [bagIndex, setBagIndex] = useState(0);
  const [streak, setStreak] = useState(0);
  const [stats, setStats] = useState<StreakStats>(() => loadAcStats());
  const [phase, setPhase] = useState<'playing' | 'correct' | 'gameover'>('playing');
  const [isNewBest, setIsNewBest] = useState(false);

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [submittedEcho, setSubmittedEcho] = useState<EchoItem | null>(null);

  const timerRef = useRef<number | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const target = bag[bagIndex];
  const nextEcho = bag[bagIndex + 1];

  const searchIndex = useMemo(
    () => createEchoSearchIndex(pool, locale),
    [pool, locale]
  );

  const suggestions = useMemo(() => {
    if (phase !== 'playing' || !query.trim()) return [];
    return searchIndex.search(query, MAX_SUGGESTIONS);
  }, [phase, query, searchIndex]);

  const showDropdown = phase === 'playing' && isOpen && query.trim().length > 0;

  // Preload 1 Echo ahead
  useEffect(() => {
    preloadImage(nextEcho?.image);
  }, [nextEcho?.image]);

  // Focus input whenever a new round starts
  useEffect(() => {
    if (phase === 'playing') {
      inputRef.current?.focus();
    }
  }, [phase, target?.id]);

  // Close suggestions when clicking outside combobox
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        comboboxRef.current &&
        !comboboxRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const advanceRound = useCallback(() => {
    setQuery('');
    setIsOpen(false);
    setActiveIndex(-1);
    setSubmittedEcho(null);
    setPhase('playing');
    if (bagIndex + 1 < bag.length) {
      setBagIndex((prev) => prev + 1);
    } else {
      const nextBag = createShuffleBag(pool, target?.id);
      setBag(nextBag);
      setBagIndex(0);
    }
  }, [bag.length, bagIndex, pool, target?.id]);

  const finishLoss = useCallback(
    (guessed: EchoItem | null) => {
      setSubmittedEcho(guessed);
      setIsOpen(false);
      setActiveIndex(-1);
      setPhase('gameover');
      const updated: StreakStats = {
        bestStreak: Math.max(stats.bestStreak, streak),
        lastStreak: streak,
        gamesPlayed: stats.gamesPlayed + 1,
      };
      setStats(updated);
      saveAcStats(updated);
      onStatsChange(updated);
    },
    [onStatsChange, stats.bestStreak, stats.gamesPlayed, streak]
  );

  const submitGuess = useCallback(
    (choice: EchoItem) => {
      if (phase !== 'playing' || !target) return;

      setSubmittedEcho(choice);
      setQuery(getLocalizedText(choice.name, locale));
      setIsOpen(false);
      setActiveIndex(-1);

      if (choice.id === target.id) {
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setPhase('correct');

        if (nextStreak > stats.bestStreak) {
          const updated: StreakStats = {
            ...stats,
            bestStreak: nextStreak,
          };
          setStats(updated);
          saveAcStats(updated);
          onStatsChange(updated);
          setIsNewBest(true);
        }

        timerRef.current = window.setTimeout(() => {
          advanceRound();
        }, ADVANCE_DELAY_MS);
      } else {
        finishLoss(choice);
      }
    },
    [advanceRound, finishLoss, locale, onStatsChange, phase, stats, streak, target]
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
    setQuery('');
    setIsOpen(false);
    setActiveIndex(-1);
    setSubmittedEcho(null);
    setIsNewBest(false);
    setPhase('playing');
  }, [pool, target?.id]);

  // Global Enter shortcut to restart after game over (armed in next task so the
  // Enter keydown that submitted a wrong guess or activated Give up never leaks into restart)
  useEffect(() => {
    if (phase !== 'gameover') return;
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
      event.preventDefault();
      handleRestart();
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
  }, [handleRestart, phase]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (phase !== 'playing' || event.nativeEvent.isComposing) return;

    if (event.key === 'ArrowDown') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((prev) =>
        prev <= 0 ? suggestions.length - 1 : prev - 1
      );
      return;
    }

    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault();
        setIsOpen(false);
        setActiveIndex(-1);
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      if (event.repeat) return;
      if (activeIndex >= 0 && suggestions[activeIndex]) {
        submitGuess(suggestions[activeIndex]);
        return;
      }
      const exact = searchIndex.findExact(query);
      if (exact) {
        submitGuess(exact);
        return;
      }
      if (suggestions.length === 1) {
        submitGuess(suggestions[0]);
        return;
      }
      if (suggestions.length > 0) {
        setIsOpen(true);
        setActiveIndex(0);
      }
    }
  };

  if (!target) return null;

  const targetSonatas = target.sonataSets
    .map((id) => sonataById.get(id))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const imgAlt =
    phase === 'playing'
      ? shared.mysteryAlt
      : getLocalizedText(target.name, locale);

  const activeDescendantId =
    showDropdown && activeIndex >= 0 && suggestions[activeIndex]
      ? `${listboxId}-opt-${suggestions[activeIndex].id}`
      : undefined;

  const statsLine = (
    <p className="quiz-stats-line type-label tabular-nums-strict">
      <span className="quiz-stat-streak">
        {shared.streak} <span className="quiz-stat-num">{streak}</span>
      </span>
      <span aria-hidden="true">·</span>
      <span>
        {shared.best} <span className="quiz-stat-num">{stats.bestStreak}</span>
      </span>
    </p>
  );

  return (
    <section aria-label={t.modes.autocomplete.title} className="quiz-page">
      <div className="quiz-top-nav">
        <button
          type="button"
          onClick={onBack}
          className="btn-text-link type-label focus-ring"
        >
          <span aria-hidden="true">←</span>
          <span>{shared.back}</span>
        </button>
      </div>

      {/* Below 900px: stats sit above the image */}
      <div className="quiz-stats-mobile">{statsLine}</div>

      <div className="quiz-layout">
        <EchoArtwork
          key={target.id}
          src={target.image}
          alt={imgAlt}
          loadingLabel={shared.loadingImage}
          errorLabel={shared.imageError}
          retryLabel={shared.retry}
        />

        <div className="quiz-right-col">
          <div className="quiz-stats-desktop">{statsLine}</div>

          <h2 className="quiz-heading type-title">{shared.prompt}</h2>

          <div aria-live="polite" className="sr-only">
            {phase === 'correct' && shared.correct}
            {phase === 'gameover' &&
              `${shared.wrong}. ${getLocalizedText(target.name, locale)}`}
          </div>

          {phase === 'playing' && (
            <div ref={comboboxRef} className="ac-combobox">
              <label htmlFor={`${listboxId}-input`} className="sr-only">
                {copy.inputLabel}
              </label>
              <div className="ac-search-field">
                <SearchIcon className="ac-search-icon" />
                <input
                  ref={inputRef}
                  id={`${listboxId}-input`}
                  type="text"
                  role="combobox"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  aria-expanded={showDropdown}
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  aria-activedescendant={activeDescendantId}
                  value={query}
                  placeholder={copy.placeholder}
                  onFocus={() => {
                    if (query.trim().length > 0) setIsOpen(true);
                  }}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setIsOpen(true);
                    setActiveIndex(-1);
                  }}
                  onKeyDown={handleInputKeyDown}
                  className="ac-input"
                />
              </div>

              {showDropdown && (
                <ul
                  id={listboxId}
                  role="listbox"
                  aria-label={copy.suggestionsLabel}
                  className="ac-listbox"
                >
                  {suggestions.length > 0 ? (
                    suggestions.map((item, idx) => {
                      const isActive = idx === activeIndex;
                      return (
                        <li
                          key={item.id}
                          id={`${listboxId}-opt-${item.id}`}
                          role="option"
                          aria-selected={isActive}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onMouseDown={(event) => {
                            // Prevent input blur before click finishes
                            event.preventDefault();
                            submitGuess(item);
                          }}
                          className={`ac-option type-title ${isActive ? 'is-active' : ''}`}
                        >
                          <span className="answer-name">
                            {getLocalizedText(item.name, locale)}
                          </span>
                        </li>
                      );
                    })
                  ) : (
                    <li className="ac-empty type-label">{copy.noMatches}</li>
                  )}
                </ul>
              )}

              <div className="ac-footer-row">
                <p className="keyboard-hint type-label keyboard-only-block">
                  {copy.keyboardHint}
                </p>
                <button
                  type="button"
                  onClick={() => finishLoss(null)}
                  className="btn-text-link type-label focus-ring ac-giveup-btn"
                >
                  {copy.giveUp}
                </button>
              </div>
            </div>
          )}

          {phase === 'correct' && (
            <div className="answer-list">
              <div className="answer-row is-correct type-title">
                <span className="answer-name">
                  {getLocalizedText(target.name, locale)}
                </span>
                <span className="answer-right">
                  <span className="type-label answer-status-correct">
                    {shared.correct}
                  </span>
                </span>
              </div>
            </div>
          )}

          {phase === 'gameover' && (
            <>
              <div className="answer-list">
                {submittedEcho && (
                  <div className="answer-row is-wrong type-title">
                    <span className="answer-name">
                      {getLocalizedText(submittedEcho.name, locale)}
                    </span>
                    <span className="answer-right">
                      <span className="type-label answer-status-wrong">
                        {shared.wrong}
                      </span>
                    </span>
                  </div>
                )}
                <div className="answer-row is-correct type-title">
                  <span className="answer-name">
                    {getLocalizedText(target.name, locale)}
                  </span>
                  <span className="answer-right">
                    <span className="type-label answer-status-correct">
                      {shared.correct}
                    </span>
                  </span>
                </div>
              </div>

              <div className="gameover-panel">
                <div className="gameover-meta">
                  <p className="gameover-echo-meta type-label">
                    {shared.cost} {target.cost} · {target.class} · {formatEchoAttributes(target)}
                    {isNewBest && (
                      <>
                        {' · '}
                        <span className="gameover-new-best">{shared.newBest}</span>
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
                    {shared.playAgain}
                  </button>
                  <p className="keyboard-hint type-label keyboard-only-block">
                    {shared.keyboardHintRetry}
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
