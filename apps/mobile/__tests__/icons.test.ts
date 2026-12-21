import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const glyphs: Record<string, number> = require('@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialIcons.json');
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.(tsx?|ts)$/.test(f) ? [p] : []; });

describe('icons', () => {
  it('every icon name used in the app exists in the Material icon font (a typo would silently render nothing on device)', () => {
    const files = [...walk(join(__dirname, '..', 'src')), ...walk(join(__dirname, '..', 'app'))];
    const found = new Map<string, string>();
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?:<Icon name|<TabIcon name|\bicon|\biconRight)\s*[=:]\s*\{?["']([a-z0-9_]+)["']/g)) found.set(m[1], f);
      for (const m of src.matchAll(/["']([a-z]+(?:_[a-z]+)+)["']/g)) if (/icon|Icon|\[\s*['"]/.test(src)) found.set(m[1], f);
    }
    const missing = [...found].filter(([n]) => !(n.replace(/_/g, '-') in glyphs) && !NOT_ICONS.has(n));
    expect(missing).toEqual([]);
    expect(found.size).toBeGreaterThan(25);
  });
});
const NOT_ICONS = new Set<string>([]);
