import React from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import type { ModelId } from '../core/types';
import { MODEL_LIST, MODEL_REGISTRY } from '../models/registry';
import { soundEngine } from '../audio/soundEngine';

interface ModelSelectorProps {
  activeModel: ModelId;
  vertical?: boolean;
  mobileDropdown?: boolean;
  onSelect: (model: ModelId) => void;
  onOpenMobileMenu?: () => void;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  activeModel,
  vertical = false,
  mobileDropdown = false,
  onSelect,
  onOpenMobileMenu,
}) => {
  const activeBundle = MODEL_REGISTRY[activeModel];

  // Mobile portrait view: display clickable calculator name to switch models
  if (mobileDropdown && !vertical) {
    return (
      <button
        type="button"
        data-mobile-model-trigger="true"
        aria-label="Change calculator model"
        aria-haspopup="dialog"
        onClick={() => {
          soundEngine.play('modifier');
          onOpenMobileMenu?.();
        }}
        className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-left bg-slate-100/90 dark:bg-white/8 hover:bg-slate-200/80 dark:hover:bg-white/14 border border-slate-300/70 dark:border-white/10 transition-colors min-w-0 max-w-[175px] cursor-pointer"
      >
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-[2px] shrink-0"
          style={{ backgroundColor: activeBundle.hardware.accentColor }}
        />
        <span className="text-xs font-bold tracking-tight text-slate-900 dark:text-white truncate">
          {activeBundle.hardware.brandName} {activeBundle.hardware.routeSlug.toUpperCase()}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
      </button>
    );
  }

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
            className={`rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 flex items-center justify-center cursor-pointer ${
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

interface ModelPickerModalProps {
  open: boolean;
  activeModel: ModelId;
  onSelect: (model: ModelId) => void;
  onClose: () => void;
}

export const ModelPickerModal: React.FC<ModelPickerModalProps> = ({
  open,
  activeModel,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Select Calculator Model"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#171a20] border border-slate-200 dark:border-white/10 p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-200 dark:border-white/10">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Choose Calculator Model
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Switch hardware, display &amp; mode set
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model picker"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {MODEL_LIST.map((bundle) => {
            const isActive = activeModel === bundle.id;
            const fnCount = bundle.hardware.functionsCount
              ? `${bundle.hardware.functionsCount}${bundle.id === '991cw' ? '+' : ''} functions`
              : '';
            const modeSummary =
              bundle.display.engine === 'CW'
                ? `${bundle.modes.length} apps · Hi-Res 4-shade LCD`
                : `${bundle.modes.length} modes · Natural-V.P.A.M.`;

            return (
              <button
                key={bundle.id}
                type="button"
                data-model-option={bundle.id}
                onClick={() => {
                  soundEngine.play('modifier');
                  onSelect(bundle.id);
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left border transition-all cursor-pointer ${
                  isActive
                    ? 'border-amber-500/70 bg-amber-500/10 dark:bg-amber-500/15'
                    : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/4 hover:bg-slate-100 dark:hover:bg-white/8'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="w-3 h-9 rounded-full shrink-0"
                    style={{ backgroundColor: bundle.hardware.accentColor }}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {bundle.hardware.brandName} {bundle.hardware.modelCode}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {fnCount ? `${fnCount} · ${modeSummary}` : modeSummary}
                    </div>
                  </div>
                </div>
                {isActive && (
                  <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
