import { Sliders, RotateCcw } from 'lucide-react';
import type { AcousticSpaceId, AmbientBedId, MasteringSettings } from '../engine/types.ts';

interface MasteringRackProps {
  settings: MasteringSettings;
  onChange: (next: MasteringSettings) => void;
  onReset: () => void;
}

const SPACES: Array<{ id: AcousticSpaceId; label: string }> = [
  { id: 'dry_booth', label: 'Dry Booth' },
  { id: 'intimate_studio', label: 'Intimate Studio' },
  { id: 'warm_hall', label: 'Warm Hall' },
  { id: 'documentary_stage', label: 'Doc Stage' },
];

const BEDS: Array<{ id: AmbientBedId; label: string }> = [
  { id: 'pure_voice', label: 'Pure Voice' },
  { id: 'studio_room_tone', label: 'Room Tone' },
  { id: 'cinema_pad', label: 'Cinema Pad' },
  { id: 'warm_vinyl', label: 'Warm Vinyl' },
];

interface SliderControlProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  displayValue: string;
  onChange: (v: number) => void;
}

function SliderControl({
  id,
  label,
  value,
  min,
  max,
  step,
  displayValue,
  onChange,
}: SliderControlProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <label htmlFor={id} className="text-[#a6acb8]">
          {label}
        </label>
        <span className="font-mono tabular-nums text-[#e5e7eb]">{displayValue}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="studio-range w-full"
      />
    </div>
  );
}

export function MasteringRack({ settings, onChange, onReset }: MasteringRackProps) {
  const update = <K extends keyof MasteringSettings>(key: K, value: MasteringSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <aside
      aria-label="Broadcast vocal DSP mastering rack"
      className="bg-[#17191d] border border-[#2a2e37] rounded-xl p-5 space-y-5 h-fit"
    >
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#242830]">
        <div className="flex items-center gap-2 min-w-0">
          <Sliders className="w-4 h-4 text-[#e5a93c] shrink-0" />
          <h3 className="text-sm font-semibold text-[#f3f4f6] whitespace-nowrap">Acoustic Mastering</h3>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => update('bypassDsp', !settings.bypassDsp)}
            aria-pressed={settings.bypassDsp}
            className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
              settings.bypassDsp
                ? 'bg-[#e5a93c] text-[#111214] border-[#e5a93c]'
                : 'bg-[#111214] text-[#a6acb8] border-[#2a2e37] hover:text-[#f3f4f6]'
            }`}
          >
            {settings.bypassDsp ? 'Raw TTS' : 'DSP Active'}
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Reset mastering preset"
            className="p-1.5 text-[#8a92a3] hover:text-[#f3f4f6] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Acoustic Space */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#8a92a3]">Acoustic space (Convolution IR)</p>
        <div className="grid grid-cols-2 gap-1.5">
          {SPACES.map((space) => (
            <button
              key={space.id}
              type="button"
              onClick={() => update('space', space.id)}
              className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                settings.space === space.id
                  ? 'bg-[#232730] text-[#f8e0b0] border-[#e5a93c]/60'
                  : 'bg-[#111214] text-[#a6acb8] border-[#242830] hover:border-[#363c48]'
              }`}
            >
              {space.label}
            </button>
          ))}
        </div>
      </div>

      {/* Adaptive Ambient Bed */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-[#8a92a3]">Adaptive atmosphere bed</p>
        <div className="grid grid-cols-2 gap-1.5">
          {BEDS.map((bed) => (
            <button
              key={bed.id}
              type="button"
              onClick={() => update('bed', bed.id)}
              className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                settings.bed === bed.id
                  ? 'bg-[#232730] text-[#f8e0b0] border-[#e5a93c]/60'
                  : 'bg-[#111214] text-[#a6acb8] border-[#242830] hover:border-[#363c48]'
              }`}
            >
              {bed.label}
            </button>
          ))}
        </div>
      </div>

      {/* Broadcast EQ & Dynamics */}
      <div className="space-y-3.5 pt-2 border-t border-[#242830]">
        <SliderControl
          id="dsp-warmth"
          label="Warmth (140 Hz)"
          value={settings.warmthDb}
          min={-4}
          max={6}
          step={0.1}
          displayValue={`${settings.warmthDb >= 0 ? '+' : ''}${settings.warmthDb.toFixed(1)} dB`}
          onChange={(v) => update('warmthDb', v)}
        />
        <SliderControl
          id="dsp-presence"
          label="Presence (3.2 kHz)"
          value={settings.presenceDb}
          min={-4}
          max={6}
          step={0.1}
          displayValue={`${settings.presenceDb >= 0 ? '+' : ''}${settings.presenceDb.toFixed(1)} dB`}
          onChange={(v) => update('presenceDb', v)}
        />
        <SliderControl
          id="dsp-air"
          label="Air Shelf (10 kHz)"
          value={settings.airDb}
          min={-4}
          max={6}
          step={0.1}
          displayValue={`${settings.airDb >= 0 ? '+' : ''}${settings.airDb.toFixed(1)} dB`}
          onChange={(v) => update('airDb', v)}
        />
        <SliderControl
          id="dsp-deesser"
          label="De-Esser (6.5 kHz)"
          value={settings.deEsserAmount}
          min={0}
          max={1}
          step={0.05}
          displayValue={`${Math.round(settings.deEsserAmount * 100)}%`}
          onChange={(v) => update('deEsserAmount', v)}
        />
        <SliderControl
          id="dsp-comp"
          label="Optical Compression"
          value={settings.compressionAmount}
          min={0}
          max={1}
          step={0.05}
          displayValue={`${Math.round(settings.compressionAmount * 100)}%`}
          onChange={(v) => update('compressionAmount', v)}
        />
        <SliderControl
          id="dsp-room"
          label="Room Mix"
          value={settings.roomMix}
          min={0}
          max={0.4}
          step={0.01}
          displayValue={`${Math.round(settings.roomMix * 100)}%`}
          onChange={(v) => update('roomMix', v)}
        />
        <SliderControl
          id="dsp-bed"
          label="Bed Level"
          value={settings.bedLevel}
          min={0}
          max={0.35}
          step={0.01}
          displayValue={`${Math.round(settings.bedLevel * 100)}%`}
          onChange={(v) => update('bedLevel', v)}
        />
        <SliderControl
          id="dsp-duck"
          label="Sidechain Ducking"
          value={settings.bedDucking}
          min={0}
          max={1}
          step={0.05}
          displayValue={`${Math.round(settings.bedDucking * 100)}%`}
          onChange={(v) => update('bedDucking', v)}
        />
        <SliderControl
          id="dsp-trim"
          label="Master Trim"
          value={settings.outputTrimDb}
          min={-6}
          max={4}
          step={0.5}
          displayValue={`${settings.outputTrimDb >= 0 ? '+' : ''}${settings.outputTrimDb.toFixed(1)} dB`}
          onChange={(v) => update('outputTrimDb', v)}
        />
      </div>

      <p className="text-[11px] text-[#6e7686] pt-2 border-t border-[#242830] leading-relaxed">
        80 Hz HPF · 250 Hz mud cut · optical dynamics · convolution room · true-peak limiter (-1.2 dBTP). Changes audition live and bake into Export WAV at 48 kHz stereo.
      </p>
    </aside>
  );
}
