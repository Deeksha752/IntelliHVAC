import { useState, useRef, useEffect } from 'react';
import { Building2, ChevronDown, Check, Layers } from 'lucide-react';
import { useBuildings } from '@/hooks/useBuildings';
import { classNames } from '@/lib/format';

interface BuildingSelectorProps {
  compact?: boolean;
}

export function BuildingSelector({ compact = false }: BuildingSelectorProps) {
  const { enabledBuildings, selectedBuildingId, setSelectedBuildingId } = useBuildings();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const selectedLabel = selectedBuildingId === 'all'
    ? 'All Buildings'
    : enabledBuildings.find((b) => b.id === selectedBuildingId)?.name || 'All Buildings';

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className={classNames(
          'flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 text-slate-200 transition-colors hover:bg-slate-800',
          compact ? 'px-2.5 py-2' : 'px-3 py-2'
        )}
      >
        <Building2 size={16} className="text-cyan-400" />
        <span className={classNames('text-sm font-medium', compact && 'hidden sm:inline')}>{selectedLabel}</span>
        <ChevronDown size={14} className={classNames('text-slate-500 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl border border-slate-800 bg-slate-900 p-2 shadow-xl">
          <button
            onClick={() => { setSelectedBuildingId('all'); setOpen(false); }}
            className={classNames(
              'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
              selectedBuildingId === 'all' ? 'bg-cyan-500/15 text-cyan-400' : 'text-slate-300 hover:bg-slate-800'
            )}
          >
            <Layers size={16} />
            <span className="flex-1 font-medium">All Buildings</span>
            {selectedBuildingId === 'all' && <Check size={15} />}
          </button>

          {enabledBuildings.length > 0 && (
            <div className="my-1 h-px bg-slate-800" />
          )}

          {enabledBuildings.map((b) => (
            <button
              key={b.id}
              onClick={() => { setSelectedBuildingId(b.id); setOpen(false); }}
              className={classNames(
                'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                selectedBuildingId === b.id ? 'bg-cyan-500/15 text-cyan-400' : 'text-slate-300 hover:bg-slate-800'
              )}
            >
              <Building2 size={16} className="text-slate-500" />
              <span className="flex-1 truncate font-medium">{b.name}</span>
              {b.isDefault && <span className="rounded bg-cyan-500/20 px-1 text-[9px] font-bold text-cyan-400">DEFAULT</span>}
              {selectedBuildingId === b.id && <Check size={15} />}
            </button>
          ))}

          {enabledBuildings.length === 0 && (
            <p className="px-3 py-2 text-xs text-slate-500">No enabled buildings. Add buildings in Settings.</p>
          )}
        </div>
      )}
    </div>
  );
}
