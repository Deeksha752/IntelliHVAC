import { useState } from 'react';
import { Save, RotateCcw, Settings as SettingsIcon, Sliders, AlertTriangle, Thermometer, Clock, Calendar } from 'lucide-react';
import type { ViewId } from '@/types';
import { useSettings } from '@/hooks/useSettings';
import { Panel } from '@/components/Panel';
import { Badge } from '@/components/Badge';
import { BuildingManagement } from '@/components/BuildingManagement';

export function SettingsView({ onNavigate }: { onNavigate?: (v: ViewId) => void }) {
  const { settings, update, reset, loaded } = useSettings();
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (!loaded) return <div className="flex h-32 items-center justify-center text-sm text-slate-400">Loading settings...</div>;

  return (
    <div className="space-y-5">
      <BuildingManagement />
      <Panel title="Detection Settings" subtitle="Configure thresholds and parameters for anomaly detection and analysis">
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-cyan-300">
          <SettingsIcon size={14} />
          Settings are stored locally and persist across sessions. Changes apply to all analytics views.
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Energy thresholds */}
          <div className="space-y-4">
            <SectionLabel icon={<AlertTriangle size={15} />} label="Energy Detection" />

            <SliderField label="High Energy Threshold" value={settings.highEnergyThresholdPct} min={10} max={80} step={5} unit="% above baseline" onChange={(v) => update({ highEnergyThresholdPct: v })} />
            <SliderField label="Spike Sensitivity (Z-score)" value={settings.spikeSensitivityZ} min={1.5} max={4} step={0.1} unit="σ" onChange={(v) => update({ spikeSensitivityZ: v })} />
            <SliderField label="Forecast Warning" value={settings.forecastWarningPct} min={5} max={50} step={5} unit="% above average" onChange={(v) => update({ forecastWarningPct: v })} />
          </div>

          {/* Temperature */}
          <div className="space-y-4">
            <SectionLabel icon={<Thermometer size={15} />} label="Temperature Validation" />

            <SliderField label="Min Valid Temperature" value={settings.tempMin} min={0} max={20} step={1} unit="°C" onChange={(v) => update({ tempMin: v })} />
            <SliderField label="Max Valid Temperature" value={settings.tempMax} min={25} max={50} step={1} unit="°C" onChange={(v) => update({ tempMax: v })} />
            <SliderField label="Rapid Change Threshold" value={settings.tempChangeThreshold} min={2} max={20} step={1} unit="°C/hour" onChange={(v) => update({ tempChangeThreshold: v })} />
            <SliderField label="Stuck Sensor Duration" value={settings.sensorStuckDuration} min={2} max={24} step={1} unit="hours" onChange={(v) => update({ sensorStuckDuration: v })} />
          </div>

          {/* Occupancy & Schedule */}
          <div className="space-y-4">
            <SectionLabel icon={<Calendar size={15} />} label="Occupancy & Schedule" />

            <SliderField label="Low Occupancy Threshold" value={settings.lowOccupancyThreshold} min={0} max={20} step={1} unit="people" onChange={(v) => update({ lowOccupancyThreshold: v })} />
            <SliderField label="Work Start Hour" value={settings.workStartHour} min={0} max={12} step={1} unit=":00" onChange={(v) => update({ workStartHour: v })} />
            <SliderField label="Work End Hour" value={settings.workEndHour} min={12} max={23} step={1} unit=":00" onChange={(v) => update({ workEndHour: v })} />

            <div className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/60 px-3 py-2.5">
              <div>
                <p className="text-sm font-medium text-slate-200">Unoccupied HVAC Detection</p>
                <p className="text-xs text-slate-500">Flag AC running during unoccupied periods</p>
              </div>
              <button
                onClick={() => update({ unoccupiedDetection: !settings.unoccupiedDetection })}
                className={`relative h-6 w-11 rounded-full transition-colors ${settings.unoccupiedDetection ? 'bg-cyan-500' : 'bg-slate-700'}`}
              >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${settings.unoccupiedDetection ? 'left-0.5 translate-x-5' : 'left-0.5'}`} />
              </button>
            </div>
          </div>

          {/* Summary */}
          <div className="space-y-4">
            <SectionLabel icon={<Sliders size={15} />} label="Current Configuration" />
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="space-y-2 text-xs">
                <ConfigRow label="High Energy" value={`${settings.highEnergyThresholdPct}%`} />
                <ConfigRow label="Spike Z-score" value={`${settings.spikeSensitivityZ}σ`} />
                <ConfigRow label="Temp Range" value={`${settings.tempMin}–${settings.tempMax}°C`} />
                <ConfigRow label="Stuck Duration" value={`${settings.sensorStuckDuration}h`} />
                <ConfigRow label="Low Occupancy" value={`${settings.lowOccupancyThreshold} people`} />
                <ConfigRow label="Work Hours" value={`${settings.workStartHour}:00–${settings.workEndHour}:00`} />
                <ConfigRow label="Unoccupied Detection" value={settings.unoccupiedDetection ? 'Enabled' : 'Disabled'} />
                <ConfigRow label="Forecast Warning" value={`${settings.forecastWarningPct}%`} />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <button onClick={handleSave} className="flex items-center gap-2 rounded-xl bg-cyan-500/15 px-5 py-2.5 text-sm font-medium text-cyan-400 ring-1 ring-cyan-500/20 hover:bg-cyan-500/25">
            <Save size={15} /> {saved ? 'Settings Saved!' : 'Save Settings'}
          </button>
          <button onClick={reset} className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-5 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-800">
            <RotateCcw size={15} /> Reset to Defaults
          </button>
        </div>
      </Panel>
    </div>
  );
}

function SectionLabel({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-2 border-b border-slate-800 pb-2">
      <span className="text-cyan-400">{icon}</span>
      <h4 className="text-sm font-semibold text-slate-200">{label}</h4>
    </div>
  );
}

function SliderField({ label, value, min, max, step, unit, onChange }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-sm font-medium text-slate-300">{label}</label>
        <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-bold text-cyan-400">{value} {unit}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="w-full accent-cyan-500" />
    </div>
  );
}

function ConfigRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-slate-500">{label}</span>
      <span className="font-medium text-slate-300">{value}</span>
    </div>
  );
}
