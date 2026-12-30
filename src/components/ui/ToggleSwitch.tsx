import React from 'react';

interface ToggleSwitchProps {
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  id,
  label,
  description,
  checked,
  disabled = false,
  onChange,
}) => (
  <div className="w-full flex items-center justify-between gap-4 py-1">
    <div className="flex flex-col text-left min-w-0">
      <label
        htmlFor={id}
        className={`text-[15px] font-bold leading-snug ${
          disabled ? 'text-[#fff0d6]/45' : 'text-[#fff0d6]'
        }`}
      >
        {label}
      </label>
      {description && (
        <span className="text-xs leading-snug text-[#fff0d6]/65 mt-0.5">{description}</span>
      )}
    </div>

    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.currentTarget.blur();
        if (!disabled) onChange(!checked);
      }}
      className={`fsr-btn relative shrink-0 w-[56px] h-[34px] rounded-full border p-[3px] flex items-center cursor-pointer disabled:cursor-not-allowed disabled:opacity-45 ${
        checked
          ? 'bg-[#a8d94a] border-[#d9f39a]/60'
          : 'bg-[#241710] border-[#fff0d6]/24'
      }`}
    >
      <span
        aria-hidden="true"
        className={`block w-[26px] h-[26px] rounded-full bg-[#fff0d6] shadow-[0_2px_4px_rgba(0,0,0,0.45)] transition-transform duration-150 ${
          checked ? 'translate-x-[22px]' : 'translate-x-0'
        }`}
      />
      <span className="sr-only">{checked ? 'On' : 'Off'}</span>
    </button>
  </div>
);
