import type { Preset, Settings } from '../types';
import { WifiIcon } from './Icons';

interface Props {
  presets: Preset[];
  settings: Settings;
  onChange: (settings: Settings) => void;
}

const NETWORK_CARDS = [
  { id: 'good', title: 'Good Wi-Fi', meta: '0% loss · 30 ms', tone: 'good' },
  { id: 'hostel', title: 'Hostel Wi-Fi', meta: '10% loss · 100 ms', tone: 'warn' },
  { id: 'crowded', title: 'Crowded network', meta: '25% loss · 150 ms', tone: 'bad' },
] as const;

export const toSettings = (values: Record<string, any>, current: Settings): Settings => ({
  ...current,
  ...Object.fromEntries(Object.entries(values).filter(([key]) => key in current)),
  loseData: (values.loseData ?? []).join(','),
  loseAcks: (values.loseAcks ?? []).join(','),
});

function matchesPreset(settings: Settings, preset: Preset | undefined): boolean {
  if (!preset) return false;
  const v = preset.values;
  const loseData = Array.isArray(v.loseData) ? v.loseData.join(',') : '';
  const loseAcks = Array.isArray(v.loseAcks) ? v.loseAcks.join(',') : '';
  return (
    settings.lossPercent === Number(v.lossPercent ?? 0) &&
    settings.delayMs === Number(v.delayMs ?? settings.delayMs) &&
    settings.loseData === loseData &&
    settings.loseAcks === loseAcks
  );
}

export function LinkControls({ presets, settings, onChange }: Props) {
  const demoPreset = presets.find((p) => p.sample !== undefined);

  const numberField = (key: keyof Settings, label: string, min = 0) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        value={settings[key]}
        onChange={(e) => onChange({ ...settings, [key]: Number(e.target.value) })}
      />
    </label>
  );

  const textField = (key: 'loseData' | 'loseAcks', label: string) => (
    <label className="field">
      <span>{label}</span>
      <input
        type="text"
        placeholder="e.g. 3 or 3,7"
        value={settings[key]}
        onChange={(e) => onChange({ ...settings, [key]: e.target.value })}
      />
    </label>
  );

  return (
    <div className="link-controls">
      <div className="section-label">Campus link quality</div>
      <div className="quality-grid" role="group" aria-label="Link quality presets">
        {NETWORK_CARDS.map((card) => {
          const preset = presets.find((p) => p.id === card.id);
          const active = matchesPreset(settings, preset);
          return (
            <button
              key={card.id}
              type="button"
              className={`quality-card tone-${card.tone}${active ? ' active' : ''}`}
              aria-pressed={active}
              disabled={!preset}
              onClick={() => preset && onChange(toSettings(preset.values, settings))}
            >
              <div className="quality-card-top">
                <WifiIcon width={18} height={18} />
                <span className="quality-title">{card.title}</span>
              </div>
              <span className="quality-meta">{card.meta}</span>
            </button>
          );
        })}
      </div>

      <details className="advanced-drawer" open={Boolean(settings.loseData || settings.loseAcks)}>
        <summary>
          <span>Advanced / demo</span>
          {demoPreset && (
            <span className="drawer-hint">
              {settings.loseData ? `Lose frame ${settings.loseData}` : `Loss ${settings.lossPercent}% · Window ${settings.windowSize}`}
            </span>
          )}
        </summary>
        <div className="advanced-body">
          {demoPreset && (
            <div className="demo-preset-row">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => onChange(toSettings(demoPreset.values, settings))}
              >
                Load {demoPreset.name}
              </button>
            </div>
          )}
          <div className="field-grid">
            {numberField('lossPercent', 'Loss %', 0)}
            {numberField('seed', 'Seed', 0)}
            {numberField('windowSize', 'Window size', 1)}
            {textField('loseData', 'Lose frame N')}
            {textField('loseAcks', 'Lose ACK N')}
            {numberField('delayMs', 'One-way delay (ms)', 0)}
            {numberField('timeoutMs', 'Timeout (ms)', 50)}
          </div>
        </div>
      </details>
    </div>
  );
}
