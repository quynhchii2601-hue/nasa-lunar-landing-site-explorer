import { create } from 'zustand';
import { CandidateSite, EphemerisEntry, TerrainDemData } from '../types';
import { GisLayerItem } from '../services/api/types';
import { INITIAL_GIS_LAYERS } from '../services/api/layersApi';

export type AppPage = 'home' | 'explorer' | 'planner' | 'analysis' | 'compare' | 'data';
export type Explorer3DMode = 'ORBITAL_VIEW' | 'SOUTH_POLE_VIEW' | 'SURFACE_VIEW' | 'GLOBE_CESIUM';


interface AppState {
  // Navigation
  currentPage: AppPage;
  setCurrentPage: (page: AppPage) => void;

  // Data
  candidates: CandidateSite[];
  setCandidates: (candidates: CandidateSite[]) => void;
  selectedSiteId: string;
  setSelectedSiteId: (siteId: string) => void;
  comparedSiteIds: string[];
  toggleComparedSiteId: (siteId: string) => void;
  setComparedSiteIds: (ids: string[]) => void;

  // Time & Simulation
  landingTimeUtc: string;
  setLandingTimeUtc: (timeUtc: string) => void;
  missionDurationHours: number;
  setMissionDurationHours: (hours: number) => void;
  timeStepMinutes: number;
  setTimeStepMinutes: (minutes: number) => void;
  timeDisplayMode: 'UTC' | 'LOCAL';
  setTimeDisplayMode: (mode: 'UTC' | 'LOCAL') => void;
  isSimulating: boolean;
  setIsSimulating: (simulating: boolean) => void;
  simulationSpeed: number;
  setSimulationSpeed: (speed: number) => void;

  // 3D Geospatial Explorer
  viewMode: Explorer3DMode;
  setViewMode: (mode: Explorer3DMode) => void;
  verticalExaggeration: number;
  setVerticalExaggeration: (factor: number) => void;
  activeTerrainLayer: 'lroc' | 'elevation' | 'slope';
  setActiveTerrainLayer: (layer: 'lroc' | 'elevation' | 'slope') => void;
  showLabels: boolean;
  setShowLabels: (show: boolean) => void;

  // Distance Measurement Tool
  isMeasurementMode: boolean;
  setIsMeasurementMode: (active: boolean) => void;
  measurementPoints: { lat: number; lon: number }[];
  addMeasurementPoint: (pt: { lat: number; lon: number }) => void;
  clearMeasurement: () => void;
  measuredDistanceM: number | null;
  setMeasuredDistanceM: (dist: number | null) => void;

  // Modals & Panels
  isDataLayersOpen: boolean;
  setIsDataLayersOpen: (open: boolean) => void;
  isSettingsOpen: boolean;
  setIsSettingsOpen: (open: boolean) => void;

  // GIS Layers
  gisLayers: GisLayerItem[];
  toggleGisLayer: (layerId: string) => void;
  setGisLayerOpacity: (layerId: string, opacity: number) => void;

  // Moon Trek Settings
  useLiveMoonTrek: boolean;
  setUseLiveMoonTrek: (useLive: boolean) => void;

  // Cached assets
  terrainDem: TerrainDemData | null;
  setTerrainDem: (dem: TerrainDemData | null) => void;
  ephemerisMap: Record<string, Record<string, EphemerisEntry>> | null;
  setEphemerisMap: (map: Record<string, Record<string, EphemerisEntry>> | null) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  currentPage: 'home',
  setCurrentPage: (page) => set({ currentPage: page }),

