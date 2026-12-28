export type TabPage = 'home' | 'map2d' | 'terrain3d' | 'time' | 'mcda' | 'data';

export type CameraPreset = 'oblique' | 'top' | 'surface' | 'reset';

export type ExplorationViewMode = 'ORBITAL_VIEW' | 'SOUTH_POLE_VIEW' | 'SURFACE_VIEW';

export interface CandidateSite {
  site_id: string;
  displayName: string;
  latitude_deg: number;
  longitude_deg: number;
  height_m: number;
  slope_deg: number;
  aspect_deg: number;
  tri_value: number;
  tri_method: string;
  row?: number;
  column?: number;
  x_m?: number;
  y_m?: number;
  slope_max_deg?: number;
  tri_mean_m?: number;
  scene_x: number;
  scene_y: number;
  scene_y_base?: number;
  scene_z: number;
  ranking_sample?: {
    landing_time_utc: string;
    sun_ratio_pct: number;
    earth_ratio_pct: number;
    both_ratio_pct: number;
    max_dark_hours: number;
    max_comm_gap_hours: number;
    mcda_score: number | null;
  };
}

export interface EphemerisEntry {
  sun_az_deg: number;
  sun_el_deg: number;
  earth_az_deg: number;
  earth_el_deg: number;
}

export interface TerrainDemData {
  width: number;
  height: number;
  min_elevation_m: number;
  max_elevation_m: number;
  mean_elevation_m: number;
  bounds: [number, number, number, number];
  width_m: number;
  height_m: number;
  horizontal_scale?: number;
  elevations: number[][];
}

export interface AppState {
  currentPage: TabPage;
  selectedSiteId: string;
  landingTimeUtc: string;
  missionDurationHours: number;
  timeStepMinutes: number;
  isAnalyzing: boolean;
  terrainLayer: 'lroc' | 'elevation';
  verticalExaggeration: number;
  showLabels: boolean;
  showCompass: boolean;
}
