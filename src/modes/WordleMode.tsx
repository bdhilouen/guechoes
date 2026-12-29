import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AttributeIcon } from '../components/AttributeIcon';
import { EchoArtwork } from '../components/EchoArtwork';
import { SearchIcon } from '../components/SearchIcon';
import { dictionaries, getLocalizedText } from '../i18n';
import {
  echoById,
  echoes,
  formatEchoAttributes,
  getEchoAttributes,
  sonataById,
} from '../lib/echo-data';
import { createEchoSearchIndex } from '../lib/quiz-search';
import {
  buildNameClue,
  compareEchoGuess,
  formatCountdown,
  formatShareGrid,
  getDailyEcho,
  getDayNumber,
  getLocalDateStr,
  getMsUntilLocalMidnight,
  getYesterdayEcho,
  GIVE_UP_THRESHOLD,
  HINT_NAME_CLUE_THRESHOLD,
  HINT_SILHOUETTE_THRESHOLD,
  shiftDateStr,
  type CellState,
} from '../lib/quiz-wordle';
import {
  getEffectiveDailyStreak,
  loadColorblindMode,
  loadDailyStorage,
  recordDailyGiveUp,
  recordDailyWin,
  saveColorblindMode,
  saveDailyStorage,
  type DailyRunState,
  type DailyStorageV1,
} from '../lib/storage';
import type { EchoItem, Locale } from '../types/echo';

interface WordleModeProps {
  locale: Locale;
  onBack: () => void;
  onStorageChange: (storage: DailyStorageV1) => void;
}

const MAX_SUGGESTIONS = 6;
const GIVE_UP_CONFIRM_MS = 4000;
const COPY_FEEDBACK_MS = 2000;

const CELL_SYMBOL: Record<CellState, string> = {
  correct: '✓',
  partial: '~',
  wrong: '✗',
  higher: '↑',
  lower: '↓',
};

function getCellStateClass(state: CellState): string {
  switch (state) {
    case 'correct':
      return 'is-correct';
    case 'partial':
      return 'is-partial';
    case 'wrong':
    case 'higher':
    case 'lower':
      return 'is-wrong';
  }
}

function getSymbolClass(state: CellState): string {
  switch (state) {
    case 'correct':
      return 'wordle-sym-correct';
    case 'partial':
      return 'wordle-sym-partial';
    case 'wrong':
    case 'higher':
    case 'lower':
      return 'wordle-sym-wrong';
  }
}

