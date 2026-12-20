import { useCallback, useEffect, useState } from 'react';

const ALLOWED_VIEWS = new Set(['overview', 'log', 'quality']);

function readViewFromPathname() {
  const slug = (window.location.pathname || '/').replace(/^\/+|\/+$/g, '').toLowerCase();
  return ALLOWED_VIEWS.has(slug) ? slug : 'overview';
}

/**
 * Clean HTML5 History API route hook (no '#' hash fragments).
 */
export function usePathnameRoute() {
  const [view, setView] = useState(readViewFromPathname);

  useEffect(() => {
    const onPopState = () => setView(readViewFromPathname());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextView) => {
    const target = ALLOWED_VIEWS.has(nextView) ? nextView : 'overview';
    setView(target);
    const nextPath = target === 'overview' ? '/' : `/${target}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  return [view, navigate];
}
