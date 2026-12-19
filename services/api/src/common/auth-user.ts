import { RoleKey } from '../generated/prisma/client';

export interface AuthUser {
  id: string;
  organizationId: string;
  role: RoleKey;
  permissions: ReadonlySet<string>;
  /** Buildings the user is explicitly assigned to. */
  buildingIds: string[];
  /** Org-wide scope (admins / safety managers who cover every building). */
  allBuildings: boolean;
}

export function canAccessBuilding(user: AuthUser, buildingId: string): boolean {
  return user.allBuildings || user.buildingIds.includes(buildingId);
}
