import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { Building, Floor, Room } from '@/types';
import { DEFAULT_BUILDINGS } from '@/types';
import { getAllBuildings, saveAllBuildings, deleteBuilding } from '@/lib/db';

export type BuildingSelection = 'all' | string;

interface BuildingsContextValue {
  buildings: Building[];
  enabledBuildings: Building[];
  defaultBuilding: Building | null;
  selectedBuildingId: BuildingSelection;
  loaded: boolean;
  setSelectedBuildingId: (id: BuildingSelection) => void;
  addBuilding: (name: string, metadata?: Building['metadata']) => Promise<Building>;
  updateBuilding: (id: string, partial: Partial<Building>) => Promise<void>;
  renameBuilding: (id: string, name: string) => Promise<void>;
  removeBuilding: (id: string) => Promise<void>;
  toggleEnabled: (id: string) => Promise<void>;
  setDefault: (id: string) => Promise<void>;
  assignDataset: (buildingId: string, datasetId: string | null, datasetName: string | null) => Promise<void>;
  persist: (buildings: Building[]) => Promise<void>;
  validateSelection: (availableBuildingIds: string[]) => void;
  ensureBuildingsFromValues: (values: string[]) => Promise<void>;
  addFloor: (buildingId: string, name: string) => Promise<Floor | null>;
  renameFloor: (buildingId: string, floorId: string, name: string) => Promise<void>;
  deleteFloor: (buildingId: string, floorId: string) => Promise<void>;
  addRoom: (buildingId: string, floorId: string, room: Omit<Room, 'id' | 'createdAt'>) => Promise<Room | null>;
  updateRoom: (buildingId: string, floorId: string, roomId: string, partial: Partial<Room>) => Promise<void>;
  deleteRoom: (buildingId: string, floorId: string, roomId: string) => Promise<void>;
}

const BuildingsContext = createContext<BuildingsContextValue>({
  buildings: [],
  enabledBuildings: [],
  defaultBuilding: null,
  selectedBuildingId: 'all',
  loaded: false,
  setSelectedBuildingId: () => {},
  addBuilding: async () => ({} as Building),
  updateBuilding: async () => {},
  renameBuilding: async () => {},
  removeBuilding: async () => {},
  toggleEnabled: async () => {},
  setDefault: async () => {},
  assignDataset: async () => {},
  persist: async () => {},
  addFloor: async () => null,
  renameFloor: async () => {},
  deleteFloor: async () => {},
  addRoom: async () => null,
  updateRoom: async () => {},
  deleteRoom: async () => {},
  validateSelection: () => {},
  ensureBuildingsFromValues: async () => {},
});

const SELECTION_KEY = 'hvac-energyiq-selected-building';

