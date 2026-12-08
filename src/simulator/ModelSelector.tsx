import React from 'react';
import type { ModelId } from '../core/types';
import { MODEL_LIST } from '../models/registry';
import { soundEngine } from '../audio/soundEngine';

interface ModelSelectorProps {
  activeModel: ModelId;
  vertical?: boolean;
  onSelect: (model: ModelId) => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  activeModel,
  vertical = false,
  onSelect,
}) => {
  return (
    <nav
      aria-label="Calculator model switcher"
      className={`flex items-center no-scrollbar ${
        vertical
          ? 'flex-col gap-1.5 overflow-y-auto'
          : 'flex-row gap-1 overflow-x-auto min-w-0'
      }`}
    >
      {MODEL_LIST.map((bundle) => {
        const isActive = activeModel === bundle.id;
        const shortLabel = bundle.hardware.routeSlug.toUpperCase();
        return (
          <button
            key={bundle.id}
            type="button"
            data-model-tab={bundle.id}
            onClick={() => {
              soundEngine.play('modifier');
              onSelect(bundle.id);
            }}
            className={`rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center ${
              vertical
                ? 'w-11 py-1.5 text-[10px] flex-col gap-0.5'
                : 'px-2.5 py-1 text-xs gap-1.5'
            } ${
              isActive
                ? 'bg-slate-900 dark:bg-[#2a2f39] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10'
            }`}
          >
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-[2px] shrink-0"
              style={{ backgroundColor: bundle.hardware.accentColor }}
            />
            <span>{shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
};
