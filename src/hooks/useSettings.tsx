import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, type DetectionSettings } from '@/types';
import { getSettings, saveSettings } from '@/lib/db';

interface SettingsContextValue {
  settings: DetectionSettings;
  update: (partial: Partial<DetectionSettings>) => void;
  reset: () => void;
  loaded: boolean;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  update: () => {},
  reset: () => {},
  loaded: false,
});

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<DetectionSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    getSettings()
      .then((saved) => {
        if (saved) setSettings({ ...DEFAULT_SETTINGS, ...saved });
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, []);

  const update = (partial: Partial<DetectionSettings>) => {
    const next = { ...settings, ...partial };
    setSettings(next);
    saveSettings(next).catch(() => {});
  };

  const reset = () => {
    setSettings(DEFAULT_SETTINGS);
    saveSettings(DEFAULT_SETTINGS).catch(() => {});
  };

  return (
    <SettingsContext.Provider value={{ settings, update, reset, loaded }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  return useContext(SettingsContext);
}
