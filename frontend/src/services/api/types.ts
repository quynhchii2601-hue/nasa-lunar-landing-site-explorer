/**
 * NASA Lunar South Pole Landing Site Analysis - API & Data Contract Types
 * Strict adherence to Scientific Verification guidelines and NASA PDS specifications.
 */

export type DataQualityStatus =
  | 'CONFIRMED'      // Independently certified with full coverage
  | 'CONDITIONAL'    // Dependent on explicit boundary assumptions (e.g. 12,000m ceiling)
  | 'MODEL_ONLY'     // Mathematical model output without ground truth verification
  | 'UNKNOWN'        // Data missing, occluded, or unbounded (never convert to 0)
  | 'UNRESOLVED'     // Multi-valued, conflicting, or undetermined state
  | 'DEMO'           // Synthetic test fixture, not a certified NASA result
  | 'ERROR';         // Pipeline or calculation failure

export interface ScientificResult<T = number | string | boolean | null> {
  value: T;
  unit?: string;
  status: DataQualityStatus;
  dataSource: string;
  modelVersion?: string;
  timestamp?: string;
  assumptions?: string[];
  uncertainty?: number | string | null;
  notes?: string;
}

export interface HorizonSample {
  azimuth_deg: number;
  horizon_elevation_deg: number | null;
  observer_height_m: number;
  coverage_status: 'complete' | 'unknown' | 'conditional';
}

export interface EphemerisPoint {
  time_utc: string;
  sun_az_deg: number;
  sun_el_deg: number;
  earth_az_deg: number;
  earth_el_deg: number;
}

export interface VisibilityPoint {
  time_utc: string;
  sun_visible: boolean | null;
  earth_visible: boolean | null;
  both_visible: boolean | null;
  solar_incidence_deg?: number | null;
}

export interface TerrainMetrics {
  elevation: ScientificResult<number>;
  slope: ScientificResult<number>;
  aspect: ScientificResult<number>;
  roughness_tri: ScientificResult<number>;
  terrain_risk_score: ScientificResult<number>; // [0, 1] normalized hazard
  horizon_profile: HorizonSample[];
  horizon_completeness_pct: ScientificResult<number>;
}

export interface IlluminationMetrics {
  sun_elevation: ScientificResult<number>;
  sun_visibility: ScientificResult<boolean | null>;
  illumination_duration_pct: ScientificResult<number>;
  longest_darkness_hours: ScientificResult<number>;
  solar_incidence_deg: ScientificResult<number | null>;
  timeline: VisibilityPoint[];
}

export interface CommunicationMetrics {
  earth_elevation: ScientificResult<number>;
  earth_line_of_sight: ScientificResult<boolean | null>;
  communication_duration_pct: ScientificResult<number>;
  longest_blackout_hours: ScientificResult<number>;
  timeline: VisibilityPoint[];
}

export interface McdaCriterionScore {
  id: string;
  name: string;
  raw_value: number | null;
  unit: string;
  normalized_score: number | null; // [0, 1]
  weight: number;
  is_constraint_met: boolean;
  status: DataQualityStatus;
}

export interface SuitabilityAnalysis {
  overall_mcda_score: ScientificResult<number | null>;
  is_feasible: boolean;
  feasibility_status: DataQualityStatus;
  criteria: McdaCriterionScore[];
  model_weights: Record<string, number>;
  risk_factors: {
    factor: string;
    level: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | 'UNKNOWN';
    description: string;
  }[];
  explanation: {
    strengths: string[];
    weaknesses: string[];
    critical_notes: string[];
  };
}

export interface DataQualityReport {
  dem_source: string;
  dem_resolution_m: number;
  nac_source: string;
  nac_resolution_m: number;
  ephemeris_source: string;
  coverage_extent: string;
  verification_status: DataQualityStatus;
  model_assumptions: string[];
  unknown_unresolved_parameters: string[];
  algorithm_version: string;
  data_timestamp: string;
}

export interface SiteAnalysisBundle {
  site_id: string;
  displayName: string;
  latitude_deg: number;
  longitude_deg: number;
  terrain: TerrainMetrics;
  illumination: IlluminationMetrics;
  communication: CommunicationMetrics;
  suitability: SuitabilityAnalysis;
  data_quality: DataQualityReport;
}

export interface GisLayerItem {
  id: string;
  name: string;
  category: 'IMAGERY' | 'ELEVATION' | 'ANALYSIS' | 'VECTOR';
  provider: 'NASA Moon Trek' | 'LOLA Science Team' | 'LROC Team' | 'Derived Backend';
  urlTemplate?: string;
  format: 'WMTS' | 'WMS' | 'GeoTIFF Tile' | 'Vector GeoJSON' | 'Mesh 3D';
  crs: string;
  resolution: string;
  coverage: string;
  enabled: boolean;
  opacity: number;
  isVerified: boolean;
  verificationNote: string;
}
