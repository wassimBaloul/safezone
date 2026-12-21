import AsyncStorage from '@react-native-async-storage/async-storage';
import { api, ApiError } from '@/api/client';
import type { TreeBuilding } from '@/api/types';

const KEY = 'sz.tree';
/** The building/floor/department/zone list is cached so a worker can still FILL IN a report while offline. */
export async function loadTree(): Promise<{ tree: TreeBuilding[]; fromCache: boolean }> {
  try {
    const tree = await api.get<TreeBuilding[]>('/locations/tree');
    await AsyncStorage.setItem(KEY, JSON.stringify(tree));
    return { tree, fromCache: false };
  } catch (e) {
    if (e instanceof ApiError && e.isNetwork) {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) return { tree: JSON.parse(raw) as TreeBuilding[], fromCache: true };
    }
    throw e;
  }
}

export interface Selection { buildingId?: string; floorId?: string; departmentId?: string; zoneId?: string }
export function breadcrumbFor(tree: TreeBuilding[], s: Selection): string | null {
  const b = tree.find((x) => x.id === s.buildingId); const f = b?.floors.find((x) => x.id === s.floorId);
  const d = f?.departments.find((x) => x.id === s.departmentId); const z = d?.zones.find((x) => x.id === s.zoneId);
  return b && f && d && z ? [b.name, f.name, d.name, z.name].join(' • ') : null;
}
/** Resolve a full selection from only a zone id (used after a QR scan). */
export function selectionForZone(tree: TreeBuilding[], zoneId: string): Selection | null {
  for (const b of tree) for (const f of b.floors) for (const d of f.departments) if (d.zones.some((z) => z.id === zoneId)) return { buildingId: b.id, floorId: f.id, departmentId: d.id, zoneId };
  return null;
}
