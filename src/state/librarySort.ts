import { useCallback, useEffect, useState } from 'react';

import { LIBRARY_SORTS, type LibrarySort } from '../lib/library';
import { readJson, writeJson } from '../lib/storage/kv';

const KEY = 'dread.librarySort';

export function useLibrarySort(): [LibrarySort, (sort: LibrarySort) => void] {
  const [sort, setSort] = useState<LibrarySort>('recent');

  useEffect(() => {
    let active = true;
    void readJson<LibrarySort>(KEY, 'recent').then((stored) => {
      if (active && LIBRARY_SORTS.some((option) => option.value === stored)) setSort(stored);
    });
    return () => {
      active = false;
    };
  }, []);

  const choose = useCallback((next: LibrarySort) => {
    setSort(next);
    void writeJson(KEY, next);
  }, []);

  return [sort, choose];
}
