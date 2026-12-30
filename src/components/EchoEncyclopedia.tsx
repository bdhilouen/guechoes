import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EchoArtwork } from './EchoArtwork';
import { SearchIcon } from './SearchIcon';
import { dictionaries, getLocalizedText } from '../i18n';
import {
  compareVersions,
  ECHO_ATTRIBUTES,
  ECHO_CLASSES,
  echoById,
  echoes,
  echoesBySonata,
  echoRegions,
  echoVersions,
  formatEchoAttributes,
  getEchoAttributes,
  nightmareVariantsByBaseId,
  sonataById,
  sonataSets,
} from '../lib/echo-data';
import { createEchoSearchIndex, normalizeQuery } from '../lib/quiz-search';
import { getEncyclopediaPath, type EncyclopediaTab } from '../lib/router';
import type { EchoAttribute, EchoClass, EchoItem, Locale } from '../types/echo';

interface EchoEncyclopediaProps {
  locale: Locale;
  routeTab: EncyclopediaTab;
  routeEchoId: string | null;
  routeSonataFilter: string | null;
  onNavigate: (url: string, replace?: boolean) => void;
  onBack: () => void;
}

type VariantFilter = 'all' | 'regular' | 'nightmare' | 'phantom';
type SortKey =
  | 'name-asc'
  | 'name-desc'
  | 'version-desc'
  | 'version-asc'
  | 'cost-asc'
  | 'cost-desc';

const COST_OPTIONS: Array<1 | 3 | 4> = [1, 3, 4];