function resolveDailySession(dateStr: string, storage: DailyStorageV1): {
  target: EchoItem;
  run: DailyRunState;
} {
  // Mid-day deploy guard: preserve today's anchored targetId & progress if valid
  if (
    storage.run &&
    storage.run.date === dateStr &&
    echoById.has(storage.run.targetId)
  ) {
    const validGuesses = storage.run.guesses.filter((id) => echoById.has(id));
    return {
      target: echoById.get(storage.run.targetId)!,
      run: {
        ...storage.run,
        guesses: validGuesses,
      },
    };
  }

  const target = getDailyEcho(dateStr, echoes);
  return {
    target,
    run: {
      date: dateStr,
      targetId: target.id,
      guesses: [],
      status: 'playing',
      revealedHints: {
        silhouette: false,
        nameClue: false,
      },
    },
  };
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function WordleMode({
  locale,
  onBack,
  onStorageChange,
}: WordleModeProps) {
  const t = dictionaries[locale];
  const copy = t.wordle;
  const shared = t.mc;
  const acCopy = t.ac;

  const [activeDate, setActiveDate] = useState<string>(() => getLocalDateStr());
  const [liveDate, setLiveDate] = useState<string>(() => activeDate);
  const [msUntilMidnight, setMsUntilMidnight] = useState<number>(() =>
    getMsUntilLocalMidnight()
  );

  const [storage, setStorage] = useState<DailyStorageV1>(() =>
    loadDailyStorage()
  );

  const initialSession = useMemo(
    () => resolveDailySession(activeDate, storage),
    [activeDate, storage]
  );
  const { target, run } = initialSession;

  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [silhouetteOpen, setSilhouetteOpen] = useState<boolean>(
    () => run.revealedHints.silhouette
  );
  const [nameClueOpen, setNameClueOpen] = useState<boolean>(
    () => run.revealedHints.nameClue
  );
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>(
    'idle'
  );
  const [colorblindMode, setColorblindMode] = useState<boolean>(() =>
    loadColorblindMode()
  );
  const [announcement, setAnnouncement] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const comboboxRef = useRef<HTMLDivElement | null>(null);
  const giveUpTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const listboxId = useId();

  const dayNumber = useMemo(() => getDayNumber(activeDate), [activeDate]);
  const yesterdayStr = useMemo(() => shiftDateStr(activeDate, -1), [activeDate]);
  const yesterdayEcho = useMemo(
    () => getYesterdayEcho(activeDate, echoes),
    [activeDate]
  );
  const hasNewDay = liveDate !== activeDate;

  const displayedStreak = useMemo(
    () => getEffectiveDailyStreak(storage, activeDate, yesterdayStr),
    [storage, activeDate, yesterdayStr]
  );

  const guessedIdSet = useMemo(() => new Set(run.guesses), [run.guesses]);

  const guessEchoes = useMemo(
    () =>
      run.guesses
        .map((id) => echoById.get(id))
        .filter((e): e is EchoItem => Boolean(e)),
    [run.guesses]
  );

  const remainingEchoes = useMemo(
    () => echoes.filter((e) => !guessedIdSet.has(e.id)),
    [guessedIdSet]
  );

  const remainingSearchIndex = useMemo(
    () => createEchoSearchIndex(remainingEchoes, locale),
    [remainingEchoes, locale]
  );

  const fullSearchIndex = useMemo(
    () => createEchoSearchIndex(echoes, locale),
    [locale]
  );

  const suggestions = useMemo(() => {
    if (run.status !== 'playing' || !query.trim()) return [];
    return remainingSearchIndex.search(query, MAX_SUGGESTIONS);
  }, [query, remainingSearchIndex, run.status]);

  const alreadyGuessedExact = useMemo(() => {
    if (!query.trim()) return null;
    const exact = fullSearchIndex.findExact(query);
    return exact && guessedIdSet.has(exact.id) ? exact : null;
  }, [fullSearchIndex, guessedIdSet, query]);

  const onlyAlreadyGuessedMatches = useMemo(() => {
    if (!query.trim() || suggestions.length > 0) return false;
    if (alreadyGuessedExact) return true;
    const anyHits = fullSearchIndex.search(query, 3);
    return anyHits.length > 0 && anyHits.every((e) => guessedIdSet.has(e.id));
  }, [alreadyGuessedExact, fullSearchIndex, guessedIdSet, query, suggestions.length]);

  const showDropdown =
    run.status === 'playing' && isOpen && query.trim().length > 0;

  // Live 1s countdown & midnight rollover check
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setMsUntilMidnight(getMsUntilLocalMidnight(now));
      const nextDate = getLocalDateStr(now);
      setLiveDate((prev) => (prev === nextDate ? prev : nextDate));
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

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

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (giveUpTimerRef.current !== null) {
        window.clearTimeout(giveUpTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const clearGiveUpConfirm = useCallback(() => {
    if (giveUpTimerRef.current !== null) {
      window.clearTimeout(giveUpTimerRef.current);
      giveUpTimerRef.current = null;
    }
    setConfirmGiveUp(false);
  }, []);

  const persistStorage = useCallback(
    (next: DailyStorageV1) => {
      setStorage(next);
      saveDailyStorage(next);
      onStorageChange(next);
    },
    [onStorageChange]
  );

  const submitGuess = useCallback(
    (choice: EchoItem) => {
      if (run.status !== 'playing') return;
      if (guessedIdSet.has(choice.id)) {
        setIsOpen(true);
        return;
      }

      clearGiveUpConfirm();
      const nextGuesses = [...run.guesses, choice.id];
      const isWin = choice.id === target.id;
      const nextRun: DailyRunState = {
        ...run,
        guesses: nextGuesses,
        status: isWin ? 'won' : 'playing',
      };

      const nextStorage = isWin
        ? recordDailyWin(storage, nextRun, yesterdayStr)
        : { ...storage, run: nextRun };

      persistStorage(nextStorage);
      setQuery('');
      setIsOpen(false);
      setActiveIndex(-1);

      const choiceName = getLocalizedText(choice.name, locale);
      if (isWin) {
        setAnnouncement(copy.announce.won.replace('{name}', choiceName));
      } else {
        setAnnouncement(
          copy.announce.guessed
            .replace('{num}', String(nextGuesses.length))
            .replace('{name}', choiceName)
        );
        window.requestAnimationFrame(() => {
          inputRef.current?.focus();
        });
      }
    },
    [
      clearGiveUpConfirm,
      copy.announce.guessed,
      copy.announce.won,
      guessedIdSet,
      locale,
      persistStorage,
      run,
      storage,
      target.id,
      yesterdayStr,
    ]
  );

  const handleToggleSilhouette = () => {
    if (run.status !== 'playing') return;
    if (!run.revealedHints.silhouette) {
      const nextRun: DailyRunState = {
        ...run,
        revealedHints: {
          ...run.revealedHints,
          silhouette: true,
        },
      };
      persistStorage({ ...storage, run: nextRun });
      setSilhouetteOpen(true);
    } else {
      setSilhouetteOpen((prev) => !prev);
    }
  };

  const handleToggleColorblind = () => {
    setColorblindMode((prev) => {
      const next = !prev;
      saveColorblindMode(next);
      return next;
    });
  };

  const shouldShowSymbol = (state: CellState) =>
    colorblindMode || state === 'higher' || state === 'lower';

  const handleToggleNameClue = () => {
    if (run.status !== 'playing') return;
    if (!run.revealedHints.nameClue) {
      const nextRun: DailyRunState = {
        ...run,
        revealedHints: {
          ...run.revealedHints,
          nameClue: true,
        },
      };
      persistStorage({ ...storage, run: nextRun });
      setNameClueOpen(true);
    } else {
      setNameClueOpen((prev) => !prev);
    }
  };

  const handleGiveUpClick = () => {
    if (run.status !== 'playing') return;
    if (!confirmGiveUp) {
      setConfirmGiveUp(true);
      if (giveUpTimerRef.current !== null) {
        window.clearTimeout(giveUpTimerRef.current);
      }
      giveUpTimerRef.current = window.setTimeout(() => {
        setConfirmGiveUp(false);
        giveUpTimerRef.current = null;
      }, GIVE_UP_CONFIRM_MS);
      return;
    }

    clearGiveUpConfirm();
    const nextStorage = recordDailyGiveUp(storage, run);
    persistStorage(nextStorage);
    setQuery('');
    setIsOpen(false);
    setActiveIndex(-1);
    setAnnouncement(
      copy.announce.gaveUp.replace('{name}', getLocalizedText(target.name, locale))
    );
  };

  const handleLoadNewDay = () => {
    clearGiveUpConfirm();
    const freshStorage = loadDailyStorage();
    const nextSession = resolveDailySession(liveDate, freshStorage);
    setActiveDate(liveDate);
    setStorage(freshStorage);
    setQuery('');
    setIsOpen(false);
    setActiveIndex(-1);
    setSilhouetteOpen(nextSession.run.revealedHints.silhouette);
    setNameClueOpen(nextSession.run.revealedHints.nameClue);
    setCopyStatus('idle');
    setAnnouncement('');
    onStorageChange(freshStorage);
  };

  const handleCopyResult = async () => {
    if (run.status === 'playing') return;
    const hintsUsed =
      (run.revealedHints.silhouette ? 1 : 0) +
      (run.revealedHints.nameClue ? 1 : 0);

    const shareText = formatShareGrid({
      dayNumber,
      guesses: guessEchoes,
      target,
      status: run.status,
      hintsUsed,
      locale,
    });

    const ok = await copyTextToClipboard(shareText);
    setCopyStatus(ok ? 'copied' : 'failed');
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      copyTimerRef.current = null;
    }, COPY_FEEDBACK_MS);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (run.status !== 'playing' || event.nativeEvent.isComposing) return;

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

      if (alreadyGuessedExact) {
        setIsOpen(true);
        return;
      }

      if (activeIndex >= 0 && suggestions[activeIndex]) {
        submitGuess(suggestions[activeIndex]);
        return;
      }

      const exact = remainingSearchIndex.findExact(query);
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
      } else if (onlyAlreadyGuessedMatches) {
        setIsOpen(true);
      }
    }
  };

  const wrongGuessCount =
    run.status === 'playing'
      ? guessEchoes.length
      : guessEchoes.filter((e) => e.id !== target.id).length;

  const silhouetteRemaining = Math.max(
    0,
    HINT_SILHOUETTE_THRESHOLD - wrongGuessCount
  );
  const nameClueRemaining = Math.max(
    0,
    HINT_NAME_CLUE_THRESHOLD - wrongGuessCount
  );
  const canGiveUp = wrongGuessCount >= GIVE_UP_THRESHOLD;

  const nameClue = useMemo(
    () => buildNameClue(target, locale),
    [target, locale]
  );

  const guessRows = useMemo(
    () =>
      guessEchoes
        .map((guess, idx) => ({
          guess,
          guessNum: idx + 1,
          comparison: compareEchoGuess(guess, target),
        }))
        .reverse(),
    [guessEchoes, target]
  );

  const activeDescendantId =
    showDropdown && activeIndex >= 0 && suggestions[activeIndex]
      ? `${listboxId}-opt-${suggestions[activeIndex].id}`
      : undefined;

  const targetName = getLocalizedText(target.name, locale);
  const yesterdayName = getLocalizedText(yesterdayEcho.name, locale);
  const countdownText = formatCountdown(msUntilMidnight);

  const formatCellAria = (label: string, value: string, state: CellState) =>
    copy.cellAria[state]
      .replace('{label}', label)
      .replace('{value}', value);

  const resultOutcomeTitle =
    run.status === 'won'
      ? (guessEchoes.length === 1
          ? copy.result.solvedSingle
          : copy.result.solvedPlural
        ).replace('{count}', String(guessEchoes.length))
      : copy.result.gaveUpTitle;

  return (
    <section aria-label={t.modes.wordle.title} className="wordle-page">
      <div className="quiz-top-nav">
        <button
          type="button"
          onClick={onBack}
          className="btn-text-link type-label focus-ring"
        >
          <span aria-hidden="true">←</span>
          <span>{shared.back}</span>
        </button>

        <p className="quiz-stats-line type-label tabular-nums-strict">
          <span>
            {copy.dayLabel.replace('{day}', String(dayNumber))}
          </span>
          <span aria-hidden="true">·</span>
          <span className="quiz-stat-streak">
            {shared.streak}{' '}
            <span className="quiz-stat-num">{displayedStreak}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {shared.best}{' '}
            <span className="quiz-stat-num">{storage.bestStreak}</span>
          </span>
        </p>
      </div>

      <div className="wordle-header">
        <div className="wordle-title-row">
          <h2 className="quiz-heading type-title">{copy.heading}</h2>
          <div className="wordle-title-meta">
            <p className="wordle-yesterday type-label">
              {copy.yesterday.replace('{name}', yesterdayName)}
            </p>
            <span aria-hidden="true" className="wordle-meta-sep">
              ·
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={colorblindMode}
              onClick={handleToggleColorblind}
              className={`wordle-cb-toggle type-label focus-ring ${
                colorblindMode ? 'is-active' : ''
              }`}
            >
              <span aria-hidden="true" className="wordle-cb-track">
                <span className="wordle-cb-thumb" />
              </span>
              <span>{copy.colorblindMode}</span>
            </button>
          </div>
        </div>
      </div>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {hasNewDay && (
        <div className="wordle-rollover-bar">
          <span className="type-body">{copy.result.newEchoAvailable}</span>
          <button
            type="button"
            onClick={handleLoadNewDay}
            className="btn-primary type-title focus-ring wordle-rollover-btn"
          >
            {copy.result.loadNewEcho}
          </button>
        </div>
      )}

      {run.status === 'playing' ? (
        <div className="wordle-controls">
          <div ref={comboboxRef} className="wordle-combobox">
            <label htmlFor={`${listboxId}-input`} className="sr-only">
              {acCopy.inputLabel}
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
                placeholder={copy.inputPlaceholder}
                onFocus={() => {
                  if (query.trim().length > 0) setIsOpen(true);
                }}
                onChange={(event) => {
                  clearGiveUpConfirm();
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
                aria-label={acCopy.suggestionsLabel}
                className="ac-listbox wordle-listbox"
              >
                {alreadyGuessedExact ? (
                  <li className="ac-empty type-label wordle-already-guessed">
                    {copy.alreadyGuessed}
                  </li>
                ) : suggestions.length > 0 ? (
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
                          event.preventDefault();
                          submitGuess(item);
                        }}
                        className={`ac-option wordle-option type-title ${
                          isActive ? 'is-active' : ''
                        }`}
                      >
                        <img
                          src={item.image}
                          alt=""
                          width={32}
                          height={32}
                          loading="lazy"
                          className="wordle-option-thumb"
                        />
                        <span className="answer-name">
                          {getLocalizedText(item.name, locale)}
                        </span>
                      </li>
                    );
                  })
                ) : onlyAlreadyGuessedMatches ? (
                  <li className="ac-empty type-label wordle-already-guessed">
                    {copy.alreadyGuessed}
                  </li>
                ) : (
                  <li className="ac-empty type-label">{acCopy.noMatches}</li>
                )}
              </ul>
            )}
          </div>

          <div className="wordle-hint-bar">
            <div className="wordle-hint-actions">
              {silhouetteRemaining > 0 ? (
                <span className="wordle-hint-locked type-label tabular-nums-strict">
                  {copy.hints.silhouetteLocked.replace(
                    '{remaining}',
                    String(silhouetteRemaining)
                  )}
                </span>
              ) : (
                <button
                  type="button"
                  aria-expanded={silhouetteOpen}
                  onClick={handleToggleSilhouette}
                  className="btn-surface type-label focus-ring wordle-hint-btn"
                >
                  {silhouetteOpen
                    ? copy.hints.hideSilhouette
                    : copy.hints.showSilhouette}
                </button>
              )}

              {nameClueRemaining > 0 ? (
                <span className="wordle-hint-locked type-label tabular-nums-strict">
                  {copy.hints.nameClueLocked.replace(
                    '{remaining}',
                    String(nameClueRemaining)
                  )}
                </span>
              ) : (
                <button
                  type="button"
                  aria-expanded={nameClueOpen}
                  onClick={handleToggleNameClue}
                  className="btn-surface type-label focus-ring wordle-hint-btn"
                >
                  {nameClueOpen
                    ? copy.hints.hideNameClue
                    : copy.hints.showNameClue}
                </button>
              )}
            </div>

            <div className="wordle-hint-right">
              <span className="keyboard-hint type-label keyboard-only">
                {copy.keyboardHint}
              </span>
              {canGiveUp && (
                <button
                  type="button"
                  onClick={handleGiveUpClick}
                  className={`btn-text-link type-label focus-ring ${
                    confirmGiveUp ? 'wordle-giveup-confirm' : ''
                  }`}
                >
                  {confirmGiveUp ? copy.giveUpConfirm : acCopy.giveUp}
                </button>
              )}
            </div>
          </div>

          {(silhouetteOpen || nameClueOpen) && (
            <div className="wordle-hint-reveal">
              {silhouetteOpen && (
                <EchoArtwork
                  key={`hint-${target.id}`}
                  src={target.image}
                  alt={copy.hints.silhouetteAlt}
                  loadingLabel={shared.loadingImage}
                  errorLabel={shared.imageError}
                  retryLabel={shared.retry}
                  draggable={false}
                  className="wordle-silhouette-frame"
                  imgClassName="wordle-silhouette-img"
                />
              )}

              {nameClueOpen && (
                <p className="wordle-name-clue wordle-name-clue-mask">
                  {nameClue.masked}
                </p>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="wordle-result-panel">
          <EchoArtwork
            key={`result-${target.id}`}
            src={target.image}
            alt={targetName}
            loadingLabel={shared.loadingImage}
            errorLabel={shared.imageError}
            retryLabel={shared.retry}
            className="wordle-result-frame"
          />

          <div className="wordle-result-body">
            <div className="wordle-result-heading-group">
              <h3 className="type-title wordle-result-outcome">
                {resultOutcomeTitle}
              </h3>
              <p className="type-title wordle-result-echo-name">{targetName}</p>
              <p className="wordle-result-meta type-label">
                {shared.cost} {target.cost} · {target.class} ·{' '}
                {formatEchoAttributes(target)} · {target.region} · {target.version}
              </p>
            </div>

            <p className="wordle-result-stats type-label tabular-nums-strict">
              <span className="quiz-stat-streak">
                {shared.streak}{' '}
                <span className="quiz-stat-num">{displayedStreak}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {shared.best}{' '}
                <span className="quiz-stat-num">{storage.bestStreak}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {copy.played}{' '}
                <span className="quiz-stat-num">{storage.gamesPlayed}</span>
              </span>
            </p>

            <div className="wordle-result-actions">
              <button
                type="button"
                onClick={handleCopyResult}
                className="btn-primary type-title focus-ring"
              >
                {copyStatus === 'copied'
                  ? copy.result.copied
                  : copyStatus === 'failed'
                    ? copy.result.copyFailed
                    : copy.result.copyResult}
              </button>

              <p className="wordle-countdown type-label tabular-nums-strict">
                {copy.result.nextEchoIn.replace('{time}', countdownText)}
              </p>
            </div>
          </div>
        </div>
      )}

      {guessRows.length === 0 ? (
        <div className="wordle-empty-state">
          <p className="wordle-empty-text type-label">{copy.emptyPrompt}</p>
        </div>
      ) : (
        <div
          className={`wordle-board ${colorblindMode ? 'is-colorblind' : ''}`}
          role="table"
          aria-label={t.modes.wordle.title}
        >
          <div className="wordle-header-row" role="row">
            <span role="columnheader" className="type-label">
              {copy.columns.echo}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.cost}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.class}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.attribute}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.sonata}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.region}
            </span>
            <span role="columnheader" className="type-label">
              {copy.columns.version}
            </span>
          </div>

          <div className="wordle-rows" role="rowgroup">
            {guessRows.map(({ guess, guessNum, comparison }) => {
              const guessName = getLocalizedText(guess.name, locale);
              const guessAttributes = getEchoAttributes(guess);
              const attributeText = formatEchoAttributes(guess);
              const guessSonatas = guess.sonataSets
                .map((id) => sonataById.get(id))
                .filter((s): s is NonNullable<typeof s> => Boolean(s));
              const sonataNamesText = guessSonatas
                .map((s) => getLocalizedText(s.name, locale))
                .join(', ');

              return (
                <div
                  key={guess.id}
                  role="row"
                  className="wordle-row"
                >
                  <div role="cell" className="wordle-cell-echo">
                    <img
                      src={guess.image}
                      alt=""
                      width={40}
                      height={40}
                      loading="lazy"
                      className="wordle-echo-thumb"
                    />
                    <span className="wordle-echo-name">{guessName}</span>
                    <span className="wordle-guess-num type-label tabular-nums-strict">
                      #{guessNum}
                    </span>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.cost,
                      String(guess.cost),
                      comparison.cost
                    )}
                    className={`wordle-cell wordle-cell-cost ${getCellStateClass(
                      comparison.cost
                    )}`}
                  >
                    <span className="wordle-cell-label type-label">
                      {copy.columns.cost}
                    </span>
                    <div className="wordle-cell-content">
                      <span className="wordle-value-anchor">
                        <span className="wordle-cell-num tabular-nums-strict">
                          {guess.cost}
                        </span>
                        {shouldShowSymbol(comparison.cost) && (
                          <span
                            aria-hidden="true"
                            className={`wordle-cell-symbol ${getSymbolClass(
                              comparison.cost
                            )}`}
                          >
                            {CELL_SYMBOL[comparison.cost]}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.class,
                      guess.class,
                      comparison.class
                    )}
                    className={`wordle-cell wordle-cell-class ${getCellStateClass(
                      comparison.class
                    )}`}
                  >
                    <span className="wordle-cell-label type-label">
                      {copy.columns.class}
                    </span>
                    <div className="wordle-cell-content">
                      <span className="wordle-cell-text type-label">
                        {guess.class}
                      </span>
                      {shouldShowSymbol(comparison.class) && (
                        <span
                          aria-hidden="true"
                          className={`wordle-cell-symbol ${getSymbolClass(
                            comparison.class
                          )}`}
                        >
                          {CELL_SYMBOL[comparison.class]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.attribute,
                      attributeText,
                      comparison.attributes
                    )}
                    className={`wordle-cell wordle-cell-attribute ${getCellStateClass(
                      comparison.attributes
                    )}`}
                  >
                    <span className="wordle-cell-label type-label">
                      {copy.columns.attribute}
                    </span>
                    <div className="wordle-cell-content">
                      <span className="wordle-attr-list">
                        {guessAttributes.map((attr) => (
                          <span key={attr} className="wordle-attr-item type-label">
                            <AttributeIcon
                              attribute={attr}
                              className="wordle-attr-icon"
                            />
                            <span className="wordle-attr-name">{attr}</span>
                          </span>
                        ))}
                      </span>
                      {shouldShowSymbol(comparison.attributes) && (
                        <span
                          aria-hidden="true"
                          className={`wordle-cell-symbol ${getSymbolClass(
                            comparison.attributes
                          )}`}
                        >
                          {CELL_SYMBOL[comparison.attributes]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.sonata,
                      sonataNamesText,
                      comparison.sonataSets
                    )}
                    className={`wordle-cell wordle-cell-sonata ${getCellStateClass(
                      comparison.sonataSets
                    )}`}
                  >
                    <div className="wordle-sonata-top">
                      <span className="wordle-cell-label type-label">
                        {copy.columns.sonata}
                      </span>
                      {shouldShowSymbol(comparison.sonataSets) && (
                        <span
                          aria-hidden="true"
                          className={`wordle-cell-symbol ${getSymbolClass(
                            comparison.sonataSets
                          )}`}
                        >
                          {CELL_SYMBOL[comparison.sonataSets]}
                        </span>
                      )}
                    </div>
                    <div className="wordle-sonata-list">
                      {guessSonatas.map((s) => (
                        <span key={s.id} className="wordle-sonata-item type-label">
                          <img
                            src={s.icon}
                            alt=""
                            width={20}
                            height={20}
                            loading="lazy"
                            className="wordle-sonata-icon"
                          />
                          <span className="wordle-sonata-name">
                            {getLocalizedText(s.name, locale)}
                          </span>
                        </span>
                      ))}
                    </div>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.region,
                      guess.region,
                      comparison.region
                    )}
                    className={`wordle-cell wordle-cell-region ${getCellStateClass(
                      comparison.region
                    )}`}
                  >
                    <span className="wordle-cell-label type-label">
                      {copy.columns.region}
                    </span>
                    <div className="wordle-cell-content">
                      <span className="wordle-cell-text type-label">
                        {guess.region}
                      </span>
                      {shouldShowSymbol(comparison.region) && (
                        <span
                          aria-hidden="true"
                          className={`wordle-cell-symbol ${getSymbolClass(
                            comparison.region
                          )}`}
                        >
                          {CELL_SYMBOL[comparison.region]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    role="cell"
                    aria-label={formatCellAria(
                      copy.columns.version,
                      guess.version,
                      comparison.version
                    )}
                    className={`wordle-cell wordle-cell-version ${getCellStateClass(
                      comparison.version
                    )}`}
                  >
                    <span className="wordle-cell-label type-label">
                      {copy.columns.version}
                    </span>
                    <div className="wordle-cell-content">
                      <span className="wordle-value-anchor">
                        <span className="wordle-cell-num tabular-nums-strict">
                          {guess.version}
                        </span>
                        {shouldShowSymbol(comparison.version) && (
                          <span
                            aria-hidden="true"
                            className={`wordle-cell-symbol ${getSymbolClass(
                              comparison.version
                            )}`}
                          >
                            {CELL_SYMBOL[comparison.version]}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