  candidates: [],
  setCandidates: (candidates) => set({ candidates }),
  selectedSiteId: 'SITE04_R1641_C86',
  setSelectedSiteId: (selectedSiteId) => set({ selectedSiteId }),
  comparedSiteIds: ['SITE04_R1641_C86', 'SITE04_R2851_C966', 'SITE04_R2081_C1281'],
  toggleComparedSiteId: (siteId) => {
    const current = get().comparedSiteIds;
    if (current.includes(siteId)) {
      if (current.length > 1) {
        set({ comparedSiteIds: current.filter((id) => id !== siteId) });
      }
    } else {
      set({ comparedSiteIds: [...current, siteId] });
    }
  },
  setComparedSiteIds: (ids) => set({ comparedSiteIds: ids }),

  landingTimeUtc: '2026-11-21T00:00:00Z',
  setLandingTimeUtc: (landingTimeUtc) => set({ landingTimeUtc }),
  missionDurationHours: 168,
  setMissionDurationHours: (missionDurationHours) => set({ missionDurationHours }),
  timeStepMinutes: 30,
  setTimeStepMinutes: (timeStepMinutes) => set({ timeStepMinutes }),
  timeDisplayMode: 'UTC',
  setTimeDisplayMode: (timeDisplayMode) => set({ timeDisplayMode }),
  isSimulating: false,
  setIsSimulating: (isSimulating) => set({ isSimulating }),
  simulationSpeed: 1,
  setSimulationSpeed: (simulationSpeed) => set({ simulationSpeed }),

  viewMode: 'ORBITAL_VIEW',
  setViewMode: (viewMode) => set({ viewMode }),
  verticalExaggeration: 1.0,
  setVerticalExaggeration: (verticalExaggeration) => set({ verticalExaggeration }),
  activeTerrainLayer: 'lroc',
  setActiveTerrainLayer: (activeTerrainLayer) => set({ activeTerrainLayer }),
  showLabels: true,
  setShowLabels: (showLabels) => set({ showLabels }),

  isMeasurementMode: false,
  setIsMeasurementMode: (isMeasurementMode) => set({ isMeasurementMode, measurementPoints: [], measuredDistanceM: null }),
  measurementPoints: [],
  addMeasurementPoint: (pt) => {
    const current = get().measurementPoints;
    if (current.length >= 2) {
      set({ measurementPoints: [pt], measuredDistanceM: null });
      return;
    }
    const points = [...current, pt];
    let dist: number | null = null;
    if (points.length === 2) {
      const p1 = points[0];
      const p2 = points[1];
      const R = 1737400; // Moon radius in meters
      const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
      const dLon = ((p2.lon - p1.lon) * Math.PI) / 180;
      const lat1 = (p1.lat * Math.PI) / 180;
      const lat2 = (p2.lat * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
      dist = Math.round(R * c);
    }
    set({ measurementPoints: points, measuredDistanceM: dist });
  },
  clearMeasurement: () => set({ measurementPoints: [], measuredDistanceM: null }),
  measuredDistanceM: null,
  setMeasuredDistanceM: (measuredDistanceM) => set({ measuredDistanceM }),

  isDataLayersOpen: false,
  setIsDataLayersOpen: (isDataLayersOpen) => set({ isDataLayersOpen }),
  isSettingsOpen: false,
  setIsSettingsOpen: (isSettingsOpen) => set({ isSettingsOpen }),

  gisLayers: INITIAL_GIS_LAYERS,
  toggleGisLayer: (layerId) => {
    set({
      gisLayers: get().gisLayers.map((l) =>
        l.id === layerId ? { ...l, enabled: !l.enabled } : l
      ),
    });
  },
  setGisLayerOpacity: (layerId, opacity) => {
    set({
      gisLayers: get().gisLayers.map((l) =>
        l.id === layerId ? { ...l, opacity } : l
      ),
    });
  },

  useLiveMoonTrek: true,
  setUseLiveMoonTrek: (useLiveMoonTrek) => set({ useLiveMoonTrek }),

  terrainDem: null,
  setTerrainDem: (terrainDem) => set({ terrainDem }),
  ephemerisMap: null,
  setEphemerisMap: (ephemerisMap) => set({ ephemerisMap }),
}));
