import type { AppView, QuizModeId } from '../types/echo';

export type EncyclopediaTab = 'echoes' | 'sonatas';

export type ParsedRoute =
  | { view: null }
  | { view: QuizModeId }
  | {
      view: 'encyclopedia';
      tab: EncyclopediaTab;
      echoId: string | null;
      sonataFilter: string | null;
    };

export const MODE_PATHS: Record<QuizModeId, string> = {
  echodle: '/echodle',
  'multiple-choice': '/multiple-choice',
  autocomplete: '/guess-by-image',
  sonata: '/guess-sonata',
};

const PATH_TO_MODE = new Map<string, QuizModeId>(
  Object.entries(MODE_PATHS).map(([mode, path]) => [path, mode as QuizModeId])
);

function normalizePathname(raw: string): string {
  if (!raw) return '/';
  const cleaned = raw.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function getModePath(view: AppView | null): string {
  if (view === null) return '/';
  if (view === 'encyclopedia') return '/encyclopedia';
  return MODE_PATHS[view];
}

export function getEncyclopediaPath(options?: {
  tab?: EncyclopediaTab;
  echoId?: string | null;
  sonataFilter?: string | null;
}): string {
  if (options?.echoId) {
    return `/encyclopedia/${encodeURIComponent(options.echoId)}`;
  }
  if (options?.tab === 'sonatas') {
    return '/encyclopedia/sonata';
  }
  if (options?.sonataFilter) {
    return `/encyclopedia?sonata=${encodeURIComponent(options.sonataFilter)}`;
  }
  return '/encyclopedia';
}

export function parseRoute(pathname: string, search = ''): ParsedRoute {
  const path = normalizePathname(pathname);

  if (path === '/') {
    return { view: null };
  }

  const mode = PATH_TO_MODE.get(path);
  if (mode) {
    return { view: mode };
  }

  if (path === '/encyclopedia') {
    const params = new URLSearchParams(search);
    const sonataFilter = params.get('sonata') || null;
    return {
      view: 'encyclopedia',
      tab: 'echoes',
      echoId: null,
      sonataFilter,
    };
  }

  if (path === '/encyclopedia/sonata' || path === '/encyclopedia/sonatas') {
    return {
      view: 'encyclopedia',
      tab: 'sonatas',
      echoId: null,
      sonataFilter: null,
    };
  }

  if (path.startsWith('/encyclopedia/')) {
    const rest = path.slice('/encyclopedia/'.length);
    if (rest && !rest.includes('/')) {
      return {
        view: 'encyclopedia',
        tab: 'echoes',
        echoId: decodeURIComponent(rest),
        sonataFilter: null,
      };
    }
  }

  // Fallback unknown routes cleanly to Home
  return { view: null };
}

export function getCurrentRoute(): ParsedRoute {
  return parseRoute(window.location.pathname, window.location.search);
}

export function navigateTo(url: string, replace = false): void {
  const current = window.location.pathname + window.location.search;
  if (current === url) return;
  if (replace) {
    window.history.replaceState(null, '', url);
  } else {
    window.history.pushState(null, '', url);
  }
}
