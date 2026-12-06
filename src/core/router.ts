// Deep-link SPA router supporting /lesson-slug, /home, /components, /sandbox, /reference, /settings, 404, and #section hashes

export type AppPage = 'home' | 'lesson' | 'components' | 'sandbox' | 'reference' | 'settings' | 'not-found';
export type SectionHash = 'overview' | 'parts' | 'circuit' | 'maths';

export interface ParsedRoute {
  page: AppPage;
  lessonSlug: string;
  section: SectionHash;
}

const VALID_SECTIONS: readonly SectionHash[] = ['overview', 'parts', 'circuit', 'maths'];

export function parseRoute(pathname: string, hash: string, knownLessonSlugs: readonly string[]): ParsedRoute {
  const cleanPath = pathname.replace(/^\/+|\/+$/g, '');
  const cleanHash = hash.replace(/^#/, '').toLowerCase() as SectionHash;
  const section: SectionHash = VALID_SECTIONS.includes(cleanHash) ? cleanHash : 'overview';
  const defaultSlug = knownLessonSlugs[0] ?? 'what-is-voltage';

  if (!cleanPath || cleanPath === 'index.html' || cleanPath === 'home') {
    return { page: 'home', lessonSlug: defaultSlug, section };
  }
  if (cleanPath === 'components') {
    return { page: 'components', lessonSlug: defaultSlug, section };
  }
  if (cleanPath === 'sandbox') {
    return { page: 'sandbox', lessonSlug: defaultSlug, section };
  }
  if (cleanPath === 'reference') {
    return { page: 'reference', lessonSlug: defaultSlug, section };
  }
  if (cleanPath === 'settings') {
    return { page: 'settings', lessonSlug: defaultSlug, section };
  }
  if (knownLessonSlugs.includes(cleanPath)) {
    return { page: 'lesson', lessonSlug: cleanPath, section };
  }
  return { page: 'not-found', lessonSlug: defaultSlug, section };
}

export function buildUrl(route: ParsedRoute): string {
  if (route.page === 'not-found') return '/404';
  const base = route.page === 'lesson' ? `/${route.lessonSlug}` : route.page === 'home' ? '/' : `/${route.page}`;
  return route.section !== 'overview' ? `${base}#${route.section}` : base;
}

export function pushRoute(route: ParsedRoute, replace = false): void {
  if (typeof window === 'undefined') return;
  const url = buildUrl(route);
  try {
    if (replace) {
      window.history.replaceState(route, '', url);
    } else {
      window.history.pushState(route, '', url);
    }
  } catch {
    window.location.hash = `#${route.section}`;
  }
}
