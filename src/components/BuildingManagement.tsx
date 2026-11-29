import { useState } from 'react';
import {
  Plus, Building2, Pencil, Trash2, Eye, EyeOff, Star, Search, X, Check, Database,
  ChevronDown, ChevronRight, Layers, DoorOpen, Wind, Home as HomeIcon, Save,
} from 'lucide-react';
import { useBuildings } from '@/hooks/useBuildings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { classNames } from '@/lib/format';
import type { Building, Floor, Room } from '@/types';

const ROOM_TYPES = ['Office', 'Meeting Room', 'Classroom', 'Lab', 'Server Room', 'Storage', 'Lobby', 'Restroom', 'Kitchen', 'Open Workspace', 'Other'];
const FLOOR_PRESETS = ['Ground Floor', 'First Floor', 'Second Floor', 'Third Floor', 'Basement', 'Mezzanine', 'Penthouse'];

export function BuildingManagement() {
  const {
    buildings, addBuilding, renameBuilding, removeBuilding, toggleEnabled, setDefault,
    updateBuilding, addFloor, renameFloor, deleteFloor, addRoom, updateRoom, deleteRoom,
  } = useBuildings();

  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newType, setNewType] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editType, setEditType] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [expandedBuildings, setExpandedBuildings] = useState<Set<string>>(new Set());
  const [expandedFloors, setExpandedFloors] = useState<Set<string>>(new Set());

  // Floor form state
  const [floorAddingTo, setFloorAddingTo] = useState<string | null>(null);
  const [newFloorName, setNewFloorName] = useState('');
  const [editingFloor, setEditingFloor] = useState<string | null>(null);
  const [editFloorName, setEditFloorName] = useState('');
  const [confirmDeleteFloor, setConfirmDeleteFloor] = useState<string | null>(null);

  // Room form state
  const [roomAddingTo, setRoomAddingTo] = useState<string | null>(null);
  const [newRoom, setNewRoom] = useState({ name: '', number: '', type: 'Office', hvacUnit: '', description: '' });
  const [editingRoom, setEditingRoom] = useState<string | null>(null);
  const [editRoom, setEditRoom] = useState({ name: '', number: '', type: 'Office', hvacUnit: '', description: '' });
  const [confirmDeleteRoom, setConfirmDeleteRoom] = useState<string | null>(null);

  const toggleBuilding = (id: string) => {
    setExpandedBuildings((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleFloor = (id: string) => {
    setExpandedFloors((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const handleAdd = async () => {
    if (!newName.trim()) return;
    await addBuilding(newName.trim(), {
      location: newLocation.trim() || undefined,
      type: newType.trim() || undefined,
    });
    setNewName(''); setNewLocation(''); setNewType(''); setShowAdd(false);
  };

  const handleSaveEdit = async (id: string) => {
    if (editName.trim()) {
      await updateBuilding(id, {
        name: editName.trim(),
        metadata: {
          location: editLocation.trim() || undefined,
          type: editType.trim() || undefined,
        },
      });
    }
    setEditing(null);
  };

  const startEdit = (b: Building) => {
    setEditing(b.id);
    setEditName(b.name);
    setEditLocation(b.metadata?.location || '');
    setEditType(b.metadata?.type || '');
  };

  const handleAddFloor = async (buildingId: string) => {
    if (!newFloorName.trim()) return;
    await addFloor(buildingId, newFloorName.trim());
    setNewFloorName('');
    setFloorAddingTo(null);
    setExpandedBuildings((prev) => new Set(prev).add(buildingId));
  };

  const handleSaveFloor = async (buildingId: string, floorId: string) => {
    if (editFloorName.trim()) {
      await renameFloor(buildingId, floorId, editFloorName.trim());
    }
    setEditingFloor(null);
  };

  const handleAddRoom = async (buildingId: string, floorId: string) => {
    if (!newRoom.name.trim()) return;
    await addRoom(buildingId, floorId, {
      name: newRoom.name.trim(),
      number: newRoom.number.trim() || undefined,
      type: newRoom.type,
      hvacUnit: newRoom.hvacUnit.trim() || undefined,
      description: newRoom.description.trim() || undefined,
    });
    setNewRoom({ name: '', number: '', type: 'Office', hvacUnit: '', description: '' });
    setRoomAddingTo(null);
    setExpandedFloors((prev) => new Set(prev).add(floorId));
  };

  const handleSaveRoom = async (buildingId: string, floorId: string, roomId: string) => {
    if (editRoom.name.trim()) {
      await updateRoom(buildingId, floorId, roomId, {
        name: editRoom.name.trim(),
        number: editRoom.number.trim() || undefined,
        type: editRoom.type,
        hvacUnit: editRoom.hvacUnit.trim() || undefined,
        description: editRoom.description.trim() || undefined,
      });
    }
    setEditingRoom(null);
  };

  const startEditRoom = (room: Room) => {
    setEditingRoom(room.id);
    setEditRoom({
      name: room.name,
      number: room.number || '',
      type: room.type || 'Office',
      hvacUnit: room.hvacUnit || '',
      description: room.description || '',
    });
  };

  const countRooms = (b: Building) => b.floors.reduce((acc, f) => acc + f.rooms.length, 0);

  const filtered = buildings.filter((b) => b.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <Panel
      title="Building & Facility Management"
      subtitle="Manage buildings, floors, rooms, and HVAC zones — full facility hierarchy"
    >
      {/* Info banner */}
      <div className="mb-4 flex items-start gap-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-cyan-300">
        <Building2 size={14} className="mt-0.5 flex-shrink-0" />
        <span>Buildings contain floors (Ground Floor, Basement, etc.), and each floor contains rooms with assigned HVAC units. Disabling a building hides it from analytics without deleting data.</span>
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-4 py-2 text-sm font-medium text-cyan-400 transition-colors hover:bg-cyan-500/20"
        >
          <Plus size={16} /> Add Building
        </button>
        <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-1.5">
          <Search size={14} className="text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search buildings..."
            className="w-44 bg-transparent text-sm text-slate-200 outline-none placeholder:text-slate-600"
          />
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs text-slate-500">
          <span>{buildings.filter((b) => b.enabled).length} enabled</span>
          <span>·</span>
          <span>{buildings.length} buildings</span>
          <span>·</span>
          <span>{buildings.reduce((a, b) => a + b.floors.length, 0)} floors</span>
          <span>·</span>
          <span>{buildings.reduce((a, b) => a + countRooms(b), 0)} rooms</span>
        </div>
      </div>

      {/* Buildings list */}
      {filtered.length === 0 ? (
        <div className="flex h-32 flex-col items-center justify-center gap-2 text-sm text-slate-400">
          <Building2 size={32} className="text-slate-700" />
          {buildings.length === 0 ? 'No buildings yet. Click "Add Building" to create one.' : 'No buildings match your search.'}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((b) => {
            const isExpanded = expandedBuildings.has(b.id);
            const roomTotal = countRooms(b);
            return (
              <div
                key={b.id}
                className={classNames(
                  'rounded-xl border transition-all',
                  b.enabled ? 'border-slate-700/60 bg-slate-900/60' : 'border-slate-800/40 bg-slate-900/20 opacity-70'
                )}
              >
                {/* Building header row */}
                <div className="flex items-center gap-2 p-4">
                  {/* Expand toggle */}
                  <button
                    onClick={() => toggleBuilding(b.id)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-cyan-400"
                  >
                    {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </button>

                  {editing === b.id ? (
                    <div className="flex-1 space-y-2">
                      <div className="flex flex-wrap gap-2">
                        <input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Building name"
                          className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                          autoFocus
                        />
                        <input
                          value={editLocation}
                          onChange={(e) => setEditLocation(e.target.value)}
                          placeholder="Location (optional)"
                          className="w-40 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                        />
                        <input
                          value={editType}
                          onChange={(e) => setEditType(e.target.value)}
                          placeholder="Type (e.g. Office)"
                          className="w-32 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button onClick={() => handleSaveEdit(b.id)} className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-medium text-emerald-400 hover:bg-emerald-500/30">
                          <Check size={13} /> Save
                        </button>
                        <button onClick={() => setEditing(null)} className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800">
                          <X size={13} /> Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className={classNames('flex h-9 w-9 items-center justify-center rounded-lg', b.enabled ? 'bg-cyan-500/10 text-cyan-400' : 'bg-slate-800 text-slate-500')}>
                        <Building2 size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-white">{b.name}</h4>
                          {b.isDefault && <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-400">DEFAULT</span>}
                          {!b.enabled && <Badge variant="neutral">Disabled</Badge>}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                          {b.metadata?.location && <span>{b.metadata.location}</span>}
                          {b.metadata?.type && <span>· {b.metadata.type}</span>}
                          <span>· {b.floors.length} floors</span>
                          <span>· {roomTotal} rooms</span>
                          <span className="flex items-center gap-1">
                            <Database size={10} /> {b.datasetName || 'No dataset'}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button onClick={() => startEdit(b)} title="Edit" className="rounded-lg border border-slate-700 bg-slate-800/60 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-400">
                          <Pencil size={13} />
                        </button>
                        <button onClick={() => toggleEnabled(b.id)} title={b.enabled ? 'Disable' : 'Enable'} className="rounded-lg border border-slate-700 bg-slate-800/60 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-400">
                          {b.enabled ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        {!b.isDefault && (
                          <button onClick={() => setDefault(b.id)} title="Set as default" className="rounded-lg border border-slate-700 bg-slate-800/60 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-amber-400">
                            <Star size={13} />
                          </button>
                        )}
                        <button onClick={() => setConfirmDelete(b.id)} title="Delete" className="rounded-lg border border-slate-700 bg-slate-800/60 p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Expanded: Floors & Rooms */}
                {isExpanded && editing !== b.id && (
                  <div className="border-t border-slate-800/60 px-4 pb-4 pt-3">
                    {/* Floors header */}
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers size={14} className="text-cyan-400" />
                        <h5 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Floors</h5>
                      </div>
                      <button
                        onClick={() => { setFloorAddingTo(b.id); setNewFloorName(''); }}
                        className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-cyan-400 hover:bg-slate-800"
                      >
                        <Plus size={12} /> Add Floor
                      </button>
                    </div>

                    {/* Add floor form */}
                    {floorAddingTo === b.id && (
                      <div className="mb-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            value={newFloorName}
                            onChange={(e) => setNewFloorName(e.target.value)}
                            placeholder="Floor name (e.g. Ground Floor, Basement)"
                            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                            autoFocus
                            onKeyDown={(e) => { if (e.key === 'Enter') handleAddFloor(b.id); if (e.key === 'Escape') setFloorAddingTo(null); }}
                          />
                          <div className="flex gap-1.5">
                            {FLOOR_PRESETS.slice(0, 4).map((preset) => (
                              <button
                                key={preset}
                                onClick={() => setNewFloorName(preset)}
                                className="rounded-lg border border-slate-700 bg-slate-800/60 px-2 py-1.5 text-[10px] font-medium text-slate-400 hover:bg-slate-800 hover:text-cyan-400"
                              >
                                {preset}
                              </button>
                            ))}
                          </div>
                          <button onClick={() => handleAddFloor(b.id)} disabled={!newFloorName.trim()} className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-3 py-2 text-xs font-medium text-cyan-400 hover:bg-cyan-500/30 disabled:opacity-40">
                            <Check size={13} /> Add
                          </button>
                          <button onClick={() => setFloorAddingTo(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800">
                            <X size={13} /> Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Floors list */}
                    {b.floors.length === 0 && floorAddingTo !== b.id ? (
                      <div className="rounded-lg border border-dashed border-slate-700 bg-slate-900/40 py-6 text-center">
                        <Layers size={24} className="mx-auto mb-1 text-slate-700" />
                        <p className="text-xs text-slate-500">No floors yet. Add floors like Ground Floor, First Floor, Basement, etc.</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {b.floors.map((floor) => {
                          const isFloorExpanded = expandedFloors.has(floor.id);
                          return (
                            <div key={floor.id} className="rounded-lg border border-slate-800 bg-slate-900/40">
                              {/* Floor header */}
                              <div className="flex items-center gap-2 p-2.5">
                                <button
                                  onClick={() => toggleFloor(floor.id)}
                                  className="flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-cyan-400"
                                >
                                  {isFloorExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                                </button>

                                {editingFloor === floor.id ? (
                                  <div className="flex flex-1 items-center gap-2">
                                    <input
                                      value={editFloorName}
                                      onChange={(e) => setEditFloorName(e.target.value)}
                                      className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                      autoFocus
                                      onKeyDown={(e) => { if (e.key === 'Enter') handleSaveFloor(b.id, floor.id); if (e.key === 'Escape') setEditingFloor(null); }}
                                    />
                                    <button onClick={() => handleSaveFloor(b.id, floor.id)} className="rounded bg-emerald-500/20 p-1.5 text-emerald-400 hover:bg-emerald-500/30">
                                      <Check size={13} />
                                    </button>
                                    <button onClick={() => setEditingFloor(null)} className="rounded border border-slate-700 bg-slate-800/60 p-1.5 text-slate-300 hover:bg-slate-800">
                                      <X size={13} />
                                    </button>
                                  </div>
                                ) : (
                                  <>
                                    <div className={classNames('flex h-7 w-7 items-center justify-center rounded-lg', isFloorExpanded ? 'bg-cyan-500/10 text-cyan-400' : 'bg-slate-800 text-slate-500')}>
                                      <HomeIcon size={14} />
                                    </div>
                                    <div className="flex-1">
                                      <span className="text-sm font-medium text-slate-200">{floor.name}</span>
                                      <span className="ml-2 text-[10px] text-slate-500">{floor.rooms.length} room{floor.rooms.length !== 1 ? 's' : ''}</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={() => { setRoomAddingTo(floor.id); setNewRoom({ name: '', number: '', type: 'Office', hvacUnit: '', description: '' }); setExpandedFloors((prev) => new Set(prev).add(floor.id)); }}
                                        title="Add room"
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-400"
                                      >
                                        <Plus size={13} />
                                      </button>
                                      <button
                                        onClick={() => { setEditingFloor(floor.id); setEditFloorName(floor.name); }}
                                        title="Rename floor"
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-400"
                                      >
                                        <Pencil size={12} />
                                      </button>
                                      <button
                                        onClick={() => setConfirmDeleteFloor(floor.id)}
                                        title="Delete floor"
                                        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-rose-400"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    </div>
                                  </>
                                )}
                              </div>

                              {/* Expanded: Rooms */}
                              {isFloorExpanded && editingFloor !== floor.id && (
                                <div className="border-t border-slate-800/60 px-3 pb-3 pt-2">
                                  {/* Add room form */}
                                  {roomAddingTo === floor.id && (
                                    <div className="mb-3 rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                        <input
                                          value={newRoom.name}
                                          onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                                          placeholder="Room name *"
                                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                          autoFocus
                                        />
                                        <input
                                          value={newRoom.number}
                                          onChange={(e) => setNewRoom({ ...newRoom, number: e.target.value })}
                                          placeholder="Room number (e.g. 101)"
                                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                        />
                                        <select
                                          value={newRoom.type}
                                          onChange={(e) => setNewRoom({ ...newRoom, type: e.target.value })}
                                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                        >
                                          {ROOM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                        </select>
                                        <input
                                          value={newRoom.hvacUnit}
                                          onChange={(e) => setNewRoom({ ...newRoom, hvacUnit: e.target.value })}
                                          placeholder="HVAC unit (e.g. Unit A)"
                                          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                        />
                                        <input
                                          value={newRoom.description}
                                          onChange={(e) => setNewRoom({ ...newRoom, description: e.target.value })}
                                          placeholder="Description (optional)"
                                          className="sm:col-span-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                                        />
                                      </div>
                                      <div className="mt-2 flex gap-2">
                                        <button
                                          onClick={() => handleAddRoom(b.id, floor.id)}
                                          disabled={!newRoom.name.trim()}
                                          className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-3 py-1.5 text-xs font-medium text-cyan-400 hover:bg-cyan-500/30 disabled:opacity-40"
                                        >
                                          <Check size={13} /> Add Room
                                        </button>
                                        <button onClick={() => setRoomAddingTo(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800">
                                          <X size={13} /> Cancel
                                        </button>
                                      </div>
                                    </div>
                                  )}

                                  {/* Rooms list */}
                                  {floor.rooms.length === 0 && roomAddingTo !== floor.id ? (
                                    <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/30 py-4 text-center">
                                      <DoorOpen size={20} className="mx-auto mb-1 text-slate-700" />
                                      <p className="text-xs text-slate-500">No rooms yet. Add rooms or zones to this floor.</p>
                                    </div>
                                  ) : (
                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                      {floor.rooms.map((room) => (
                                        <div key={room.id} className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                                          {editingRoom === room.id ? (
                                            <div className="space-y-2">
                                              <input
                                                value={editRoom.name}
                                                onChange={(e) => setEditRoom({ ...editRoom, name: e.target.value })}
                                                placeholder="Room name"
                                                className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                                              />
                                              <div className="flex gap-1.5">
                                                <input
                                                  value={editRoom.number}
                                                  onChange={(e) => setEditRoom({ ...editRoom, number: e.target.value })}
                                                  placeholder="No."
                                                  className="w-16 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                                                />
                                                <select
                                                  value={editRoom.type}
                                                  onChange={(e) => setEditRoom({ ...editRoom, type: e.target.value })}
                                                  className="flex-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                                                >
                                                  {ROOM_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                                                </select>
                                              </div>
                                              <input
                                                value={editRoom.hvacUnit}
                                                onChange={(e) => setEditRoom({ ...editRoom, hvacUnit: e.target.value })}
                                                placeholder="HVAC unit"
                                                className="w-full rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200 outline-none focus:border-cyan-500"
                                              />
                                              <div className="flex gap-1.5">
                                                <button onClick={() => handleSaveRoom(b.id, floor.id, room.id)} className="rounded bg-emerald-500/20 p-1 text-emerald-400 hover:bg-emerald-500/30">
                                                  <Save size={12} />
                                                </button>
                                                <button onClick={() => setEditingRoom(null)} className="rounded border border-slate-700 bg-slate-800/60 p-1 text-slate-300 hover:bg-slate-800">
                                                  <X size={12} />
                                                </button>
                                              </div>
                                            </div>
                                          ) : (
                                            <>
                                              <div className="flex items-start justify-between">
                                                <div className="flex items-center gap-2">
                                                  <DoorOpen size={14} className="text-slate-500" />
                                                  <div>
                                                    <p className="text-xs font-semibold text-slate-200">{room.name}</p>
                                                    {room.number && <p className="text-[10px] text-slate-500">#{room.number}</p>}
                                                  </div>
                                                </div>
                                                <div className="flex gap-0.5">
                                                  <button onClick={() => startEditRoom(room)} className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-cyan-400">
                                                    <Pencil size={11} />
                                                  </button>
                                                  <button onClick={() => setConfirmDeleteRoom(room.id)} className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-400">
                                                    <Trash2 size={11} />
                                                  </button>
                                                </div>
                                              </div>
                                              <div className="mt-2 flex flex-wrap gap-1.5">
                                                {room.type && <Badge variant="info">{room.type}</Badge>}
                                                {room.hvacUnit && (
                                                  <span className="flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                                                    <Wind size={9} /> {room.hvacUnit}
                                                  </span>
                                                )}
                                              </div>
                                              {room.description && <p className="mt-1.5 text-[10px] text-slate-500">{room.description}</p>}
                                            </>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add building modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setShowAdd(false)}>
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Add New Building</h3>
              <button onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-200"><X size={20} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">Building Name *</label>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Main Campus, Library, North Wing"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">Location (optional)</label>
                <input
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="e.g. North Campus, Sector 5"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-400">Type (optional)</label>
                <input
                  value={newType}
                  onChange={(e) => setNewType(e.target.value)}
                  placeholder="e.g. Office, Academic, Hostel"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200 outline-none focus:border-cyan-500"
                />
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button onClick={handleAdd} disabled={!newName.trim()} className="flex items-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500 to-blue-600 px-4 py-2 text-sm font-semibold text-white transition-all hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50">
                <Plus size={15} /> Add Building
              </button>
              <button onClick={() => setShowAdd(false)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete building confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmDelete(null)}>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Delete this building?</h3>
            <p className="mt-2 text-sm text-slate-400">
              "{buildings.find((b) => b.id === confirmDelete)?.name}" and all its floors and rooms will be removed. This cannot be undone.
            </p>
            <div className="mt-4 flex gap-3">
              <button onClick={() => { removeBuilding(confirmDelete); setConfirmDelete(null); }} className="rounded-lg bg-rose-500/20 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/30">Delete</button>
              <button onClick={() => setConfirmDelete(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete floor confirmation */}
      {confirmDeleteFloor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmDeleteFloor(null)}>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Delete this floor?</h3>
            <p className="mt-2 text-sm text-slate-400">All rooms in this floor will also be removed. This cannot be undone.</p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => {
                  for (const b of buildings) {
                    const floor = b.floors.find((f) => f.id === confirmDeleteFloor);
                    if (floor) { deleteFloor(b.id, floor.id); break; }
                  }
                  setConfirmDeleteFloor(null);
                }}
                className="rounded-lg bg-rose-500/20 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/30"
              >Delete</button>
              <button onClick={() => setConfirmDeleteFloor(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete room confirmation */}
      {confirmDeleteRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setConfirmDeleteRoom(null)}>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Delete this room?</h3>
            <p className="mt-2 text-sm text-slate-400">This cannot be undone.</p>
            <div className="mt-4 flex gap-3">
              <button
                onClick={() => {
                  for (const b of buildings) {
                    for (const f of b.floors) {
                      const room = f.rooms.find((r) => r.id === confirmDeleteRoom);
                      if (room) { deleteRoom(b.id, f.id, room.id); setConfirmDeleteRoom(null); return; }
                    }
                  }
                  setConfirmDeleteRoom(null);
                }}
                className="rounded-lg bg-rose-500/20 px-4 py-2 text-sm font-medium text-rose-400 hover:bg-rose-500/30"
              >Delete</button>
              <button onClick={() => setConfirmDeleteRoom(null)} className="rounded-lg border border-slate-700 bg-slate-800/60 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </Panel>
  );
}
