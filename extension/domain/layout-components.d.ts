/** @aiPurpose Publish the palette registry contract without coupling consumers to inferred object keys. */
export interface LayoutComponent { type: string; label: string; width: number; height: number }
export const DEFAULT_SIZES: Record<string, { width: number; height: number }>;
export const COMPONENT_REGISTRY: { section: string; items: LayoutComponent[] }[];
export const COMPONENT_MAP: Record<string, LayoutComponent>;
export const LAYOUT_CATEGORIES: string[];
export const LAYOUT_COMPONENT_KINDS: Set<string>;
export const LAYOUT_CONTAINER_KINDS: Set<string>;
