/** Names in the data look like "Building A — Main Assembly"; the designs show the short form "Building A". */
export const shortName = (s: string) => s.split(' — ')[0];
export const shortBreadcrumb = (breadcrumb: string) => breadcrumb.split(' • ').map(shortName).join(' • ');
/** "Zone 02 — Conveyor Line 3" -> "Conveyor Line 3" (falls back to the zone name). */
export function zoneDetail(breadcrumb: string): string {
  const zone = breadcrumb.split(' • ').pop() ?? '';
  return zone.includes(' — ') ? zone.split(' — ').slice(1).join(' — ') : zone;
}
export const incidentTitle = (categoryLabel: string, breadcrumb: string) => {
  const d = zoneDetail(breadcrumb);
  return d ? `${categoryLabel} — ${d}` : categoryLabel;
};