export default function EchoEncyclopedia({
  locale,
  routeTab,
  routeEchoId,
  routeSonataFilter,
  onNavigate,
  onBack,
}: EchoEncyclopediaProps) {
  const t = dictionaries[locale];
  const copy = t.encyclopedia;
  const shared = t.mc;

  const tab: EncyclopediaTab = routeTab;
  const selectedEchoId: string | null = routeEchoId;
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [query, setQuery] = useState('');
  const [costFilter, setCostFilter] = useState<'all' | '1' | '3' | '4'>('all');
  const [classFilter, setClassFilter] = useState<'all' | EchoClass>('all');
  const [attributeFilter, setAttributeFilter] = useState<'all' | EchoAttribute>('all');
  const [regionFilter, setRegionFilter] = useState<string>('all');
  const [sonataFilter, setSonataFilter] = useState<string>(
    routeSonataFilter ?? 'all'
  );
  const [versionFilter, setVersionFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<VariantFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('name-asc');

  const [sonataQuery, setSonataQuery] = useState('');
  const [activePhantomId, setActivePhantomId] = useState<string | null>(null);
  const savedScrollYRef = useRef(0);

  // Sync Sonata filter when URL query (?sonata=...) changes via navigation or browser Back/Forward
  useEffect(() => {
    setSonataFilter(routeSonataFilter ?? 'all');
  }, [routeSonataFilter]);

  // Reset active Phantom preview whenever switching to a different Echo
  useEffect(() => {
    setActivePhantomId(null);
  }, [selectedEchoId]);

  const searchIndex = useMemo(
    () => createEchoSearchIndex(echoes, locale),
    [locale]
  );

  const sortedSonataOptions = useMemo(
    () =>
      [...sonataSets].sort((a, b) =>
        getLocalizedText(a.name, locale).localeCompare(
          getLocalizedText(b.name, locale)
        )
      ),
    [locale]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (costFilter !== 'all') count++;
    if (classFilter !== 'all') count++;
    if (attributeFilter !== 'all') count++;
    if (regionFilter !== 'all') count++;
    if (sonataFilter !== 'all') count++;
    if (versionFilter !== 'all') count++;
    if (typeFilter !== 'all') count++;
    return count;
  }, [
    classFilter,
    costFilter,
    attributeFilter,
    regionFilter,
    sonataFilter,
    typeFilter,
    versionFilter,
  ]);

  const hasAnyFilterOrQuery = activeFilterCount > 0 || query.trim().length > 0;

  const filteredEchoes = useMemo(() => {
    const trimmed = query.trim();
    let baseList: EchoItem[];
    if (!trimmed) {
      baseList = echoes;
    } else {
      const norm = normalizeQuery(trimmed);
      if (norm === 'phantom') {
        baseList = echoes.filter((e) => Boolean(e.phantoms?.length));
      } else if (norm.startsWith('phantom ')) {
        const rest = trimmed.replace(/^phantom:?\s*/i, '').trim();
        const phantomPool = echoes.filter((e) => Boolean(e.phantoms?.length));
        if (!rest) {
          baseList = phantomPool;
        } else {
          const hits = searchIndex.search(rest, echoes.length);
          const phantomIds = new Set(phantomPool.map((e) => e.id));
          baseList = hits.filter((e) => phantomIds.has(e.id));
        }
      } else {
        baseList = searchIndex.search(trimmed, echoes.length);
      }
    }

    const result = baseList.filter((echo) => {
      if (costFilter !== 'all' && String(echo.cost) !== costFilter) return false;
      if (classFilter !== 'all' && echo.class !== classFilter) return false;
      if (
        attributeFilter !== 'all' &&
        !getEchoAttributes(echo).includes(attributeFilter)
      ) {
        return false;
      }
      if (regionFilter !== 'all' && echo.region !== regionFilter) return false;
      if (sonataFilter !== 'all' && !echo.sonataSets.includes(sonataFilter)) {
        return false;
      }
      if (versionFilter !== 'all' && echo.version !== versionFilter) return false;
      if (typeFilter === 'regular' && echo.isNightmare) return false;
      if (typeFilter === 'nightmare' && !echo.isNightmare) return false;
      if (typeFilter === 'phantom' && !echo.phantoms?.length) return false;
      return true;
    });

    // When searching with no explicit non-default sort, keep Fuse relevance order?
    // Sorting explicitly keeps browsing deterministic across every sort choice.
    const sorted = [...result];
    sorted.sort((a, b) => {
      const nameA = getLocalizedText(a.name, locale);
      const nameB = getLocalizedText(b.name, locale);
      switch (sortBy) {
        case 'name-desc':
          return nameB.localeCompare(nameA);
        case 'version-desc':
          return compareVersions(b.version, a.version) || nameA.localeCompare(nameB);
        case 'version-asc':
          return compareVersions(a.version, b.version) || nameA.localeCompare(nameB);
        case 'cost-asc':
          return a.cost - b.cost || nameA.localeCompare(nameB);
        case 'cost-desc':
          return b.cost - a.cost || nameA.localeCompare(nameB);
        case 'name-asc':
        default:
          return nameA.localeCompare(nameB);
      }
    });
    return sorted;
  }, [
    classFilter,
    costFilter,
    attributeFilter,
    locale,
    query,
    regionFilter,
    searchIndex,
    sonataFilter,
    sortBy,
    typeFilter,
    versionFilter,
  ]);

  const filteredSonatas = useMemo(() => {
    const norm = normalizeQuery(sonataQuery);
    const list = sortedSonataOptions.filter((s) => {
      if (!norm) return true;
      const nameNorm = normalizeQuery(getLocalizedText(s.name, locale));
      const pieceText = s.pieceBonus ? `${s.pieceBonus}pc ${s.pieceBonus}-pc` : '';
      return (
        nameNorm.includes(norm) ||
        normalizeQuery(s.version).includes(norm) ||
        pieceText.includes(norm)
      );
    });
    return list;
  }, [locale, sonataQuery, sortedSonataOptions]);

  const resetFilters = () => {
    setQuery('');
    setCostFilter('all');
    setClassFilter('all');
    setAttributeFilter('all');
    setRegionFilter('all');
    setSonataFilter('all');
    setVersionFilter('all');
    setTypeFilter('all');
    setSortBy('name-asc');
    if (routeSonataFilter) {
      onNavigate('/encyclopedia', true);
    }
  };

  const openEchoDetail = (echoId: string, options?: { replace?: boolean }) => {
    if (!options?.replace) {
      savedScrollYRef.current = window.scrollY;
    }
    onNavigate(getEncyclopediaPath({ echoId }), Boolean(options?.replace));
  };

  const closeEchoDetail = useCallback(() => {
    onNavigate(
      getEncyclopediaPath({
        tab: 'echoes',
        sonataFilter: routeSonataFilter,
      })
    );
    const y = savedScrollYRef.current;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: y });
    });
  }, [onNavigate, routeSonataFilter]);

  const jumpToSonataFilter = (sonataId: string) => {
    setQuery('');
    setCostFilter('all');
    setClassFilter('all');
    setAttributeFilter('all');
    setRegionFilter('all');
    setVersionFilter('all');
    setTypeFilter('all');
    setSonataFilter(sonataId);
    onNavigate(getEncyclopediaPath({ tab: 'echoes', sonataFilter: sonataId }));
  };

  // Escape closes the detail view back to the grid
  useEffect(() => {
    if (!selectedEchoId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeEchoDetail();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeEchoDetail, selectedEchoId]);

  const selectedEcho: EchoItem | null = selectedEchoId
    ? (echoById.get(selectedEchoId) ?? null)
    : null;

  if (selectedEcho) {
    const detailName = getLocalizedText(selectedEcho.name, locale);
    const detailSonatas = selectedEcho.sonataSets
      .map((id) => sonataById.get(id))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    const baseEcho = selectedEcho.variantOf
      ? echoById.get(selectedEcho.variantOf) ?? null
      : null;
    const nightmareVariants = nightmareVariantsByBaseId.get(selectedEcho.id) ?? [];
    const phantomVariants = selectedEcho.phantoms ?? [];
    const activePhantom = activePhantomId
      ? (phantomVariants.find((p) => p.id === activePhantomId) ?? null)
      : null;
    const displayedImage = activePhantom ? activePhantom.image : selectedEcho.image;
    const displayedTitle = activePhantom
      ? getLocalizedText(activePhantom.name, locale)
      : detailName;
    const skillDescription = selectedEcho.skill
      ? getLocalizedText(selectedEcho.skill.description, locale)
      : '';
    const skillParagraphs = skillDescription
      ? skillDescription.split(/\n+/).filter(Boolean)
      : [];

    const currentIdx = filteredEchoes.findIndex((e) => e.id === selectedEcho.id);
    const prevEcho =
      currentIdx > 0
        ? filteredEchoes[currentIdx - 1]
        : null;
    const nextEcho =
      currentIdx >= 0 && currentIdx < filteredEchoes.length - 1
        ? filteredEchoes[currentIdx + 1]
        : null;

    return (
      <section aria-label={detailName} className="quiz-page enc-page">
        <div className="quiz-top-nav enc-detail-top-nav">
          <button
            type="button"
            onClick={closeEchoDetail}
            className="btn-text-link enc-nowrap-btn type-label focus-ring"
          >
            <span aria-hidden="true">←</span>
            <span>{copy.backToList}</span>
          </button>

          {(prevEcho || nextEcho) && (
            <div className="enc-detail-pager">
              <button
                type="button"
                disabled={!prevEcho}
                onClick={() =>
                  prevEcho && openEchoDetail(prevEcho.id, { replace: true })
                }
                className="btn-surface enc-pager-btn type-label focus-ring"
              >
                <span aria-hidden="true">←</span>
                <span>{copy.previous}</span>
              </button>
              <button
                type="button"
                disabled={!nextEcho}
                onClick={() =>
                  nextEcho && openEchoDetail(nextEcho.id, { replace: true })
                }
                className="btn-surface enc-pager-btn type-label focus-ring"
              >
                <span>{copy.next}</span>
                <span aria-hidden="true">→</span>
              </button>
            </div>
          )}
        </div>

        <div className="enc-detail-layout">
          <div className="enc-detail-media">
            <EchoArtwork
              key={`${selectedEcho.id}-${activePhantom?.id ?? 'regular'}`}
              src={displayedImage}
              alt={displayedTitle}
              loadingLabel={shared.loadingImage}
              errorLabel={shared.imageError}
              retryLabel={shared.retry}
              className="enc-detail-frame"
            />

            {phantomVariants.length > 0 && (
              <div
                role="group"
                aria-label={copy.appearanceLabel}
                className="lang-switcher enc-appearance-toggle"
              >
                <button
                  type="button"
                  aria-pressed={!activePhantom}
                  onClick={() => setActivePhantomId(null)}
                  className="lang-btn type-label focus-ring"
                >
                  {copy.appearanceRegular}
                </button>
                {phantomVariants.map((phantom, idx) => (
                  <button
                    key={phantom.id}
                    type="button"
                    aria-pressed={activePhantom?.id === phantom.id}
                    onClick={() => setActivePhantomId(phantom.id)}
                    className="lang-btn type-label focus-ring"
                  >
                    {phantomVariants.length > 1
                      ? `${copy.appearancePhantom} ${idx + 1}`
                      : copy.appearancePhantom}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="enc-detail-body">
            <div className="enc-detail-header">
              <h1 className="enc-detail-title type-display">{displayedTitle}</h1>
              <p className="enc-detail-type type-label">
                {activePhantom
                  ? copy.phantomVariant
                  : selectedEcho.isNightmare
                    ? copy.nightmareLabel
                    : copy.regularLabel}
              </p>
            </div>

            <div className="enc-spec-section">
              <h2 className="enc-section-heading type-title">
                {copy.specHeading}
              </h2>
              <dl className="enc-spec-list">
                <div className="enc-spec-row">
                  <dt className="enc-spec-term type-label">{copy.filterCost}</dt>
                  <dd className="enc-spec-val type-title tabular-nums-strict">
                    {selectedEcho.cost}
                  </dd>
                </div>
                <div className="enc-spec-row">
                  <dt className="enc-spec-term type-label">{copy.filterClass}</dt>
                  <dd className="enc-spec-val type-body">{selectedEcho.class}</dd>
                </div>
                <div className="enc-spec-row">
                  <dt className="enc-spec-term type-label">
                    {copy.filterAttribute}
                  </dt>
                  <dd className="enc-spec-val type-body">
                    {formatEchoAttributes(selectedEcho)}
                  </dd>
                </div>
                <div className="enc-spec-row">
                  <dt className="enc-spec-term type-label">
                    {copy.filterRegion}
                  </dt>
                  <dd className="enc-spec-val type-body">{selectedEcho.region}</dd>
                </div>
                <div className="enc-spec-row">
                  <dt className="enc-spec-term type-label">
                    {copy.filterVersion}
                  </dt>
                  <dd className="enc-spec-val type-title tabular-nums-strict">
                    {selectedEcho.version}
                  </dd>
                </div>
              </dl>
            </div>

            {selectedEcho.skill && skillParagraphs.length > 0 && (
              <div className="enc-spec-section">
                <h2 className="enc-section-heading type-title">
                  {copy.skillHeading}
                </h2>
                <div className="enc-skill-card">
                  {selectedEcho.skill.icon && (
                    <img
                      src={selectedEcho.skill.icon}
                      alt=""
                      width={48}
                      height={48}
                      className="enc-skill-icon"
                    />
                  )}
                  <div className="enc-skill-body">
                    {skillParagraphs.map((paragraph, idx) => (
                      <p key={idx} className="enc-skill-desc type-body">
                        {paragraph}
                      </p>
                    ))}
                    {selectedEcho.skill.cooldown > 0 && (
                      <p className="enc-skill-cd type-label tabular-nums-strict">
                        {copy.cooldownLabel.replace(
                          '{seconds}',
                          String(selectedEcho.skill.cooldown)
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}

            <div className="enc-spec-section">
              <div className="enc-sonata-section-head">
                <h2 className="enc-section-heading type-title">
                  {copy.sonataHeading.replace(
                    '{count}',
                    String(detailSonatas.length)
                  )}
                </h2>
                <p className="enc-sonata-hint type-label">{copy.sonataHint}</p>
              </div>
              <div className="enc-detail-sonatas">
                {detailSonatas.map((s) => {
                  const echoCount = echoesBySonata.get(s.id)?.length ?? 0;
                  const countText =
                    echoCount === 1
                      ? copy.echoCountSingle
                      : copy.echoCountPlural.replace('{count}', String(echoCount));
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => jumpToSonataFilter(s.id)}
                      className="enc-detail-sonata-row focus-ring"
                    >
                      <img
                        src={s.icon}
                        alt=""
                        width={28}
                        height={28}
                        className="enc-sonata-icon"
                      />
                      <span className="enc-detail-sonata-info">
                        <span className="enc-detail-sonata-name type-body">
                          {getLocalizedText(s.name, locale)}
                        </span>
                        <span className="enc-detail-sonata-meta type-label tabular-nums-strict">
                          {s.pieceBonus
                            ? copy.pieceBonus.replace(
                                '{count}',
                                String(s.pieceBonus)
                              )
                            : ''}
                          {s.pieceBonus && s.version ? ' · ' : ''}
                          {s.version ? `v${s.version}` : ''}
                          {' · '}
                          {countText}
                        </span>
                      </span>
                      <span aria-hidden="true" className="enc-row-arrow type-label">
                        →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {(baseEcho ||
              nightmareVariants.length > 0 ||
              phantomVariants.length > 0) && (
              <div className="enc-spec-section">
                <h2 className="enc-section-heading type-title">
                  {copy.relatedHeading}
                </h2>
                <div className="enc-related-list">
                  {baseEcho && (
                    <button
                      type="button"
                      onClick={() => openEchoDetail(baseEcho.id)}
                      className="enc-related-row focus-ring"
                    >
                      <img
                        src={baseEcho.image}
                        alt=""
                        width={40}
                        height={40}
                        className="enc-related-thumb"
                      />
                      <span className="enc-detail-sonata-info">
                        <span className="enc-detail-sonata-name type-title">
                          {getLocalizedText(baseEcho.name, locale)}
                        </span>
                        <span className="enc-detail-sonata-meta type-label">
                          {copy.baseEcho} · {formatEchoAttributes(baseEcho)} · v
                          {baseEcho.version}
                        </span>
                      </span>
                      <span aria-hidden="true" className="enc-row-arrow type-label">
                        →
                      </span>
                    </button>
                  )}

                  {nightmareVariants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => openEchoDetail(variant.id)}
                      className="enc-related-row focus-ring"
                    >
                      <img
                        src={variant.image}
                        alt=""
                        width={40}
                        height={40}
                        className="enc-related-thumb"
                      />
                      <span className="enc-detail-sonata-info">
                        <span className="enc-detail-sonata-name type-title">
                          {getLocalizedText(variant.name, locale)}
                        </span>
                        <span className="enc-detail-sonata-meta type-label">
                          {copy.nightmareVariant} · {formatEchoAttributes(variant)}{' '}
                          · v{variant.version}
                        </span>
                      </span>
                      <span aria-hidden="true" className="enc-row-arrow type-label">
                        →
                      </span>
                    </button>
                  ))}

                  {phantomVariants.map((phantom) => {
                    const isViewing = activePhantom?.id === phantom.id;
                    return (
                      <button
                        key={phantom.id}
                        type="button"
                        aria-pressed={isViewing}
                        onClick={() => {
                          setActivePhantomId(isViewing ? null : phantom.id);
                          if (!isViewing && window.innerWidth < 900) {
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }
                        }}
                        className={`enc-related-row focus-ring ${isViewing ? 'is-active' : ''}`}
                      >
                        <img
                          src={phantom.image}
                          alt=""
                          width={40}
                          height={40}
                          className="enc-related-thumb"
                        />
                        <span className="enc-detail-sonata-info">
                          <span className="enc-detail-sonata-name type-title">
                            {getLocalizedText(phantom.name, locale)}
                          </span>
                          <span className="enc-detail-sonata-meta type-label">
                            {copy.phantomVariant}
                          </span>
                        </span>
                        <span
                          className={`enc-row-arrow type-label ${isViewing ? 'is-active' : ''}`}
                        >
                          {isViewing ? copy.viewingAppearance : '⇄'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={copy.title} className="quiz-page enc-page">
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
          role="tablist"
          aria-label={copy.tabsLabel}
          className="lang-switcher"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'echoes'}
            onClick={() => onNavigate(getEncyclopediaPath({ tab: 'echoes' }))}
            className={`lang-btn enc-tab-btn type-label focus-ring tabular-nums-strict ${tab === 'echoes' ? 'is-active' : ''}`}
          >
            {copy.tabEchoes.replace('{count}', String(echoes.length))}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'sonatas'}
            onClick={() => onNavigate(getEncyclopediaPath({ tab: 'sonatas' }))}
            className={`lang-btn enc-tab-btn type-label focus-ring tabular-nums-strict ${tab === 'sonatas' ? 'is-active' : ''}`}
          >
            {copy.tabSonatas.replace('{count}', String(sonataSets.length))}
          </button>
        </div>
      </div>

      <h1 className="enc-title type-display">{copy.title}</h1>

      {tab === 'echoes' ? (
        <>
          <div className="enc-toolbar">
            <div className="enc-search-row">
              <label htmlFor="enc-echo-search" className="sr-only">
                {copy.searchLabel}
              </label>
              <div className="enc-search-field">
                <SearchIcon className="ac-search-icon" />
                <input
                  id="enc-echo-search"
                  type="search"
                  value={query}
                  placeholder={copy.searchPlaceholder}
                  onChange={(event) => setQuery(event.target.value)}
                  className="enc-search-input type-body"
                />
              </div>
              {query.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="btn-surface enc-clear-btn type-label focus-ring"
                >
                  {copy.clear}
                </button>
              )}
              <button
                type="button"
                aria-expanded={filtersOpen}
                onClick={() => setFiltersOpen((prev) => !prev)}
                className={`btn-surface enc-filter-toggle type-label focus-ring tabular-nums-strict ${filtersOpen || activeFilterCount > 0 ? 'is-active' : ''}`}
              >
                {activeFilterCount > 0
                  ? copy.filtersActive.replace(
                      '{count}',
                      String(activeFilterCount)
                    )
                  : copy.filtersToggle}
              </button>
            </div>

            <div
              className={`enc-filters-grid ${filtersOpen ? 'is-open' : ''}`}
            >
              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterCost}
                </span>
                <select
                  value={costFilter}
                  onChange={(e) =>
                    setCostFilter(e.target.value as 'all' | '1' | '3' | '4')
                  }
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {COST_OPTIONS.map((c) => (
                    <option key={c} value={String(c)}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterClass}
                </span>
                <select
                  value={classFilter}
                  onChange={(e) =>
                    setClassFilter(e.target.value as 'all' | EchoClass)
                  }
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {ECHO_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterAttribute}
                </span>
                <select
                  value={attributeFilter}
                  onChange={(e) =>
                    setAttributeFilter(e.target.value as 'all' | EchoAttribute)
                  }
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {ECHO_ATTRIBUTES.map((attr) => (
                    <option key={attr} value={attr}>
                      {attr}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterRegion}
                </span>
                <select
                  value={regionFilter}
                  onChange={(e) => setRegionFilter(e.target.value)}
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {echoRegions.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterSonata}
                </span>
                <select
                  value={sonataFilter}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSonataFilter(next);
                    onNavigate(
                      getEncyclopediaPath({
                        tab: 'echoes',
                        sonataFilter: next === 'all' ? null : next,
                      }),
                      true
                    );
                  }}
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {sortedSonataOptions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {getLocalizedText(s.name, locale)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterVersion}
                </span>
                <select
                  value={versionFilter}
                  onChange={(e) => setVersionFilter(e.target.value)}
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  {echoVersions.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.filterType}
                </span>
                <select
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as VariantFilter)
                  }
                  className="enc-select type-label focus-ring"
                >
                  <option value="all">{copy.allOption}</option>
                  <option value="regular">{copy.typeRegular}</option>
                  <option value="nightmare">{copy.typeNightmare}</option>
                  <option value="phantom">{copy.typePhantom}</option>
                </select>
              </label>

              <label className="enc-field">
                <span className="enc-field-label type-label">
                  {copy.sortLabel}
                </span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortKey)}
                  className="enc-select type-label focus-ring"
                >
                  <option value="name-asc">{copy.sortNameAsc}</option>
                  <option value="name-desc">{copy.sortNameDesc}</option>
                  <option value="version-desc">{copy.sortVersionDesc}</option>
                  <option value="version-asc">{copy.sortVersionAsc}</option>
                  <option value="cost-asc">{copy.sortCostAsc}</option>
                  <option value="cost-desc">{copy.sortCostDesc}</option>
                </select>
              </label>
            </div>

            <div className="enc-summary-row">
              <p className="enc-count type-label tabular-nums-strict">
                {copy.showingEchoes
                  .replace('{shown}', String(filteredEchoes.length))
                  .replace('{total}', String(echoes.length))}
              </p>
              {hasAnyFilterOrQuery && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="btn-text-link enc-reset-btn type-label focus-ring"
                >
                  {copy.resetFilters}
                </button>
              )}
            </div>
          </div>

          {(() => {
            const activeSonata =
              sonataFilter !== 'all' ? (sonataById.get(sonataFilter) ?? null) : null;
            if (!activeSonata) return null;
            const totalInSet = echoesBySonata.get(activeSonata.id)?.length ?? 0;
            const totalInSetText =
              totalInSet === 1
                ? copy.echoCountSingle
                : copy.echoCountPlural.replace('{count}', String(totalInSet));
            return (
              <div className="enc-sonata-detail-card">
                <div className="enc-sonata-detail-head">
                  <img
                    src={activeSonata.icon}
                    alt=""
                    width={40}
                    height={40}
                    className="enc-sonata-detail-icon"
                  />
                  <div className="enc-detail-sonata-info">
                    <h2 className="enc-sonata-detail-name type-title">
                      {getLocalizedText(activeSonata.name, locale)}
                    </h2>
                    <p className="enc-detail-sonata-meta type-label tabular-nums-strict">
                      {activeSonata.pieceBonus
                        ? copy.pieceBonus.replace(
                            '{count}',
                            String(activeSonata.pieceBonus)
                          )
                        : ''}
                      {activeSonata.pieceBonus && activeSonata.version ? ' · ' : ''}
                      {activeSonata.version ? `v${activeSonata.version}` : ''}
                      {' · '}
                      {totalInSetText}
                    </p>
                  </div>
                </div>

                {activeSonata.effects && activeSonata.effects.length > 0 && (
                  <dl className="enc-sonata-effects">
                    {activeSonata.effects.map((effect) => (
                      <div key={effect.pieces} className="enc-sonata-effect-row">
                        <dt className="enc-sonata-piece-badge type-label tabular-nums-strict">
                          {copy.sonataPieceLabel.replace(
                            '{pieces}',
                            String(effect.pieces)
                          )}
                        </dt>
                        <dd className="enc-sonata-effect-desc type-body">
                          {getLocalizedText(effect.description, locale)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })()}

          {filteredEchoes.length > 0 ? (
            <div className="enc-echo-grid">
              {filteredEchoes.map((echo) => {
                const name = getLocalizedText(echo.name, locale);
                const sets = echo.sonataSets
                  .map((id) => sonataById.get(id))
                  .filter((s): s is NonNullable<typeof s> => Boolean(s));

                return (
                  <button
                    key={echo.id}
                    type="button"
                    onClick={() => openEchoDetail(echo.id)}
                    className="enc-echo-card focus-ring"
                  >
                    <div className="enc-card-media">
                      <img
                        src={echo.image}
                        alt={name}
                        width={160}
                        height={160}
                        loading="lazy"
                        className="enc-card-img"
                      />
                    </div>
                    <div className="enc-card-body">
                      <span className="enc-card-name type-title">{name}</span>
                      <div className="enc-card-footer">
                        <span className="enc-card-meta type-label tabular-nums-strict">
                          {copy.filterCost} {echo.cost} · {echo.class}
                        </span>
                        <div className="enc-card-sonatas">
                          {sets.map((s) => (
                            <img
                              key={s.id}
                              src={s.icon}
                              alt={getLocalizedText(s.name, locale)}
                              title={getLocalizedText(s.name, locale)}
                              width={18}
                              height={18}
                              loading="lazy"
                              className="enc-card-sonata-icon"
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="enc-empty type-body">{copy.noEchoMatches}</p>
          )}
        </>
      ) : (
        <>
          <div className="enc-toolbar">
            <div className="enc-search-row">
              <label htmlFor="enc-sonata-search" className="sr-only">
                {copy.sonataSearchLabel}
              </label>
              <div className="enc-search-field">
                <SearchIcon className="ac-search-icon" />
                <input
                  id="enc-sonata-search"
                  type="search"
                  value={sonataQuery}
                  placeholder={copy.sonataSearchPlaceholder}
                  onChange={(event) => setSonataQuery(event.target.value)}
                  className="enc-search-input type-body"
                />
              </div>
              {sonataQuery.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setSonataQuery('')}
                  className="btn-surface enc-clear-btn type-label focus-ring"
                >
                  {copy.clear}
                </button>
              )}
            </div>

            <div className="enc-summary-row">
              <p className="enc-count type-label tabular-nums-strict">
                {copy.showingSonatas
                  .replace('{shown}', String(filteredSonatas.length))
                  .replace('{total}', String(sonataSets.length))}
              </p>
            </div>
          </div>

          {filteredSonatas.length > 0 ? (
            <div className="enc-sonata-grid">
              {filteredSonatas.map((s) => {
                const count = echoesBySonata.get(s.id)?.length ?? 0;
                const countText =
                  count === 1
                    ? copy.echoCountSingle
                    : copy.echoCountPlural.replace('{count}', String(count));
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => jumpToSonataFilter(s.id)}
                    className="enc-sonata-card focus-ring"
                  >
                    <img
                      src={s.icon}
                      alt=""
                      width={32}
                      height={32}
                      loading="lazy"
                      className="enc-sonata-card-icon"
                    />
                    <span className="enc-detail-sonata-info">
                      <span className="enc-detail-sonata-name type-body">
                        {getLocalizedText(s.name, locale)}
                      </span>
                      <span className="enc-detail-sonata-meta type-label tabular-nums-strict">
                        {countText}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="enc-empty type-body">{copy.noSonataMatches}</p>
          )}
        </>
      )}
    </section>
  );
}
