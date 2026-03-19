import { useCallback, useEffect, useState } from "react";
import type { OfficeLayout } from "../office/types";

function storageKey(companyId: string): string {
  return `paperclip-office-layout-${companyId}`;
}

interface UseOfficePersistenceOptions {
  companyId: string;
  autoLayout: OfficeLayout | null;
}

interface UseOfficePersistenceResult {
  layout: OfficeLayout | null;
  save: (layout: OfficeLayout) => void;
  reset: () => void;
  hasSavedLayout: boolean;
}

function loadFromStorage(companyId: string): OfficeLayout | null {
  try {
    const raw = localStorage.getItem(storageKey(companyId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.version === 1 &&
      Array.isArray(parsed.tiles) &&
      Array.isArray(parsed.furniture)
    ) {
      return parsed as OfficeLayout;
    }
    return null;
  } catch {
    // Corrupted data -- fall back to auto layout
    return null;
  }
}

export function useOfficePersistence({
  companyId,
  autoLayout,
}: UseOfficePersistenceOptions): UseOfficePersistenceResult {
  // Seed initial state from localStorage (or fall back to autoLayout)
  const [layout, setLayout] = useState<OfficeLayout | null>(() => {
    return loadFromStorage(companyId) ?? autoLayout;
  });

  const [hasSavedLayout, setHasSavedLayout] = useState<boolean>(() => {
    return localStorage.getItem(storageKey(companyId)) !== null;
  });

  // When autoLayout arrives after initial render (async org data),
  // apply it if we have no saved layout and no current layout
  useEffect(() => {
    if (!hasSavedLayout && autoLayout && !layout) {
      setLayout(autoLayout);
    }
  }, [autoLayout, hasSavedLayout, layout]);

  const save = useCallback(
    (newLayout: OfficeLayout) => {
      try {
        localStorage.setItem(storageKey(companyId), JSON.stringify(newLayout));
        setLayout(newLayout);
        setHasSavedLayout(true);
      } catch {
        // localStorage full or unavailable -- silently fail
      }
    },
    [companyId],
  );

  const reset = useCallback(() => {
    localStorage.removeItem(storageKey(companyId));
    setLayout(autoLayout);
    setHasSavedLayout(false);
  }, [companyId, autoLayout]);

  return { layout, save, reset, hasSavedLayout };
}
