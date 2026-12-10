import React from 'react';

interface ProgressiveSliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  formatValue?: (val: number) => string;
  ticks?: { value: number; label: string }[];
  onChange: (value: number) => void;
  disabled?: boolean;
}

export const ProgressiveSlider: React.FC<ProgressiveSliderProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  formatValue,
  ticks,
  onChange,
  disabled = false,
}) => {
  const pct = max === min ? 0 : Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
  const displayValue = formatValue ? formatValue(value) : `${value}${unit ? ` ${unit}` : ''}`;

  return (
    <div className={`space-y-2 ${disabled ? 'opacity-50 pointer-events-none' : ''}`}>
      <div className="flex items-center justify-between gap-2">
        <label className="text-[13px] font-semibold text-slate-800 leading-tight">{label}</label>
        <span className="font-mono-num text-[13px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md whitespace-nowrap shrink-0">
          {displayValue}
        </span>
      </div>

      <div className="relative flex items-center py-1">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="studio-slider"
          style={{
            background: `linear-gradient(to right, #059669 0%, #059669 ${pct}%, #d1fae5 ${pct}%, #d1fae5 100%)`,
          }}
        />
      </div>

      {ticks && ticks.length > 0 && (
        <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 px-0.5">
          {ticks.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => onChange(t.value)}
              className="hover:text-emerald-700 transition-colors cursor-pointer"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
