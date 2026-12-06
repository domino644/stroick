import { useCallback, useEffect, useState } from 'react';

import {
  activatePreset as saveActivePreset,
  activateSound as saveActiveSound,
  getTuningCatalog,
  type TuningCatalog,
} from '@/data/tuning-repository';

export function useTuningPresets() {
  const [catalog, setCatalog] = useState<TuningCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let isMounted = true;

    getTuningCatalog()
      .then((result) => {
        if (isMounted) setCatalog(result);
      })
      .catch((cause: unknown) => {
        if (isMounted) setError(cause instanceof Error ? cause.message : String(cause));
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const activatePreset = useCallback(async (presetId: string) => {
    setIsSaving(true);
    setError(null);
    try {
      setCatalog(await saveActivePreset(presetId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setIsSaving(false);
    }
  }, []);

  const activateSound = useCallback(async (presetId: string, soundId: string) => {
    setIsSaving(true);
    setError(null);
    try {
      setCatalog(await saveActiveSound(presetId, soundId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setIsSaving(false);
    }
  }, []);

  return { catalog, error, isSaving, activatePreset, activateSound };
}
