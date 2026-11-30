import siteText from '../../../data/cp/site.json?raw';
import { EMPTY_CP_SITE, parseCpSite, serializeCpSite, type CpSite } from './site-data';

// data/cp/site.json is written only by the ingest bot PR. A parse error fails the build.
let loaded: CpSite | undefined;
export function loadCpSite(): CpSite {
  loaded ??= parseCpSite(siteText);
  return loaded;
}

const SEED_TEXT = serializeCpSite(EMPTY_CP_SITE);

// True while data/cp/site.json is still the 13b seed, i.e. before the first real pull. The build gate is off until then,
// so merging bundle B changes nothing visible, whether or not cue-ai is live.
export function isUnpulledSeed(cp: CpSite): boolean {
  return serializeCpSite(cp) === SEED_TEXT;
}
