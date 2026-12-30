import React, { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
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
  onResetStats,
  onResetProgression,
  onBack,
}) => {
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [confirmResetProg, setConfirmResetProg] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const vibrationAvailable = isVibrationSupported();

  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({
      ...settings,
      [key]: value,
    });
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

          {/* Separate Resets: Statistics vs Full Progression */}
          <GamePanel className="flex flex-col gap-3 divide-y divide-[#fff0d6]/12">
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

            <div className={`${statusMsg ? 'pt-3 ' : ''}flex items-center justify-between gap-3`}>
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
    </ScreenTransition>
  );
};
