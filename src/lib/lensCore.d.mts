import type { LayerState, Lens, Toggle } from '../types';

export const LENSES: { id: Lens; label: string }[];
export const LENS_CHIPS: { id: Lens; label: string }[];
export const LENS_DEFAULTS: Record<Lens, Toggle[]>;
export const TOGGLES: Toggle[];
export function normalizeLens(lens: unknown): Lens;
export function isOn(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined, t: Toggle): boolean;
export function setToggle(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined, t: Toggle, on: boolean): Partial<Record<Toggle, boolean>>;
export function changedCount(lens: Lens, extra: Partial<Record<Toggle, boolean>> | undefined): number;
export function resolveLayers(state: LayerState): LayerState;
export function layerCount(t: Toggle, counts: Record<string, number> | undefined, ships: number | null): string | null;
