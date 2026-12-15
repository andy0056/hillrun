import type { ArtSpec } from './ArtKit';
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
