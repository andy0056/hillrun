import { renderArt, type ArtSpec } from './ArtKit';
import { runnerArt } from './runnerArt';
import { hazardArt } from './hazardArt';
import { pickupArt } from './pickupArt';
import { sceneryArt } from './sceneryArt';

export interface ArtGroup { name: string; specs: () => ArtSpec[] }

export const ART_GROUPS: ArtGroup[] = [
  { name: 'runner', specs: runnerArt },
  { name: 'hazard', specs: hazardArt },
  { name: 'pickup', specs: pickupArt },
  { name: 'scenery', specs: sceneryArt },
];

export function allArt(): ArtSpec[] {
  return ART_GROUPS.flatMap(g => g.specs());
}

let specsByKey: Map<string, ArtSpec> | null = null;

/**
 * Paints one texture's art afresh at `scale` device pixels per unit, so it stays
 * sharp however large it is shown (share cards, brand images). Null for a key
 * that has no art spec.
 */
export function paintArt(key: string, scale: number): HTMLCanvasElement | null {
  specsByKey ??= new Map(allArt().map(s => [s.key, s]));
  const spec = specsByKey.get(key);
  return spec ? renderArt({ ...spec, scale }) : null;
}
