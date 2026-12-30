import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import { validateImportedSaveJson } from '../../game/saveManager';
import {
  isVibrationSupported,
  type GameSettings,
  type VfxQuality,
} from '../../game/storage';
import {
  ConfirmDialog,
  GameButton,
  GamePanel,
  ScreenHeader,
  ScreenTransition,
  ToggleSwitch,
} from '../ui';

interface SettingsScreenProps {
  settings: GameSettings;
  openedFromPause: boolean;
  onChange: (next: GameSettings) => void;
  onExportSave: () => string;
  onImportSave: (jsonText: string) => { ok: boolean; error?: string };
  onResetStats: () => void;
  onResetProgression: () => { ok: boolean; error?: string };
  onBack: () => void;
}

const VFX_OPTIONS: ReadonlyArray<{ id: VfxQuality; label: string; desc: string }> = [
  { id: 'auto', label: 'Auto', desc: 'Adapts quality smoothly to keep frame pacing steady' },
  { id: 'low', label: 'Low', desc: 'Fewer particles, minimal glow, lighter resolution cap' },
  { id: 'medium', label: 'Medium', desc: 'Balanced visual effects & shadows' },
  { id: 'high', label: 'High', desc: 'Full bursts, blade glow & edge highlights' },
];

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  openedFromPause,
  onChange,
  onExportSave,
  onImportSave,
  onResetStats,
  onResetProgression,
  onBack,
}) => {
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [confirmResetProg, setConfirmResetProg] = useState(false);
  const [pendingImportJson, setPendingImportJson] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const vibrationAvailable = isVibrationSupported();

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({
      ...settings,
      [key]: value,
    });
  };

  const handleExport = () => {
    try {
      const json = onExportSave();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fruit-slice-rush-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg({ kind: 'ok', text: 'Backup exported successfully.' });
    } catch {
      setStatusMsg({ kind: 'error', text: 'Unable to export backup on this browser.' });
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const check = validateImportedSaveJson(text);
      if (!check.ok) {
        setStatusMsg({ kind: 'error', text: check.error ?? 'Invalid backup file.' });
        return;
      }
      setPendingImportJson(text);
    } catch {
      setStatusMsg({ kind: 'error', text: 'Could not read selected file.' });
    }
  };

  return (
    <ScreenTransition className="bg-[#20140e]">
      <ScreenHeader
        title="Settings"
        onBack={onBack}
        backLabel={openedFromPause ? 'Back to paused game' : 'Back to main menu'}
      />

      <div className="flex-1 fsr-scroll flex flex-col justify-between gap-4 pt-2 pb-3 max-w-[440px] w-full mx-auto">
        <div className="flex flex-col gap-3.5">
          <GamePanel className="flex flex-col gap-3 divide-y divide-[#fff0d6]/12">
            <ToggleSwitch
              id="setting-sound"
              label="Sound Effects"
              description="Blade swooshes, fruit slices, combos, and hazard cues"
              checked={settings.soundEnabled}
              onChange={(val) => update('soundEnabled', val)}
            />

            <div className="pt-3">
              <ToggleSwitch
                id="setting-vibration"
                label="Vibration"
                description={
                  vibrationAvailable
                    ? 'Light tactile feedback on slices and hazards'
                    : 'Not supported by this browser or device'
                }
                checked={vibrationAvailable ? settings.vibrationEnabled : false}
                disabled={!vibrationAvailable}
                onChange={(val) => update('vibrationEnabled', val)}
              />
            </div>

            <div className="pt-3">
              <ToggleSwitch
                id="setting-reduced-motion"
                label="Reduced Motion"
                description="Minimizes screen shake, flashes, and menu animations"
                checked={settings.reducedMotion}
                onChange={(val) => update('reducedMotion', val)}
              />
            </div>
          </GamePanel>

          <GamePanel className="flex flex-col gap-2.5">
            <div className="text-left">
              <h2 className="text-[15px] font-bold text-[#fff0d6]">Visual Effects Quality</h2>
              <p className="text-xs text-[#fff0d6]/65 mt-0.5">
                Adjusts particle density and splatters without affecting gameplay or scoring.
              </p>
            </div>

            <div
              className="grid grid-cols-4 gap-1 p-1 rounded-[14px] bg-[#241710] border border-[#fff0d6]/14"
              role="group"
              aria-label="Visual effects quality"
            >
              {VFX_OPTIONS.map((opt) => {
                const active = settings.vfxQuality === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={active}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      update('vfxQuality', opt.id);
                    }}
                    className={`fsr-btn min-h-[44px] px-1 rounded-[10px] text-[13px] font-extrabold cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#ffbd42] text-[#211207] shadow-[0_2px_0_#9b5a08]'
                        : 'text-[#fff0d6]/76 hover:text-[#fff0d6] hover:bg-[#39271d]/80'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] font-semibold text-[#a8d94a]/88 text-left">
              {VFX_OPTIONS.find((o) => o.id === settings.vfxQuality)?.desc}
            </p>
          </GamePanel>

          {/* Save Backup Management */}
          <GamePanel className="flex flex-col gap-3">
            <div className="text-left">
              <h2 className="text-[15px] font-bold text-[#fff0d6]">Offline Save Data</h2>
              <p className="text-xs text-[#fff0d6]/65 mt-0.5">
                Back up or restore your local coins, cosmetics, achievements, and stats. No account needed.
              </p>
            </div>

            {statusMsg && (
              <div
                role="status"
                className={`text-xs font-bold px-2.5 py-1.5 rounded-[10px] ${
                  statusMsg.kind === 'error'
                    ? 'bg-[#e84d45]/18 text-[#ffb4af] border border-[#e84d45]/35'
                    : 'bg-[#a8d94a]/16 text-[#c9f079] border border-[#a8d94a]/35'
                }`}
              >
                {statusMsg.text}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <GameButton variant="secondary" size="sm" fullWidth onClick={handleExport}>
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Export JSON</span>
              </GameButton>
              <GameButton
                variant="secondary"
                size="sm"
                fullWidth
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Import JSON</span>
              </GameButton>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleFileSelected}
                className="hidden"
              />
            </div>
          </GamePanel>

          {/* Separate Resets: Statistics vs Full Progression */}
          <GamePanel className="flex flex-col gap-3 divide-y divide-[#fff0d6]/12">
            <div className="flex items-center justify-between gap-3">
              <div className="text-left min-w-0">
                <div className="text-[14px] font-bold text-[#fff0d6]">Reset Statistics</div>
                <div className="text-xs text-[#fff0d6]/65 mt-0.5">
                  Clears scores & run totals only. Keeps coins & cosmetics.
                </div>
              </div>
              <GameButton
                variant="secondary"
                size="sm"
                onClick={() => setConfirmResetStats(true)}
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Stats</span>
              </GameButton>
            </div>

            <div className="pt-3 flex items-center justify-between gap-3">
              <div className="text-left min-w-0">
                <div className="text-[14px] font-bold text-[#ff9f9a]">Reset All Progress</div>
                <div className="text-xs text-[#fff0d6]/65 mt-0.5">
                  Removes coins, XP, level, achievements, unlocked items & stats.
                </div>
              </div>
              <GameButton
                variant="danger"
                size="sm"
                onClick={() => setConfirmResetProg(true)}
              >
                <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Reset All</span>
              </GameButton>
            </div>
          </GamePanel>
        </div>

        <GameButton variant="secondary" size="md" fullWidth onClick={onBack}>
          {openedFromPause ? 'Back to Pause' : 'Done'}
        </GameButton>
      </div>

      {confirmResetStats && (
        <ConfirmDialog
          title="Reset Stats?"
          message="This clears your personal best scores and run totals across all modes. Your coins, XP, achievements, and unlocked cosmetics will remain safe."
          confirmLabel="Reset Stats"
          cancelLabel="Cancel"
          onConfirm={() => {
            setConfirmResetStats(false);
            onResetStats();
            setStatusMsg({ kind: 'ok', text: 'Gameplay statistics cleared.' });
          }}
          onCancel={() => setConfirmResetStats(false)}
        />
      )}

      {confirmResetProg && (
        <ConfirmDialog
          title="Reset All Progress?"
          message="Warning: This permanently removes all coins, XP, player level, achievements, daily rewards, unlocked blades/backgrounds, and gameplay statistics."
          confirmLabel="Delete All"
          cancelLabel="Cancel"
          onConfirm={() => {
            setConfirmResetProg(false);
            const res = onResetProgression();
            if (res.ok) {
              setStatusMsg({ kind: 'ok', text: 'All player progression has been reset.' });
            } else {
              setStatusMsg({ kind: 'error', text: res.error ?? 'Could not reset progress.' });
            }
          }}
          onCancel={() => setConfirmResetProg(false)}
        />
      )}

      {pendingImportJson && (
        <ConfirmDialog
          title="Replace Progress?"
          message="Importing this JSON backup will overwrite your current local coins, cosmetics, achievements, settings, and statistics."
          confirmLabel="Import"
          cancelLabel="Cancel"
          onConfirm={() => {
            const text = pendingImportJson;
            setPendingImportJson(null);
            const res = onImportSave(text);
            if (res.ok) {
              setStatusMsg({ kind: 'ok', text: 'Backup imported and verified.' });
            } else {
              setStatusMsg({ kind: 'error', text: res.error ?? 'Import failed.' });
            }
          }}
          onCancel={() => setPendingImportJson(null)}
        />
      )}
    </ScreenTransition>
  );
};
