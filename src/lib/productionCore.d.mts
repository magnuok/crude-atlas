import type { DataDrivenPropertyValueSpecification, ExpressionSpecification } from 'maplibre-gl';

export const KBOED: number;
export const isPart: ExpressionSpecification;
export const PART_LABELS_FROM: number;
export function fieldRadius(v?: unknown): ExpressionSpecification;
export function hubRadius(): ExpressionSpecification;
export const HUB_TEXT: number;
export function hubLabelOffset(): ExpressionSpecification;
export function basinRadius(): ExpressionSpecification;
export function circleShown(): ExpressionSpecification;
export function productionFill(wrap?: (v: unknown) => unknown): ExpressionSpecification;
export function nameSize(): ExpressionSpecification;
export function markLabelAnchor(always?: boolean): DataDrivenPropertyValueSpecification<'top' | 'center'>;
export function markLabelOffset(always?: boolean): ExpressionSpecification;
export function productionText(): ExpressionSpecification;
export const BASIN_TEXT: [number, number][];
export function basinLabelOffsets(basins: { id: string; kboed: number }[]): ExpressionSpecification;
