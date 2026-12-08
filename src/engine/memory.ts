import type { ExactResult, ModelId, VariableName } from '../core/types';

export interface MemoryBank {
  ans: ExactResult;
  preAns: ExactResult;
  vars: Record<VariableName, number>;
}

export const MEMORY_VARIABLES: VariableName[] = ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'];

export function createEmptyMemoryBank(): MemoryBank {
  return {
    ans: { kind: 'rational', numeric: 0, num: 0, den: 1 },
    preAns: { kind: 'rational', numeric: 0, num: 0, den: 1 },
    vars: { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0 },
  };
}

export function storeVariable(
  vars: Record<VariableName, number>,
  name: VariableName,
  value: number
): Record<VariableName, number> {
  return { ...vars, [name]: value };
}

export function accumulateM(
  vars: Record<VariableName, number>,
  delta: number
): Record<VariableName, number> {
  return { ...vars, M: (vars.M ?? 0) + delta };
}

const MODEL_STORE_PREFIX = 'scicalc_model_store_v3_';

export function readModelStorage<T>(model: ModelId): T | null {
  try {
    const raw = localStorage.getItem(MODEL_STORE_PREFIX + model);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function writeModelStorage<T>(model: ModelId, payload: T): void {
  try {
    localStorage.setItem(MODEL_STORE_PREFIX + model, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}
