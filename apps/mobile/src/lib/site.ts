import { shortName } from './location';

export function assignedSiteLabel(user: { department: { buildingName: string; floorName: string; name: string } | null; buildings: { name: string }[] }) {
  if (user.department) return [user.department.buildingName, user.department.floorName, user.department.name].map(shortName).join(' • ');
  return user.buildings[0] ? shortName(user.buildings[0].name) : 'No site assigned';
}