const genId = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function BuildingsProvider({ children }: { children: ReactNode }) {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<BuildingSelection>('all');
  const [loaded, setLoaded] = useState(false);

  const persist = useCallback(async (next: Building[]) => {
    setBuildings(next);
    await saveAllBuildings(next).catch(() => {});
  }, []);

  useEffect(() => {
    getAllBuildings()
      .then((stored) => {
        if (stored.length === 0) {
          persist(DEFAULT_BUILDINGS);
        } else {
          setBuildings(stored);
        }
        setLoaded(true);
      })
      .catch(() => {
        setBuildings(DEFAULT_BUILDINGS);
        setLoaded(true);
      });

    try {
      const saved = sessionStorage.getItem(SELECTION_KEY);
      if (saved) setSelectedBuildingId(saved as BuildingSelection);
    } catch { /* ignore */ }
  }, [persist]);

  const handleSetSelected = useCallback((id: BuildingSelection) => {
    setSelectedBuildingId(id);
    try { sessionStorage.setItem(SELECTION_KEY, id); } catch { /* ignore */ }
  }, []);

  const addBuilding = useCallback(async (name: string, metadata?: Building['metadata']) => {
    const newBuilding: Building = {
      id: genId('building'),
      name,
      enabled: true,
      isDefault: false,
      datasetId: null,
      datasetName: null,
      floors: [],
      hvacUnits: [],
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
      metadata,
    };
    const next = [...buildings, newBuilding];
    await persist(next);
    return newBuilding;
  }, [buildings, persist]);

  const updateBuilding = useCallback(async (id: string, partial: Partial<Building>) => {
    const next = buildings.map((b) => (b.id === id ? { ...b, ...partial } : b));
    await persist(next);
  }, [buildings, persist]);

  const renameBuilding = useCallback(async (id: string, name: string) => {
    await updateBuilding(id, { name });
  }, [updateBuilding]);

  const removeBuilding = useCallback(async (id: string) => {
    const next = buildings.filter((b) => b.id !== id);
    await persist(next);
    await deleteBuilding(id).catch(() => {});
    if (selectedBuildingId === id) handleSetSelected('all');
  }, [buildings, persist, selectedBuildingId, handleSetSelected]);

  const toggleEnabled = useCallback(async (id: string) => {
    const next = buildings.map((b) => (b.id === id ? { ...b, enabled: !b.enabled } : b));
    await persist(next);
  }, [buildings, persist]);

  const setDefault = useCallback(async (id: string) => {
    const next = buildings.map((b) => ({ ...b, isDefault: b.id === id }));
    await persist(next);
  }, [buildings, persist]);

  const assignDataset = useCallback(async (buildingId: string, datasetId: string | null, datasetName: string | null) => {
    const next = buildings.map((b) => (b.id === buildingId ? { ...b, datasetId, datasetName } : b));
    await persist(next);
  }, [buildings, persist]);

  // ---- Selection validation & auto-derivation ----

  const validateSelection = useCallback((availableBuildingIds: string[]) => {
    if (selectedBuildingId === 'all') return;
    if (!availableBuildingIds.includes(selectedBuildingId)) {
      handleSetSelected('all');
    }
  }, [selectedBuildingId, handleSetSelected]);

  const ensureBuildingsFromValues = useCallback(async (values: string[]) => {
    const existing = new Map(buildings.map((b) => [b.name.toLowerCase(), b]));
    const toAdd: Building[] = [];
    for (const val of values) {
      if (val && !existing.has(val.toLowerCase())) {
        toAdd.push({
          id: genId('building'),
          name: val,
          enabled: true,
          isDefault: false,
          datasetId: null,
          datasetName: null,
          floors: [],
          hvacUnits: [],
          createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });
        existing.set(val.toLowerCase(), {} as Building);
      }
    }
    if (toAdd.length > 0) {
      await persist([...buildings, ...toAdd]);
    }
  }, [buildings, persist]);

  // ---- Floor CRUD ----

  const addFloor = useCallback(async (buildingId: string, name: string) => {
    const newFloor: Floor = {
      id: genId('floor'),
      name,
      rooms: [],
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    const next = buildings.map((b) =>
      b.id === buildingId ? { ...b, floors: [...b.floors, newFloor] } : b
    );
    await persist(next);
    return newFloor;
  }, [buildings, persist]);

  const renameFloor = useCallback(async (buildingId: string, floorId: string, name: string) => {
    const next = buildings.map((b) =>
      b.id === buildingId
        ? { ...b, floors: b.floors.map((f) => (f.id === floorId ? { ...f, name } : f)) }
        : b
    );
    await persist(next);
  }, [buildings, persist]);

  const deleteFloor = useCallback(async (buildingId: string, floorId: string) => {
    const next = buildings.map((b) =>
      b.id === buildingId ? { ...b, floors: b.floors.filter((f) => f.id !== floorId) } : b
    );
    await persist(next);
  }, [buildings, persist]);

  // ---- Room CRUD ----

  const addRoom = useCallback(async (buildingId: string, floorId: string, room: Omit<Room, 'id' | 'createdAt'>) => {
    const newRoom: Room = {
      ...room,
      id: genId('room'),
      createdAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    };
    const next = buildings.map((b) =>
      b.id === buildingId
        ? {
            ...b,
            floors: b.floors.map((f) =>
              f.id === floorId ? { ...f, rooms: [...f.rooms, newRoom] } : f
            ),
          }
        : b
    );
    await persist(next);
    return newRoom;
  }, [buildings, persist]);

  const updateRoom = useCallback(async (buildingId: string, floorId: string, roomId: string, partial: Partial<Room>) => {
    const next = buildings.map((b) =>
      b.id === buildingId
        ? {
            ...b,
            floors: b.floors.map((f) =>
              f.id === floorId
                ? { ...f, rooms: f.rooms.map((r) => (r.id === roomId ? { ...r, ...partial } : r)) }
                : f
            ),
          }
        : b
    );
    await persist(next);
  }, [buildings, persist]);

  const deleteRoom = useCallback(async (buildingId: string, floorId: string, roomId: string) => {
    const next = buildings.map((b) =>
      b.id === buildingId
        ? {
            ...b,
            floors: b.floors.map((f) =>
              f.id === floorId ? { ...f, rooms: f.rooms.filter((r) => r.id !== roomId) } : f
            ),
          }
        : b
    );
    await persist(next);
  }, [buildings, persist]);

  const enabledBuildings = buildings.filter((b) => b.enabled);
  const defaultBuilding = buildings.find((b) => b.isDefault) || buildings[0] || null;

  return (
    <BuildingsContext.Provider value={{
      buildings,
      enabledBuildings,
      defaultBuilding,
      selectedBuildingId,
      loaded,
      setSelectedBuildingId: handleSetSelected,
      addBuilding,
      updateBuilding,
      renameBuilding,
      removeBuilding,
      toggleEnabled,
      setDefault,
      assignDataset,
      persist,
      validateSelection,
      ensureBuildingsFromValues,
      addFloor,
      renameFloor,
      deleteFloor,
      addRoom,
      updateRoom,
      deleteRoom,
    }}>
      {children}
    </BuildingsContext.Provider>
  );
}

export function useBuildings() {
  return useContext(BuildingsContext);
}
