import { CandidateSite } from '../../types';
import { fetchCandidates } from '../dataService';

export async function getCandidateSites(): Promise<CandidateSite[]> {
  const sites = await fetchCandidates();
  return sites;
}

export async function getCandidateSiteById(siteId: string): Promise<CandidateSite | null> {
  const sites = await getCandidateSites();
  return sites.find(s => s.site_id === siteId) || null;
}
