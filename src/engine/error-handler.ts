import type { CalcError, CursorPos, ModelId } from '../core/types';
import { MODEL_REGISTRY } from '../models/registry';

export function resolveModelError(
  model: ModelId,
  rawError: unknown,
  errorPos?: CursorPos
): CalcError {
  const msg = rawError instanceof Error ? rawError.message : String(rawError ?? 'Syntax ERROR');
  const table = MODEL_REGISTRY[model].errors;

  const knownTypes: CalcError['type'][] = [
    'Math ERROR',
    'Syntax ERROR',
    'Stack ERROR',
    'Argument ERROR',
    'Dimension ERROR',
    'Variable ERROR',
    'Range ERROR',
    "Can't Solve",
    'Time Out',
    'Circular ERROR',
  ];

  const matched = knownTypes.find((t) => msg === t) ?? 'Syntax ERROR';
  return {
    type: matched,
    message: table[matched] ?? msg,
    errorPos,
  };
}
