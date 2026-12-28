export interface PlanConstraints {
  min_sun_ratio_pct: number;
  min_earth_ratio_pct: number;
  max_slope_deg: number;
  max_tri_value: number;
  max_dark_hours: number;
  max_comm_gap_hours: number;
}

export interface PlanRow {
  site_id: string;
  landing_time_utc: string;
  end_time_utc: string;
  mission_hours: number;
  sun_ratio_pct: number;
  earth_ratio_pct: number;
  both_ratio_pct: number;
  max_dark_hours: number;
  max_comm_gap_hours: number;
  slope_deg: number;
  tri_value: number;
  mcda_score: number;
  latitude_deg: number;
  longitude_deg: number;
}

export interface PlanResult {
  status: 'ranked' | 'unknown' | 'no_feasible';
  result_class: string;
  strict_certified: false;
  assumptions: string[];
  notice?: string;
  reason?: string;
  ranking: PlanRow[];
  feasible_count: number;
  requested_count: number;
  evaluated_count: number;
  blocked_count: number;
  mission_hours?: number;
  step_minutes?: number;
  search_step_minutes?: number;
  start_utc?: string;
  end_utc?: string;
  constraints?: PlanConstraints;
  blocked: {site_id: string; landing_time_utc: string; reason: string}[];
  rejected: {site_id: string; landing_time_utc: string; rejection_reasons: string[]}[];
}

export interface PlannerConfig {
  online_enabled: boolean;
  cached_coverage_utc: [string, string];
  cached_step_minutes: number;
  sites: {site_id: string}[];
}

export interface PlannerJob {
  job_id: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  message?: string;
  error?: string;
  result?: PlanResult;
}

export async function plannerApi<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/planner/${path}`, options);
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); } catch {
    throw new Error('Chưa kết nối được bộ tính lịch. Hãy khởi chạy planner API theo hướng dẫn backend.');
  }
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data as T;
}
