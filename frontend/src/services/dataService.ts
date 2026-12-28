import { CandidateSite, EphemerisEntry, TerrainDemData } from '../types';
import { assetUrl } from './assetUrl';

let cachedCandidates: CandidateSite[] | null = null;
let cachedEphemeris: Record<string, Record<string, EphemerisEntry>> | null = null;
let cachedTerrain: TerrainDemData | null = null;

export async function fetchCandidates(): Promise<CandidateSite[]> {
  if (cachedCandidates) return cachedCandidates;
  try {
    const res = await fetch(assetUrl('data/candidates.json'));
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    cachedCandidates = data;
    return data;
  } catch (err) {
    console.error('Failed to load candidates:', err);
    return [];
  }
}

export async function fetchEphemeris(): Promise<Record<string, Record<string, EphemerisEntry>>> {
  if (cachedEphemeris) return cachedEphemeris;
  try {
    const res = await fetch(assetUrl('data/ephemeris.json'));
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = await res.json();
    cachedEphemeris = data;
    return data;
  } catch (err) {
    console.error('Failed to load ephemeris:', err);
    return {};
  }
}

export async function fetchTerrainDem(): Promise<TerrainDemData | null> {
  if (cachedTerrain) return cachedTerrain;
  try {
    // Attempt high-res 384x384 DEM first
    const res = await fetch(assetUrl('data/terrain_dem_384.json'));
    if (res.ok) {
      const data = await res.json();
      cachedTerrain = data;
      return data;
    }
    // Fallback to 256x256
    const res256 = await fetch(assetUrl('data/terrain_dem_256.json'));
    if (!res256.ok) throw new Error(`HTTP error ${res256.status}`);
    const data256 = await res256.json();
    cachedTerrain = data256;
    return data256;
  } catch (err) {
    console.error('Failed to load DEM:', err);
    return null;
  }
}

export function getEphemerisForSiteTime(
  ephemData: Record<string, Record<string, EphemerisEntry>> | null,
  siteId: string,
  timeUtc: string
): EphemerisEntry | null {
  if (!ephemData || !ephemData[siteId]) return null;
  // Try exact match or nearest
  const siteTimes = ephemData[siteId];
  if (siteTimes[timeUtc]) return siteTimes[timeUtc];
  
  // If exact not found, take first available or format ISO
  const keys = Object.keys(siteTimes);
  if (keys.length === 0) return null;
  
  // Look for key that matches date prefix
  const datePrefix = timeUtc.split('T')[0];
  const found = keys.find(k => k.startsWith(datePrefix));
  return found ? siteTimes[found] : siteTimes[keys[0]];
}
