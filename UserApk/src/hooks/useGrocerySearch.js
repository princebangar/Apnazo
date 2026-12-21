import { useEffect, useState } from 'react';
import { searchGroceries, pointKey } from '../api/commerce';
import { useAsync } from './useAsync';

const DEBOUNCE_MS = 350;
const MIN_CHARS = 2;

/**
 * Products of every nearby store for the typed text, asked 350 ms after the last key and not at all under 2 letters.
 * Returns { rows, pending, error, retry }: `pending` stays true until the answer for the CURRENT text is here, so
 * "nothing found" is never shown too early.
 */
export function useGrocerySearch(query, point) {
  const term = String(query || '').trim().toLowerCase();
  const [asked, setAsked] = useState('');
  useEffect(() => {
    if (term.length < MIN_CHARS) {
      setAsked('');
      return undefined;
    }
    const timer = setTimeout(() => setAsked(term), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term]);
  const active = term.length >= MIN_CHARS && !!point;
  const current = active && asked === term;
  const found = useAsync(`qc:search:${asked}:${pointKey(point)}`, () => searchGroceries({ q: asked, point }), { enabled: current });
  return {
    rows: current ? found.data || [] : [],
    pending: active && (!current || (!found.data && !found.error)),
    error: current && !found.data ? found.error : '',
    retry: found.reload,
  };
}
