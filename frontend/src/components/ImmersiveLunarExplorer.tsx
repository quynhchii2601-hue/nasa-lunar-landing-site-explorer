import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  Eye,
  Mountain,
  Globe,
  RotateCcw,
  Target,
  Footprints,
  ChevronRight,
  Layers,
  MapPin,
  Maximize2,
  ZoomIn,
  Sliders,
  Ruler,
} from 'lucide-react';
import { CandidateSite, EphemerisEntry, TerrainDemData, ExplorationViewMode } from '../types';
import { useAppStore } from '../store/useAppStore';
import { assetUrl } from '../services/assetUrl';

interface ImmersiveLunarExplorerProps {
  terrainData: TerrainDemData | null;
  candidates: CandidateSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  ephemeris: EphemerisEntry | null;
  landingTimeUtc: string;
  terrainLayer: 'lroc' | 'elevation';
  onSelectLayer: (layer: 'lroc' | 'elevation') => void;
  verticalExaggeration: number;
  onSelectExaggeration: (factor: number) => void;
  showLabels: boolean;
  onToggleLabels: () => void;
  flyToTarget?: { lat: number; lon: number } | null;
  initialMode?: ExplorationViewMode;
  onNavigateToTerrain?: () => void;
}

interface LocalDemData {
  width: number;
  height: number;
  pixel_size_m: number;
  width_m: number;
  height_m: number;
  min_elevation_m: number;
  max_elevation_m: number;
  elevations: number[][];
}

export const ImmersiveLunarExplorer: React.FC<ImmersiveLunarExplorerProps> = ({
  terrainData,
  candidates,
  selectedSiteId,
  onSelectSite,
  ephemeris,
  landingTimeUtc,
  terrainLayer,
  onSelectLayer,
  verticalExaggeration,
  onSelectExaggeration,
  showLabels,
  onToggleLabels,
  flyToTarget,
  initialMode = 'ORBITAL_VIEW',
  onNavigateToTerrain,
}) => {
  const {
    isMeasurementMode,
    measurementPoints,
    addMeasurementPoint,
    clearMeasurement,
    setMeasuredDistanceM,
  } = useAppStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  // Active Exploration View Mode (ORBITAL_VIEW -> SOUTH_POLE_VIEW -> SURFACE_VIEW)
  const [viewMode, setViewMode] = useState<ExplorationViewMode>(initialMode);
  const viewModeRef = useRef<ExplorationViewMode>(viewMode);
  const [activeSiteId, setActiveSiteId] = useState<string | null>(null);
  // The renderer lives for the lifetime of the canvas; read current React data through refs.
  const liveDataRef = useRef({ ephemeris, candidates, selectedSiteId, selectedCandidate: null as CandidateSite | null, isAutoPanning: false, getHeight: (_x: number, _z: number): number => 0 });
  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    if (initialMode && initialMode !== viewMode) {
      setViewMode(initialMode);
    }
  }, [initialMode]);

  const isMeasurementModeRef = useRef<boolean>(isMeasurementMode);
  useEffect(() => {
    isMeasurementModeRef.current = isMeasurementMode;
  }, [isMeasurementMode]);

  const isCoordinateFlightActiveRef = useRef<boolean>(false);

  const measurementPointsRef = useRef(measurementPoints);
  useEffect(() => {
    measurementPointsRef.current = measurementPoints;
  }, [measurementPoints]);

  const measureGroupRef = useRef<THREE.Group | null>(null);
  const searchPinRef = useRef<THREE.Group | null>(null);

  // Local 5m LOLA DEM Data State (Tier 3)
  const [localDem, setLocalDem] = useState<LocalDemData | null>(null);

  // Three.js Scene References
  const moonGlobeRef = useRef<THREE.Mesh | null>(null);
  const moonGroupRef = useRef<THREE.Group | null>(null);
  const regionalTerrainRef = useRef<THREE.Mesh | null>(null);
  const localTerrainRef = useRef<THREE.Mesh | null>(null);
  const terrainGroupRef = useRef<THREE.Group | null>(null);
  const pinsGroupRef = useRef<THREE.Group | null>(null);
  const latRingsGroupRef = useRef<THREE.Group | null>(null);
  const surfaceLandingGroupRef = useRef<THREE.Group | null>(null);

  // Celestial 3D Objects & Lights
  const sunGroupRef = useRef<THREE.Group | null>(null);
  const earthGroupRef = useRef<THREE.Group | null>(null);
  const earthMeshRef = useRef<THREE.Mesh | null>(null);
  const earthCloudRef = useRef<THREE.Mesh | null>(null);
  const sunDiscRef = useRef<THREE.Mesh | null>(null);
  const diagramGroupRef = useRef<THREE.Group | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);

  // Surface First-Person Exploration State
  const [isAutoPanning, setIsAutoPanning] = useState<boolean>(false);
  const [cameraHeadingDeg, setCameraHeadingDeg] = useState<number>(172);
  const [showLanderScale, setShowLanderScale] = useState<boolean>(true);
  const [isWireframe, setIsWireframe] = useState<boolean>(false);

  // Celestial Occlusion State (checked dynamically by raycasting against terrain)
  const [isSunOccluded, setIsSunOccluded] = useState<boolean>(false);
  const [isEarthOccluded, setIsEarthOccluded] = useState<boolean>(false);

  // Selected candidate helper
  const selectedCandidate = useMemo(() => {
    return candidates.find((c) => c.site_id === selectedSiteId) || candidates[0] || null;
  }, [candidates, selectedSiteId]);

  // First-Person Walk Controls State (FPS mode ~1.7m above LOLA DEM ground)
  const surfaceState = useRef<{
    yaw: number;
    pitch: number;
    isDragging: boolean;
    lastMouseX: number;
    lastMouseY: number;
    moveForward: boolean;
    moveBackward: boolean;
    moveLeft: boolean;
    moveRight: boolean;
    isSprinting: boolean;
    playerPos: THREE.Vector3;
    eyeHeight: number; // in Three.js units (0.0025 units/m -> 0.00425 = ~1.7m)
  }>({
    yaw: (171.5 * Math.PI) / 180, // Facing South/SSE towards Horizons Sun azimuth
    pitch: 0.02,
    isDragging: false,
    lastMouseX: 0,
    lastMouseY: 0,
    moveForward: false,
    moveBackward: false,
    moveLeft: false,
    moveRight: false,
    isSprinting: false,
    playerPos: new THREE.Vector3(-18.919, 2.16, 0.519),
    eyeHeight: 0.00425, // 1.7m human eye level above ground
  });

  // Camera Animation State (smooth cinematic flight transitions)
  const cameraAnimRef = useRef<{
    startTime: number;
    duration: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    isAnimating: boolean;
    onComplete?: () => void;
  }>({
    startTime: 0,
    duration: 1000,
    startPos: new THREE.Vector3(),
    endPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    isAnimating: false,
  });

  // Screen-Space 2D Label Projections
  const [projectedMarkers, setProjectedMarkers] = useState<{
    c86: { x: number; y: number; visible: boolean };
    southPole: { x: number; y: number; visible: boolean };
    shackleton: { x: number; y: number; visible: boolean };
    sun: { x: number; y: number; visible: boolean };
    earth: { x: number; y: number; visible: boolean };
    moonCenter: { x: number; y: number; visible: boolean };
    sunRayMid: { x: number; y: number; visible: boolean };
    moonRayMid: { x: number; y: number; visible: boolean };
    landerTag: { x: number; y: number; visible: boolean };
    candidates: Array<{ id: string; name: string; x: number; y: number; visible: boolean; isSelected: boolean }>;
  }>({
    c86: { x: 0, y: 0, visible: false },
    southPole: { x: 0, y: 0, visible: false },
    shackleton: { x: 0, y: 0, visible: false },
    sun: { x: 0, y: 0, visible: false },
    earth: { x: 0, y: 0, visible: false },
    moonCenter: { x: 0, y: 0, visible: false },
    sunRayMid: { x: 0, y: 0, visible: false },
    moonRayMid: { x: 0, y: 0, visible: false },
    landerTag: { x: 0, y: 0, visible: false },
    candidates: [],
  });

  // Preloaded Textures Cache
  const textures = useRef<{
    globe: THREE.Texture | null;
    lroc: THREE.Texture | null;
    elevation: THREE.Texture | null;
    normal: THREE.Texture | null;
    detailNormal: THREE.Texture | null;
  }>({ globe: null, lroc: null, elevation: null, normal: null, detailNormal: null });

  // Occlusion & Marker Throttling Refs (Prevents main thread React state lockup)
  const isSunOccludedRef = useRef(false);
  const isEarthOccludedRef = useRef(false);
  const lastRaycastTimeRef = useRef(0);
  const lastMarkerUpdateTimeRef = useRef(0);
  const lastHeadingRef = useRef(0);

  // Load Tier 3 Local 5m LOLA DEM JSON on mount
  useEffect(() => {
    fetch(assetUrl('data/local_dem_c86.json'))
      .then((res) => {
        if (!res.ok) throw new Error('Network response not ok');
        return res.json();
      })
      .then((data: LocalDemData) => {
        setLocalDem(data);
      })
      .catch((err) => console.warn('Local DEM load notice:', err));
  }, []);

  // Multi-tier Bilinear Elevation Height Lookup on LOLA DEM
  const getInterpolatedHeight = useCallback(
    (sceneX: number, sceneZ: number): number => {
      const horizontalScale = 40.0 / 16000.0; // 0.0025 units/m

      // Check if within Tier 3 Local 5m DEM bounds (centered at C86: -18.919, 0.519; span 2.5 units = 1000m)
      if (localDem && Math.abs(sceneX - -18.919) <= 1.25 && Math.abs(sceneZ - 0.519) <= 1.25) {
        const { width, height, elevations } = localDem;
        const normX = (sceneX - (-18.919 - 1.25)) / 2.5; // 0 to 1
        const normZ = (sceneZ - (0.519 - 1.25)) / 2.5; // 0 to 1

        const colF = normX * (width - 1);
        const rowF = normZ * (height - 1);
        const c0 = Math.max(0, Math.min(width - 2, Math.floor(colF)));
        const r0 = Math.max(0, Math.min(height - 2, Math.floor(rowF)));
        const u = colF - c0;
        const v = rowF - r0;

        const e00 = elevations[r0][c0];
        const e10 = elevations[r0][c0 + 1];
        const e01 = elevations[r0 + 1][c0];
        const e11 = elevations[r0 + 1][c0 + 1];
        const elev = (1 - u) * (1 - v) * e00 + u * (1 - v) * e10 + (1 - u) * v * e01 + u * v * e11;
        return elev * horizontalScale * verticalExaggeration;
      }

      // Fallback to Tier 2 Regional 384x384 LOLA DEM
      if (!terrainData) return 2.16;
      const { width, height, elevations } = terrainData;

      const colF = ((sceneX + 20.0) / 40.0) * (width - 1);
      const rowF = ((sceneZ + 20.0) / 40.0) * (height - 1);
      const c0 = Math.max(0, Math.min(width - 2, Math.floor(colF)));
      const r0 = Math.max(0, Math.min(height - 2, Math.floor(rowF)));
      const u = colF - c0;
      const v = rowF - r0;

      const e00 = elevations[r0][c0];
      const e10 = elevations[r0][c0 + 1];
      const e01 = elevations[r0 + 1][c0];
      const e11 = elevations[r0 + 1][c0 + 1];
      const elev = (1 - u) * (1 - v) * e00 + u * (1 - v) * e10 + (1 - u) * v * e01 + u * v * e11;
      return elev * horizontalScale * verticalExaggeration;
    },
    [localDem, terrainData, verticalExaggeration]
  );

  liveDataRef.current = { ephemeris, candidates, selectedSiteId, selectedCandidate, isAutoPanning, getHeight: getInterpolatedHeight };

  // Smooth cinematic camera flight
  const flyCameraTo = useCallback(
    (targetPos: THREE.Vector3, cameraPos: THREE.Vector3, duration = 1200, onComplete?: () => void) => {
      if (!cameraRef.current || !controlsRef.current) return;
      const anim = cameraAnimRef.current;
      anim.startTime = performance.now();
      anim.duration = duration;
      anim.startPos.copy(cameraRef.current.position);
      anim.endPos.copy(cameraPos);
      anim.startTarget.copy(controlsRef.current.target);
      anim.endTarget.copy(targetPos);
      anim.onComplete = onComplete;
      anim.isAnimating = true;
    },
    []
  );

  // 1. NÃšT: "ToÃ n cáº£nh Máº·t TrÄƒng" (Orbital View - Moon centered at screen focal center)
  const handleOrbitalView = useCallback(() => {
    setViewMode('ORBITAL_VIEW');
    setIsAutoPanning(false);
    if (cameraRef.current) {
      cameraRef.current.near = 0.1;
      cameraRef.current.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.enabled = true;
      controlsRef.current.minDistance = 2.0;
      controlsRef.current.maxDistance = 40.0;
      controlsRef.current.enablePan = false;
    }
    flyCameraTo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 14.0 / Math.min(cameraRef.current?.aspect || 1, 1)), 1200);
  }, [flyCameraTo]);

  // 2. NÃšT: "Zoom Ä‘áº¿n Cá»±c Nam" (South Pole Zoom - Continuous descent flight to 3D lunar surface)
  const handleZoomSouthPole = useCallback(() => {
    setViewMode('SOUTH_POLE_VIEW');
    if (controlsRef.current) controlsRef.current.enablePan = true;
    setIsAutoPanning(false);
    if (cameraRef.current) {
      cameraRef.current.near = 0.05;
      cameraRef.current.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.enabled = true;
      controlsRef.current.minDistance = 2.0;
      controlsRef.current.maxDistance = 90.0;
    }
    // Low-angle cinematic oblique perspective across crater field (Matching Reference Image)
    flyCameraTo(new THREE.Vector3(-6.0, 1.2, 4.0), new THREE.Vector3(-4.0, 11.5, 25.0), 1400);
  }, [flyCameraTo]);

  // 3. NÃšT: "TÃ¬m vá»‹ trÃ­ / á»©ng viÃªn" (Locate Candidate site in oblique view)
  const handleLocateCandidate = useCallback(() => {
    setViewMode('SOUTH_POLE_VIEW');
    if (controlsRef.current) controlsRef.current.enablePan = true;
    setIsAutoPanning(false);
    if (cameraRef.current) {
      cameraRef.current.near = 0.05;
      cameraRef.current.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.enabled = true;
      controlsRef.current.minDistance = 2.0;
      controlsRef.current.maxDistance = 140.0;
    }
    const candX = selectedCandidate ? selectedCandidate.scene_x : -18.919;
    const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.519;
    const candY = getInterpolatedHeight(candX, candZ);

    flyCameraTo(
      new THREE.Vector3(candX, candY, candZ),
      new THREE.Vector3(candX + 4.2, candY + 5.8, candZ + 7.5),
      1100
    );
  }, [selectedCandidate, getInterpolatedHeight, flyCameraTo]);

  // 4. NÃšT: "KhÃ¡m phÃ¡ táº¡i Ä‘Ã¢y" (Descend down to human eye level on surface with free 360Â° rotation)
  const handleExploreHere = useCallback(() => {
    setViewMode('SURFACE_VIEW');
    setIsAutoPanning(false);
    if (cameraRef.current) {
      cameraRef.current.near = 0.05;
      cameraRef.current.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.enabled = true; // KEEP CONTROLS ENABLED FOR 360 ROTATION!
      controlsRef.current.enableRotate = true;
      controlsRef.current.enableZoom = true;
      controlsRef.current.enablePan = true;
      controlsRef.current.minDistance = 0.05;
      controlsRef.current.maxDistance = 50.0;
      controlsRef.current.maxPolarAngle = Math.PI / 2 + 0.05; // Prevent camera from falling below terrain
      controlsRef.current.minPolarAngle = 0.05;
    }

    const candX = selectedCandidate ? selectedCandidate.scene_x : -18.919;
    const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.519;
    const groundY = getInterpolatedHeight(candX, candZ);

    const lookTarget = new THREE.Vector3(candX, groundY + 0.15, candZ);
    const camPos = new THREE.Vector3(candX + 0.85, groundY + 0.45, candZ + 1.25);

    flyCameraTo(lookTarget, camPos, 1200);
  }, [flyCameraTo, selectedCandidate, getInterpolatedHeight]);

  // 5. NÃšT: "Quay vá» gÃ³c nhÃ¬n bá» máº·t" (Realign Surface Panorama)
  const handleSurfacePanorama = useCallback(() => {
    handleExploreHere();
  }, [handleExploreHere]);

  // 6. NÃšT: "Reset camera" (Reset to ideal default perspective of current mode)
  const handleResetCamera = useCallback(() => {
    if (viewMode === 'ORBITAL_VIEW') {
      handleOrbitalView();
    } else if (viewMode === 'SOUTH_POLE_VIEW') {
      handleZoomSouthPole();
    } else {
      handleSurfacePanorama();
    }
  }, [viewMode, handleOrbitalView, handleZoomSouthPole, handleSurfacePanorama]);

  // Synchronize view mode with initialMode prop updates from parent toolbar
  useEffect(() => {
    if (!initialMode || isCoordinateFlightActiveRef.current) return;
    if (initialMode === 'ORBITAL_VIEW') {
      handleOrbitalView();
    } else if (initialMode === 'SOUTH_POLE_VIEW') {
      handleZoomSouthPole();
    } else if (initialMode === 'SURFACE_VIEW') {
      handleExploreHere();
    }
  }, [initialMode, handleOrbitalView, handleZoomSouthPole, handleExploreHere]);

  // Candidate selection from dropdown
  const handleSelectCandidate = useCallback(
    (siteId: string) => {
      onSelectSite(siteId);
      const cand = candidates.find((c) => c.site_id === siteId);
      if (!cand) return;

      const candY = getInterpolatedHeight(cand.scene_x, cand.scene_z);
      if (viewMode === 'SURFACE_VIEW') {
        if (controlsRef.current) {
          controlsRef.current.target.set(cand.scene_x, candY + 0.2, cand.scene_z);
          controlsRef.current.enabled = true;
          controlsRef.current.enableRotate = true;
          controlsRef.current.enableZoom = true;
        }
        const lookTarget = new THREE.Vector3(cand.scene_x, candY + 0.2, cand.scene_z);
        const camPos = new THREE.Vector3(cand.scene_x + 0.85, candY + 0.45, cand.scene_z + 1.25);
        flyCameraTo(lookTarget, camPos, 1000);
      } else if (viewMode === 'SOUTH_POLE_VIEW') {
        flyCameraTo(
          new THREE.Vector3(cand.scene_x, candY, cand.scene_z),
          new THREE.Vector3(cand.scene_x + 4.2, candY + 5.8, cand.scene_z + 7.5),
          900
        );
      }
    },
    [onSelectSite, candidates, viewMode, getInterpolatedHeight, flyCameraTo]
  );

  // Auto-fly when searching coordinates or selecting presets from LeftToolbar
  useEffect(() => {
    if (!flyToTarget) return;
    isCoordinateFlightActiveRef.current = true;
    const timer = setTimeout(() => {
      isCoordinateFlightActiveRef.current = false;
    }, 1800);

    const { lat, lon } = flyToTarget;

    // Convert (lat, lon) to sceneX, sceneZ
    const R_moon = 1737400; // meters
    const colat_rad = ((90 + lat) * Math.PI) / 180;
    const r_m = 2 * R_moon * Math.tan(colat_rad / 2);
    const lon_rad = (lon * Math.PI) / 180;
    const x_m = r_m * Math.sin(lon_rad);
    const y_m = r_m * Math.cos(lon_rad);

    const targetX = Math.max(-19.5, Math.min(19.5, -20 + ((x_m - (-9000.0)) / 16000.0) * 40.0));
    const targetZ = Math.max(-19.5, Math.min(19.5, -20 + ((1000.0 - y_m) / 16000.0) * 40.0));
    const targetY = getInterpolatedHeight(targetX, targetZ);

    if (viewModeRef.current !== 'SOUTH_POLE_VIEW') {
      setViewMode('SOUTH_POLE_VIEW');
    }

    if (searchPinRef.current) {
      searchPinRef.current.position.set(targetX, targetY, targetZ);
      searchPinRef.current.visible = true;
    }

    if (controlsRef.current) {
      controlsRef.current.enabled = true;
      controlsRef.current.enablePan = true;
      controlsRef.current.target.set(targetX, targetY, targetZ);
    }

    const lookTarget = new THREE.Vector3(targetX, targetY, targetZ);
    const camPos = new THREE.Vector3(targetX + 3.2, targetY + 4.5, targetZ + 6.0);
    flyCameraTo(lookTarget, camPos, 1200);

    return () => clearTimeout(timer);
  }, [flyToTarget, getInterpolatedHeight, flyCameraTo]);

  // Auto-fly when candidate is selected (e.g. from RightMetricPanel)
  const isInitialSiteRender = useRef(true);
  useEffect(() => {
    if (isInitialSiteRender.current || isCoordinateFlightActiveRef.current) {
      isInitialSiteRender.current = false;
      return;
    }
    const cand = candidates.find((c) => c.site_id === selectedSiteId);
    if (!cand) return;

    const candY = getInterpolatedHeight(cand.scene_x, cand.scene_z);
    if (viewModeRef.current === 'SURFACE_VIEW') {
      if (controlsRef.current) {
        controlsRef.current.target.set(cand.scene_x, candY + 0.2, cand.scene_z);
      }
      const lookTarget = new THREE.Vector3(cand.scene_x, candY + 0.2, cand.scene_z);
      const camPos = new THREE.Vector3(cand.scene_x + 0.85, candY + 0.45, cand.scene_z + 1.25);
      flyCameraTo(lookTarget, camPos, 1000);
    } else if (viewModeRef.current === 'SOUTH_POLE_VIEW') {
      if (controlsRef.current) {
        controlsRef.current.target.set(cand.scene_x, candY, cand.scene_z);
      }
      const lookTarget = new THREE.Vector3(cand.scene_x, candY, cand.scene_z);
      const camPos = new THREE.Vector3(cand.scene_x + 4.2, candY + 5.8, cand.scene_z + 7.5);
      flyCameraTo(lookTarget, camPos, 1000);
    }
  }, [selectedSiteId, candidates, getInterpolatedHeight, flyCameraTo]);

  // Dynamic 3D visual rendering of distance measurement points and connecting line
  useEffect(() => {
    const mg = measureGroupRef.current;
    if (!mg) return;
    mg.clear();

    if (!isMeasurementMode || measurementPoints.length === 0) return;

    const points3D: THREE.Vector3[] = [];

    measurementPoints.forEach((pt, index) => {
      const R_moon = 1737400;
      const colat_rad = ((90 + pt.lat) * Math.PI) / 180;
      const r_m = 2 * R_moon * Math.tan(colat_rad / 2);
      const lon_rad = (pt.lon * Math.PI) / 180;
      const x_m = r_m * Math.sin(lon_rad);
      const y_m = r_m * Math.cos(lon_rad);

      const sx = -20 + ((x_m - (-9000.0)) / 16000.0) * 40.0;
      const sz = -20 + ((1000.0 - y_m) / 16000.0) * 40.0;
      const sy = getInterpolatedHeight(sx, sz) + 0.15;

      const p3 = new THREE.Vector3(sx, sy, sz);
      points3D.push(p3);

      // Marker sphere
      const sphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.25, 16, 16),
        new THREE.MeshBasicMaterial({ color: index === 0 ? 0x00f0ff : 0x22c55e })
      );
      sphere.position.copy(p3);
      mg.add(sphere);

      // Marker stem pole
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.2, 8),
        new THREE.MeshBasicMaterial({ color: index === 0 ? 0x00f0ff : 0x22c55e })
      );
      pole.position.set(sx, sy + 0.6, sz);
      mg.add(pole);

      // Ground beacon ring
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.25, 0.5, 24),
        new THREE.MeshBasicMaterial({ color: index === 0 ? 0x00f0ff : 0x22c55e, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(sx, sy + 0.02, sz);
      mg.add(ring);
    });

    if (points3D.length === 2) {
      const lineGeom = new THREE.BufferGeometry().setFromPoints(points3D);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x00f0ff,
        linewidth: 4,
      });
      const line = new THREE.Line(lineGeom, lineMat);
      mg.add(line);
    }
  }, [measurementPoints, isMeasurementMode, getInterpolatedHeight]);

  // Initialize Three.js Scene
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. SCENE & STARFIELD
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020617);
    sceneRef.current = scene;

    const starCount = 1400;
    const starGeom = new THREE.BufferGeometry();
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      const r = 400 + Math.random() * 200;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i + 2] = r * Math.cos(phi);
    }
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 1.2,
      transparent: true,
      opacity: 0.85,
    });
    scene.add(new THREE.Points(starGeom, starMat));

    // 2. CAMERA (Moon at exact screen focal center)
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1400);
    camera.position.set(0, 0, 14.0 / Math.min(camera.aspect, 1));
    cameraRef.current = camera;

    // 3. RENDERER
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 4. ORBIT CONTROLS (Pivoting directly on Moon center at [0, 0, 0])
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 2.0;
    controls.maxDistance = 40.0;
    controls.enablePan = false;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // 5. LIGHTING ARCHITECTURE (REALISTIC CELESTIAL ILLUMINATION & HIGH-CONTRAST SHADOWS)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambientLight);
    ambientLightRef.current = ambientLight;

    const sunLight = new THREE.DirectionalLight(0xfff8ee, 2.6);
    sunLight.position.set(-25.0, 4.0, -8.0);
    sunLight.target.position.set(0, 0, 0);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1.0;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 28;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0003;
    scene.add(sunLight);
    scene.add(sunLight.target);
    sunLightRef.current = sunLight;

    const fillLight = new THREE.DirectionalLight(0x38bdf8, 0.25);
    fillLight.position.set(12.0, 18.0, -36.0);
    fillLight.target.position.set(0, 0, 0);
    scene.add(fillLight);
    scene.add(fillLight.target);

    // 6. PRELOAD TEXTURES
    const texLoader = new THREE.TextureLoader();

    // A. NASA LROC Globe Texture
    texLoader.load(assetUrl('data/lunar_globe.jpg'), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.globe = tex;
      if (moonGlobeRef.current) {
        (moonGlobeRef.current.material as THREE.MeshStandardMaterial).map = tex;
        (moonGlobeRef.current.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    });

    // B. LOLA DEM Regional Normal Map
    texLoader.load(assetUrl('data/lunar_normal_map.png'), (tex) => {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.normal = tex;
      if (regionalTerrainRef.current) {
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).normalMap = tex;
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).normalScale = new THREE.Vector2(1.5, 1.5);
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    });

    // C. NASA LROC South Pole Surface Texture
    texLoader.load(assetUrl('data/lroc_surface.jpg'), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.lroc = tex;
      if (regionalTerrainRef.current && terrainLayer === 'lroc') {
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).map = tex;
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    });

    // D. Elevation Heatmap Texture
    texLoader.load(assetUrl('data/elevation_colormap.jpg'), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.elevation = tex;
      if (regionalTerrainRef.current && terrainLayer === 'elevation') {
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).map = tex;
        (regionalTerrainRef.current.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    });

    // E. Regolith Micro Detail Normal Map
    texLoader.load(assetUrl('data/regolith_detail_normal.png'), (tex) => {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(64, 64);
      textures.current.detailNormal = tex;
      if (localTerrainRef.current) {
        (localTerrainRef.current.material as THREE.MeshStandardMaterial).normalMap = tex;
        (localTerrainRef.current.material as THREE.MeshStandardMaterial).needsUpdate = true;
      }
    });

    // 7. BUILD TIER 1: MOON GLOBE (FOR ORBITAL VIEW) - AUTHENTIC NASA LUNAR TEXTURE
    const moonGroup = new THREE.Group();
    moonGroup.name = 'moon_globe_group';
    moonGroup.rotation.x = -1.15; // Tilted so South Pole faces camera forward
    moonGroup.rotation.y = Math.PI + 0.15; // Near-side facing
    scene.add(moonGroup);
    moonGroupRef.current = moonGroup;

    const MOON_RADIUS = 2.8;
    const moonGeom = new THREE.SphereGeometry(MOON_RADIUS, 64, 64);
    const moonTex = texLoader.load(assetUrl('data/moon_1024.jpg'));
    moonTex.colorSpace = THREE.SRGBColorSpace;
    moonTex.wrapS = THREE.RepeatWrapping;
    moonTex.wrapT = THREE.ClampToEdgeWrapping;
    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex,
      roughness: 0.95,
      metalness: 0.02,
    });
    const moonMesh = new THREE.Mesh(moonGeom, moonMat);
    moonGroup.add(moonMesh);
    moonGlobeRef.current = moonMesh;

    // 8. Celestial meshes; display scale is set per mode in the render loop.
    // A. Realistic Sun: Prominent glowing sphere on the left (NO flat border ring)
    const sunGroup = new THREE.Group();
    sunGroup.name = 'sun_celestial_group';

    const sunTex = texLoader.load(assetUrl('data/sun_texture_1024.jpg'));
    sunTex.colorSpace = THREE.SRGBColorSpace;

    const SUN_RADIUS = 6.5;
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(SUN_RADIUS, 64, 64),
      new THREE.MeshBasicMaterial({
        map: sunTex,
        color: 0xffffff,
      })
    );
    sunGroup.add(sunDisc);
    sunDiscRef.current = sunDisc;

    // Soft, realistic solar coronal plasma glow sprite (fades smoothly into deep space)
    const sunGlowCanvas = document.createElement('canvas');
    sunGlowCanvas.width = 256;
    sunGlowCanvas.height = 256;
    const sctx = sunGlowCanvas.getContext('2d');
    if (sctx) {
      const g = sctx.createRadialGradient(128, 128, 65, 128, 128, 128);
      g.addColorStop(0, 'rgba(255, 215, 90, 0.85)');
      g.addColorStop(0.35, 'rgba(255, 140, 20, 0.4)');
      g.addColorStop(0.7, 'rgba(255, 60, 0, 0.1)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sctx.fillStyle = g;
      sctx.fillRect(0, 0, 256, 256);
    }
    const sunGlowTex = new THREE.CanvasTexture(sunGlowCanvas);
    const sunGlowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: sunGlowTex,
        color: 0xffaa22,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunGlowSprite.scale.set(SUN_RADIUS * 2.4, SUN_RADIUS * 2.4, 1);
    sunGroup.add(sunGlowSprite);

    scene.add(sunGroup);
    sunGroupRef.current = sunGroup;

    // B. Earth texture, clouds and atmosphere share the same distance-aware scale.
    const earthGroup = new THREE.Group();
    earthGroup.name = 'earth_celestial_group';

    const earthTex = texLoader.load(assetUrl('data/earth_atmos_2048.jpg'));
    earthTex.colorSpace = THREE.SRGBColorSpace;

    const EARTH_RADIUS = 4.8;
    const earthGeom = new THREE.SphereGeometry(EARTH_RADIUS, 64, 64);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTex,
      roughness: 0.65,
      metalness: 0.05,
    });
    const earthMesh = new THREE.Mesh(earthGeom, earthMat);
    earthMesh.rotation.y = -Math.PI / 3;
    earthGroup.add(earthMesh);
    earthMeshRef.current = earthMesh;

    // Realistic Cloud Layer around Earth
    const cloudTex = texLoader.load(assetUrl('data/earth_clouds.png'));
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    const cloudMat = new THREE.MeshStandardMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cloudMesh = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS * 1.015, 64, 64),
      cloudMat
    );
    earthGroup.add(cloudMesh);
    earthCloudRef.current = cloudMesh;

    // Soft atmospheric halo (delicate cyan-blue rim, NO flat solid ring disc!)
    const atmoCanvas = document.createElement('canvas');
    atmoCanvas.width = 128;
    atmoCanvas.height = 128;
    const actx = atmoCanvas.getContext('2d');
    if (actx) {
      const g = actx.createRadialGradient(64, 64, 48, 64, 64, 64);
      g.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
      g.addColorStop(0.4, 'rgba(56, 189, 248, 0.15)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      actx.fillStyle = g;
      actx.fillRect(0, 0, 128, 128);
    }
    const atmoTex = new THREE.CanvasTexture(atmoCanvas);
    const atmoSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: atmoTex,
        color: 0x38bdf8,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    atmoSprite.scale.set(EARTH_RADIUS * 2.3, EARTH_RADIUS * 2.3, 1);
    earthGroup.add(atmoSprite);

    scene.add(earthGroup);
    earthGroupRef.current = earthGroup;

    // Schematic light paths follow the displayed bodies and stop at their surfaces.
    const diagramGroup = new THREE.Group();
    diagramGroup.name = 'diagram_group';
    diagramGroup.visible = initialMode === 'ORBITAL_VIEW';
    scene.add(diagramGroup);
    diagramGroupRef.current = diagramGroup;
    const sunPath = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0xfde68a, 0.35, 0.14);
    const earthPath = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, 0x94a3b8, 0.35, 0.14);
    diagramGroup.add(sunPath, earthPath);
    const updatePath = (arrow: THREE.ArrowHelper, from: THREE.Vector3, to: THREE.Vector3, fromRadius: number, toRadius: number) => {
      const direction = to.clone().sub(from).normalize();
      const start = from.clone().addScaledVector(direction, fromRadius);
      const end = to.clone().addScaledVector(direction, -toRadius);
      arrow.position.copy(start);
      arrow.setDirection(direction);
      arrow.setLength(start.distanceTo(end), 0.35, 0.14);
    };

    // 9. BUILD TERRAIN GROUP (CONTAINING TIER 2 REGIONAL DEM & TIER 3 LOCAL DEM)
    const terrainGroup = new THREE.Group();
    terrainGroup.name = 'terrain_group';
    terrainGroup.visible = initialMode === 'SOUTH_POLE_VIEW' || initialMode === 'SURFACE_VIEW';
    scene.add(terrainGroup);
    terrainGroupRef.current = terrainGroup;

    // Subgroup for candidate pins (South Pole view)
    const pinsGroup = new THREE.Group();
    pinsGroup.name = 'pins_group';
    pinsGroup.visible = initialMode === 'SOUTH_POLE_VIEW';
    terrainGroup.add(pinsGroup);
    pinsGroupRef.current = pinsGroup;

    // Subgroup for latitude rings
    const latRingsGroup = new THREE.Group();
    latRingsGroup.name = 'lat_rings_group';
    latRingsGroup.visible = initialMode === 'SOUTH_POLE_VIEW';
    [7.5, 14.5].forEach((rad) => {
      const ringGeom = new THREE.RingGeometry(rad - 0.06, rad + 0.06, 64);
      ringGeom.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(ringGeom, ringMat);
      ring.position.y = 0.15;
      latRingsGroup.add(ring);
    });
    terrainGroup.add(latRingsGroup);
    latRingsGroupRef.current = latRingsGroup;

    // Subgroup for surface landing target & scale mockup
    const surfaceLandingGroup = new THREE.Group();
    surfaceLandingGroup.name = 'surface_landing_group';
    terrainGroup.add(surfaceLandingGroup);
    surfaceLandingGroupRef.current = surfaceLandingGroup;

    // 10. MEASUREMENT 3D MARKERS & LINES GROUP
    const measureGroup = new THREE.Group();
    measureGroup.name = 'measurement_group';
    scene.add(measureGroup);
    measureGroupRef.current = measureGroup;

    // 11. SEARCH COORDINATE PIN MARKER GROUP
    const searchPinGroup = new THREE.Group();
    searchPinGroup.name = 'search_pin_group';
    searchPinGroup.visible = false;
    const pinCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.35, 1.8, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    pinCone.rotation.x = Math.PI;
    pinCone.position.y = 1.0;
    searchPinGroup.add(pinCone);
    const searchRing = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.65, 32),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    searchRing.rotation.x = -Math.PI / 2;
    searchRing.position.y = 0.05;
    searchPinGroup.add(searchRing);
    scene.add(searchPinGroup);
    searchPinRef.current = searchPinGroup;

    // 12. RESIZE LISTENER
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w === 0 || h === 0) return;
      const previousAspect = cameraRef.current.aspect;
      if (viewModeRef.current === 'ORBITAL_VIEW' && !cameraAnimRef.current.isAnimating) {
        cameraRef.current.position.multiplyScalar(Math.min(previousAspect, 1) / Math.min(w / h, 1));
      }
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    // 13. DISTANCE MEASUREMENT RAYCASTING ON CANVASES & GLOBE CLICK
    const dom = renderer.domElement;
    const onCanvasClick = (e: MouseEvent) => {
      if (!cameraRef.current) return;
      const rect = dom.getBoundingClientRect();
      const clickX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const clickY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(clickX, clickY), cameraRef.current);

      const targets: THREE.Object3D[] = [];
      if (regionalTerrainRef.current) targets.push(regionalTerrainRef.current);
      if (localTerrainRef.current) targets.push(localTerrainRef.current);
      if (moonGlobeRef.current) targets.push(moonGlobeRef.current);

      const hits = rc.intersectObjects(targets, true);
      if (hits.length > 0) {
        const hit = hits[0];
        const pt = hit.point;

        // A. If in measurement mode, always add measurement point
        if (isMeasurementModeRef.current) {
          let lat = -89.63;
          let lon = -130.07;

          if (hit.object === moonGlobeRef.current) {
            const norm = hit.point.clone().normalize();
            lat = (Math.asin(Math.max(-1, Math.min(1, norm.y))) * 180) / Math.PI;
            lon = (Math.atan2(norm.x, -norm.z) * 180) / Math.PI;
          } else {
            // Regional LOLA DEM plane [-20, 20]
            const x_m = -9000.0 + ((pt.x + 20.0) / 40.0) * 16000.0;
            const y_m = 1000.0 - ((pt.z + 20.0) / 40.0) * 16000.0;
            const r_m = Math.sqrt(x_m * x_m + y_m * y_m);
            const theta_rad = 2 * Math.atan2(r_m, 2 * 1737400);
            lat = -(90 - (theta_rad * 180) / Math.PI);
            lon = (Math.atan2(x_m, y_m) * 180) / Math.PI;
          }

          addMeasurementPoint({ lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)) });
          return;
        }

        // B. When NOT in measurement mode, clicking on Moon globe in orbital view zooms into South Pole
        if (hit.object === moonGlobeRef.current && viewModeRef.current === 'ORBITAL_VIEW') {
          handleZoomSouthPole();
        }
      }
    };
    dom.addEventListener('click', onCanvasClick);

    // 14. RENDER & ANIMATION LOOP
    let animId: number;
    let lastTime = performance.now();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const viewMode = viewModeRef.current;
      const { ephemeris, candidates, selectedSiteId, selectedCandidate, isAutoPanning, getHeight: getInterpolatedHeight } = liveDataRef.current;
      const cam = cameraRef.current;
      const ctrl = controlsRef.current;
      if (!cam || !ctrl) return;

      // A. Smooth Camera Flight Animation
      const anim = cameraAnimRef.current;
      if (anim.isAnimating) {
        const elapsed = now - anim.startTime;
        const progress = Math.min(elapsed / anim.duration, 1.0);
        const ease = 0.5 - 0.5 * Math.cos(Math.PI * progress); // Cosine smooth ease-in-out

        cam.position.lerpVectors(anim.startPos, anim.endPos, ease);
        ctrl.target.lerpVectors(anim.startTarget, anim.endTarget, ease);
        ctrl.update();

        if (progress >= 1.0) {
          anim.isAnimating = false;
          if (anim.onComplete) anim.onComplete();
        }
      }

      // B. Smooth OrbitControls & Free 360Â° Rotation in all exploration modes
      if (ctrl.enabled) {
        ctrl.autoRotate = isAutoPanning && viewModeRef.current === 'SURFACE_VIEW';
        ctrl.autoRotateSpeed = 2.0;
        ctrl.update();

        // Seamless continuous scroll zoom transition between Orbit and South Pole DEM
        if (!anim.isAnimating) {
          const dist = cam.position.distanceTo(ctrl.target);
          if (viewModeRef.current === 'ORBITAL_VIEW' && dist < 9.0) {
            handleZoomSouthPole();
          } else if (viewModeRef.current === 'SOUTH_POLE_VIEW' && dist > 75.0) {
            handleOrbitalView();
          }
        }
      }

      // Dynamic Camera Heading calculation from camera forward direction
      const camDir = new THREE.Vector3();
      cam.getWorldDirection(camDir);
      const headingDeg = (Math.round((Math.atan2(camDir.x, -camDir.z) * 180) / Math.PI) + 360) % 360;
      if (headingDeg !== lastHeadingRef.current) {
        lastHeadingRef.current = headingDeg;
        setCameraHeadingDeg(headingDeg);
      }

      // C. True 3D Celestial Placement & Terrain Occlusion Check
      const sunAz = ephemeris ? ephemeris.sun_az_deg : 171.524;
      const sunEl = ephemeris ? ephemeris.sun_el_deg : 1.176;
      const sunAzRad = (sunAz * Math.PI) / 180;
      const sunElRad = (sunEl * Math.PI) / 180;
      const uSun = new THREE.Vector3(
        Math.cos(sunElRad) * Math.sin(sunAzRad),
        Math.sin(sunElRad),
        -Math.cos(sunElRad) * Math.cos(sunAzRad)
      ).normalize();

      const earthAz = ephemeris ? ephemeris.earth_az_deg : 123.034;
      const earthEl = ephemeris ? ephemeris.earth_el_deg : 4.166;
      const earthAzRad = (earthAz * Math.PI) / 180;
      const earthElRad = (earthEl * Math.PI) / 180;
      const uEarth = new THREE.Vector3(
        Math.cos(earthElRad) * Math.sin(earthAzRad),
        Math.sin(earthElRad),
        -Math.cos(earthElRad) * Math.cos(earthAzRad)
      ).normalize();

      const R_sky = 800.0;

      if (sunGroupRef.current && earthGroupRef.current) {
        if (viewMode === 'ORBITAL_VIEW') {
          // Compressed overview: Moon in the foreground, Earth beyond it, Sun farther away.
          // Camera basis keeps the composition legible while orbiting and on narrow viewports.
          const forward = cam.getWorldDirection(new THREE.Vector3());
          const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
          const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
          const halfHeight = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
          const sunDepth = cam.position.length() + 300;
          const earthDepth = cam.position.length() + 160;
          sunGroupRef.current.position.copy(cam.position).addScaledVector(forward, sunDepth)
            .addScaledVector(right, -sunDepth * halfHeight * cam.aspect * 0.64)
            .addScaledVector(up, sunDepth * halfHeight * 0.28);
          earthGroupRef.current.position.copy(cam.position).addScaledVector(forward, earthDepth)
            .addScaledVector(right, earthDepth * halfHeight * cam.aspect * 0.60)
            .addScaledVector(up, earthDepth * halfHeight * 0.18);
          const sunRadius = sunDepth * halfHeight * Math.min(0.11, cam.aspect * 0.10);
          const earthRadius = earthDepth * halfHeight * Math.min(0.085, cam.aspect * 0.08);
          sunGroupRef.current.scale.setScalar(sunRadius / SUN_RADIUS);
          earthGroupRef.current.scale.setScalar(earthRadius / EARTH_RADIUS);
          sunGroupRef.current.visible = true;
          earthGroupRef.current.visible = true;
          updatePath(sunPath, sunGroupRef.current.position, moonGroup.position, sunRadius, MOON_RADIUS);
          updatePath(earthPath, moonGroup.position, earthGroupRef.current.position, MOON_RADIUS, earthRadius);
          if (isSunOccludedRef.current) {
            isSunOccludedRef.current = false;
            setIsSunOccluded(false);
          }
          if (isEarthOccludedRef.current) {
            isEarthOccludedRef.current = false;
            setIsEarthOccluded(false);
          }
        } else {
          // The sky is at astronomical infinity in both terrain views. Use angular
          // diameters (~0.53 degrees Sun, ~1.9 degrees Earth), independent of zoom.
          sunGroupRef.current.position.copy(cam.position).addScaledVector(uSun, R_sky);
          const surfaceView = viewMode === 'SURFACE_VIEW';
          const skyDistance = surfaceView ? Math.max(800, cam.position.distanceTo(ctrl.target) * 55) : 180;
          sunGroupRef.current.position.copy(cam.position).addScaledVector(uSun, skyDistance);
          earthGroupRef.current.position.copy(cam.position).addScaledVector(uEarth, skyDistance);
          sunGroupRef.current.scale.setScalar(skyDistance * Math.tan(THREE.MathUtils.degToRad(0.53 / 2)) / SUN_RADIUS);
          earthGroupRef.current.scale.setScalar(skyDistance * Math.tan(THREE.MathUtils.degToRad(1.9 / 2)) / EARTH_RADIUS);
          const cameraForward = cam.getWorldDirection(new THREE.Vector3());
          const surfaceHorizonLimit = Math.cos(THREE.MathUtils.degToRad(22));
          const surfaceForegroundVisible = !surfaceView || cam.position.y - ctrl.target.y > 0.15;
          sunGroupRef.current.visible = surfaceForegroundVisible && cameraForward.dot(uSun) > surfaceHorizonLimit;
          earthGroupRef.current.visible = surfaceForegroundVisible && cameraForward.dot(uEarth) > surfaceHorizonLimit;

          // Test visible terrain in both terrain modes, at most once every 350ms.
          if (now - lastRaycastTimeRef.current > 350) {
            lastRaycastTimeRef.current = now;
            const testMeshes: THREE.Object3D[] = [];
            if (regionalTerrainRef.current) testMeshes.push(regionalTerrainRef.current);
            if (localTerrainRef.current?.visible) testMeshes.push(localTerrainRef.current);

            // Raycast towards Sun
            const raySun = new THREE.Raycaster(cam.position, uSun, 0.05, R_sky);
            const hitsSun = raySun.intersectObjects(testMeshes, false);
            const sunBlocked = hitsSun.length > 0 && hitsSun[0].distance < (R_sky - 15);
            sunGroupRef.current.visible = !sunBlocked;
            if (sunBlocked !== isSunOccludedRef.current) {
              isSunOccludedRef.current = sunBlocked;
              setIsSunOccluded(sunBlocked);
            }

            // Raycast towards Earth
            const rayEarth = new THREE.Raycaster(cam.position, uEarth, 0.05, R_sky);
            const hitsEarth = rayEarth.intersectObjects(testMeshes, false);
            const earthBlocked = hitsEarth.length > 0 && hitsEarth[0].distance < (R_sky - 15);
            earthGroupRef.current.visible = !earthBlocked;
            if (earthBlocked !== isEarthOccludedRef.current) {
              isEarthOccludedRef.current = earthBlocked;
              setIsEarthOccluded(earthBlocked);
            }
          }

        }
      }

      // Update ambient light intensity for crisp lunar shadows
      if (ambientLightRef.current) {
        ambientLightRef.current.intensity = viewMode === 'ORBITAL_VIEW' ? 0.35 : 0.14;
      }

      // Update Directional Sunlight direction & intensity
      if (sunLightRef.current) {
        if (viewMode === 'ORBITAL_VIEW') {
          sunLightRef.current.position.set(-25.0, 4.0, -8.0);
          sunLightRef.current.target.position.set(0, 0, 0);
          sunLightRef.current.intensity = 2.6;
        } else if (viewMode === 'SOUTH_POLE_VIEW') {
          // Low-angle grazing solar illumination across crater ridges (Matching Reference Image)
          sunLightRef.current.position.set(-28.0, 8.5, 12.0);
          sunLightRef.current.target.position.set(-6.0, 1.0, 4.0);
          sunLightRef.current.intensity = 3.8;
        } else if (viewMode === 'SURFACE_VIEW') {
          sunLightRef.current.position.copy(cam.position).addScaledVector(uSun, 40);
          sunLightRef.current.target.position.copy(cam.position);
          sunLightRef.current.intensity = 3.2;
        } else {
          sunLightRef.current.position.copy(uSun).multiplyScalar(80);
          sunLightRef.current.target.position.set(0, 0, 0);
          sunLightRef.current.intensity = 3.0;
        }
      }

      renderer.render(scene, cam);

      // D. Screen-Space Projected Markers Calculation (Throttled to ~15fps / 66ms to prevent React re-render thrashing)
      if (now - lastMarkerUpdateTimeRef.current > 66) {
        lastMarkerUpdateTimeRef.current = now;
        const width = container.clientWidth;
        const height = container.clientHeight;
        const project = (pos: THREE.Vector3) => {
          const p = pos.clone().project(cam);
          return {
            x: ((p.x + 1) * width) / 2,
            y: ((-p.y + 1) * height) / 2,
            visible: p.z > 0 && p.z < 1 && Math.abs(p.x) < 1 && Math.abs(p.y) < 1,
          };
        };

        const candProj = candidates.map((c) => {
          let pos: THREE.Vector3;
          if (viewMode === 'ORBITAL_VIEW') {
            const latRad = (c.latitude_deg * Math.PI) / 180;
            const lonRad = (c.longitude_deg * Math.PI) / 180;
            const y = 2.8 * Math.sin(latRad);
            const rCos = 2.8 * Math.cos(latRad);
            const x = rCos * Math.sin(lonRad);
            const z = rCos * Math.cos(lonRad);
            pos = new THREE.Vector3(x, y, z);
            if (moonGroupRef.current) pos.applyMatrix4(moonGroupRef.current.matrixWorld);
          } else {
            const isSelected = c.site_id === selectedSiteId;
            const beamH = isSelected ? 6.5 : 4.5;
            const y = getInterpolatedHeight(c.scene_x, c.scene_z) + beamH + 0.3;
            pos = new THREE.Vector3(c.scene_x, y, c.scene_z);
          }
          const p = project(pos);
          return {
            id: c.site_id,
            name: c.displayName,
            x: p.x,
            y: p.y,
            visible: p.visible,
            isSelected: c.site_id === selectedSiteId,
          };
        });

        const spP = project(new THREE.Vector3(0, 0, 0));
        const shackP = project(new THREE.Vector3(14.5, -3.5, 1.5));

        const candX = selectedCandidate ? selectedCandidate.scene_x : -18.919;
        const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.519;
        const candY = getInterpolatedHeight(candX, candZ);
        const c86P = project(new THREE.Vector3(candX, candY + (viewMode === 'SURFACE_VIEW' ? 0.005 : 0.8), candZ));

        // Keep labels attached to the body on resize, orbit and mode changes.
        const labelUp = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
        const sunScreenP = project(sunGroup.position.clone().addScaledVector(labelUp, SUN_RADIUS * sunGroup.scale.x));
        const earthScreenP = project(earthGroup.position.clone().addScaledVector(labelUp, -EARTH_RADIUS * earthGroup.scale.x));
        const moonCenterP = project(labelUp.clone().multiplyScalar(MOON_RADIUS * 1.08));
        const labelRight = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
        const moonLeft = project(labelRight.clone().multiplyScalar(-MOON_RADIUS));
        const moonRight = project(labelRight.clone().multiplyScalar(MOON_RADIUS));
        const sunEdge = project(sunGroup.position.clone().addScaledVector(labelRight, SUN_RADIUS * sunGroup.scale.x));
        const earthEdge = project(earthGroup.position.clone().addScaledVector(labelRight, -EARTH_RADIUS * earthGroup.scale.x));
        const sunRayMidP = { x: (sunEdge.x + moonLeft.x) / 2, y: (sunEdge.y + moonLeft.y) / 2, visible: sunEdge.visible && moonLeft.visible && Math.abs(sunEdge.x - moonLeft.x) > 155 };
        const moonRayMidP = { x: (earthEdge.x + moonRight.x) / 2, y: (earthEdge.y + moonRight.y) / 2, visible: earthEdge.visible && moonRight.visible && Math.abs(earthEdge.x - moonRight.x) > 145 };

        const landerX = candX + 0.08;
        const landerZ = candZ + 0.08;
        const landerY = getInterpolatedHeight(landerX, landerZ);
        const landerP = project(new THREE.Vector3(landerX, landerY + 0.015, landerZ));

        setProjectedMarkers({
          c86: c86P,
          southPole: spP,
          shackleton: shackP,
          sun: { ...sunScreenP, visible: sunGroupRef.current?.visible === true && sunScreenP.visible && !isSunOccludedRef.current },
          earth: { ...earthScreenP, visible: earthGroupRef.current?.visible === true && earthScreenP.visible && !isEarthOccludedRef.current },
          moonCenter: moonCenterP,
          sunRayMid: sunRayMidP,
          moonRayMid: moonRayMidP,
          landerTag: landerP,
          candidates: candProj,
        });
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
      dom.removeEventListener('click', onCanvasClick);
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  // Update LOD & Visibility based on viewMode
  useEffect(() => {
    if (!sceneRef.current) return;
    const isOrbital = viewMode === 'ORBITAL_VIEW';
    const isSouthPole = viewMode === 'SOUTH_POLE_VIEW';
    const isSurface = viewMode === 'SURFACE_VIEW';

    if (moonGroupRef.current) {
      moonGroupRef.current.visible = isOrbital;
    }
    if (terrainGroupRef.current) {
      terrainGroupRef.current.visible = !isOrbital;
    }
    if (regionalTerrainRef.current) {
      regionalTerrainRef.current.visible = !isOrbital;
    }
    if (localTerrainRef.current) {
      localTerrainRef.current.visible = isSurface;
    }
    if (pinsGroupRef.current) {
      pinsGroupRef.current.visible = isSouthPole;
    }
    if (latRingsGroupRef.current) {
      latRingsGroupRef.current.visible = isSouthPole;
    }
    if (surfaceLandingGroupRef.current) {
      surfaceLandingGroupRef.current.visible = isSurface;
    }
    if (diagramGroupRef.current) {
      diagramGroupRef.current.visible = isOrbital;
    }
  }, [viewMode]);

  // BUILD TIER 2: REGIONAL 384x384 LOLA DEM TERRAIN MESH
  useEffect(() => {
    if (!terrainGroupRef.current || !terrainData) return;
    const group = terrainGroupRef.current;

    const { width, height, elevations } = terrainData;
    const meshSize = 40.0;
    const horizontalScale = 40.0 / 16000.0;

    // If mesh exists, update vertices in place
    if (regionalTerrainRef.current) {
      const geom = regionalTerrainRef.current.geometry;
      const pos = geom.attributes.position;
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const idx = r * width + c;
          const elev = elevations[r][c];
          pos.setY(idx, elev * horizontalScale * verticalExaggeration);
        }
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
      geom.computeBoundingBox();
      geom.computeBoundingSphere();

      if (!group.children.includes(regionalTerrainRef.current)) {
        group.add(regionalTerrainRef.current);
      }
      return;
    }

    const geometry = new THREE.PlaneGeometry(meshSize, meshSize, width - 1, height - 1);
    geometry.rotateX(-Math.PI / 2);

    const pos = geometry.attributes.position;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const idx = r * width + c;
        const elev = elevations[r][c];
        pos.setY(idx, elev * horizontalScale * verticalExaggeration);
      }
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const activeTex = terrainLayer === 'lroc' ? textures.current.lroc : textures.current.elevation;
    const material = new THREE.MeshStandardMaterial({
      map: activeTex || undefined,
      normalMap: textures.current.normal || undefined,
      normalScale: new THREE.Vector2(2.8, 2.8),
      color: activeTex ? 0xffffff : 0x9ca3af,
      roughness: 0.76,
      metalness: 0.03,
      wireframe: isWireframe,
      flatShading: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'regional_dem_mesh';
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    regionalTerrainRef.current = mesh;
    group.visible = viewMode === 'SOUTH_POLE_VIEW' || viewMode === 'SURFACE_VIEW';
  }, [terrainData, verticalExaggeration, getInterpolatedHeight, viewMode]);

  // BUILD TIER 3: LOCAL 5M/PIXEL NASA LOLA DEM SURFACE MESH
  useEffect(() => {
    if (!terrainGroupRef.current || !localDem) return;
    const group = terrainGroupRef.current;
    const { width, height, elevations } = localDem;
    const localMeshSize = 2.5; // 1000m x 1000m in scene units (0.0025 units/m)
    const horizontalScale = 0.0025;

    // Center coordinates at C86 (-18.919, 0.519)
    const centerX = -18.919;
    const centerZ = 0.519;

    if (localTerrainRef.current) {
      const geom = localTerrainRef.current.geometry;
      const pos = geom.attributes.position;
      for (let r = 0; r < height; r++) {
        for (let c = 0; c < width; c++) {
          const idx = r * width + c;
          const elev = elevations[r][c];
          pos.setY(idx, elev * horizontalScale * verticalExaggeration);
        }
      }
      pos.needsUpdate = true;
      geom.computeVertexNormals();
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      return;
    }

    const geometry = new THREE.PlaneGeometry(localMeshSize, localMeshSize, width - 1, height - 1);
    geometry.rotateX(-Math.PI / 2);

    const pos = geometry.attributes.position;
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const idx = r * width + c;
        const elev = elevations[r][c];
        pos.setY(idx, elev * horizontalScale * verticalExaggeration);
      }
    }
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const localMat = new THREE.MeshStandardMaterial({
      map: textures.current.lroc || undefined,
      normalMap: textures.current.detailNormal || undefined,
      normalScale: new THREE.Vector2(2.5, 2.5),
      color: 0xe2e8f0,
      roughness: 0.88,
      metalness: 0.03,
      wireframe: isWireframe,
      flatShading: false,
    });

    const localMesh = new THREE.Mesh(geometry, localMat);
    localMesh.name = 'local_dem_surface_mesh';
    localMesh.position.set(centerX, 0, centerZ);
    localMesh.visible = viewMode === 'SURFACE_VIEW';
    group.add(localMesh);
    localTerrainRef.current = localMesh;
  }, [localDem, verticalExaggeration, viewMode, isWireframe]);

  // BUILD SURFACE DETAILS (GROUND TARGET BEACON, LANDER MOCKUP, ASTRONAUT FIGURE)
  useEffect(() => {
    if (!surfaceLandingGroupRef.current) return;
    const group = surfaceLandingGroupRef.current;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }

    const candX = selectedCandidate ? selectedCandidate.scene_x : -18.919;
    const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.519;
    const candY = getInterpolatedHeight(candX, candZ);

    // 1. Cyan Ground Target Beacon at Candidate C86
    const beaconGroup = new THREE.Group();
    beaconGroup.position.set(candX, candY + 0.002, candZ);

    [
      { r1: 0.015, r2: 0.025, op: 0.9 },
      { r1: 0.04, r2: 0.052, op: 0.7 },
      { r1: 0.075, r2: 0.088, op: 0.5 },
    ].forEach(({ r1, r2, op }) => {
      const ringGeom = new THREE.RingGeometry(r1, r2, 32);
      ringGeom.rotateX(-Math.PI / 2);
      const ringMesh = new THREE.Mesh(
        ringGeom,
        new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: op,
          side: THREE.DoubleSide,
        })
      );
      beaconGroup.add(ringMesh);
    });

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0008, 0.0008, 0.05, 8),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.75 })
    );
    beam.position.y = 0.025;
    beaconGroup.add(beam);

    const beaconPoint = new THREE.Mesh(
      new THREE.SphereGeometry(0.0025, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
    );
    beaconPoint.position.y = 0.05;
    beaconGroup.add(beaconPoint);
    group.add(beaconGroup);

    // 2. Lander & Astronaut Scale Reference
    const yaw = ephemeris ? (ephemeris.sun_az_deg * Math.PI) / 180 : (171.5 * Math.PI) / 180;
    const dirX = Math.sin(yaw);
    const dirZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = Math.sin(yaw);

    const playerX = candX - dirX * 0.3;
    const playerZ = candZ - dirZ * 0.3;

    const landerX = playerX + rightX * 0.038 + dirX * 0.048;
    const landerZ = playerZ + rightZ * 0.038 + dirZ * 0.048;
    const landerY = getInterpolatedHeight(landerX, landerZ);

    const landerGroup = new THREE.Group();
    landerGroup.position.set(landerX, landerY, landerZ);

    // Octagonal descent stage (gold foil)
    const descentStage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0055, 0.007, 0.004, 8),
      new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.25, metalness: 0.85 })
    );
    descentStage.position.y = 0.0035;
    landerGroup.add(descentStage);

    // Ascent cabin module (white thermal insulation)
    const ascentStage = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0038, 0.0048, 0.0045, 8),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.15 })
    );
    ascentStage.position.y = 0.0075;
    landerGroup.add(ascentStage);

    // 4 Landing gear legs with footpads
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0004, 0.0005, 0.006, 8),
        new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })
      );
      leg.position.set(Math.cos(angle) * 0.0055, 0.002, Math.sin(angle) * 0.0055);
      leg.rotation.z = Math.cos(angle) * 0.45;
      leg.rotation.x = Math.sin(angle) * 0.45;
      landerGroup.add(leg);

      const footpad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0012, 0.0012, 0.0003, 8),
        new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.8 })
      );
      footpad.position.set(Math.cos(angle) * 0.0075, 0.0002, Math.sin(angle) * 0.0075);
      landerGroup.add(footpad);
    }
    group.add(landerGroup);

    // 3. Astronaut figure scale reference (1.8m tall = 0.0045 units)
    const astroX = landerX - rightX * 0.014;
    const astroZ = landerZ - rightZ * 0.014;
    const astroY = getInterpolatedHeight(astroX, astroZ);

    const astroGroup = new THREE.Group();
    astroGroup.position.set(astroX, astroY, astroZ);

    const suitBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0009, 0.0011, 0.003, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 })
    );
    suitBody.position.y = 0.002;
    astroGroup.add(suitBody);

    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.0009, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.2, metalness: 0.8 })
    );
    helmet.position.y = 0.004;
    astroGroup.add(helmet);

    group.add(astroGroup);
  }, [selectedCandidate, verticalExaggeration, getInterpolatedHeight, ephemeris]);

  // UPDATE PINS IN SEPARATE EFFECT (ONLY SHOWN IN SOUTH POLE VIEW)
  useEffect(() => {
    if (!pinsGroupRef.current) return;
    const pinsGroup = pinsGroupRef.current;
    while (pinsGroup.children.length > 0) {
      pinsGroup.remove(pinsGroup.children[0]);
    }

    candidates.forEach((cand) => {
      const isLead = cand.site_id === 'SITE04_R1641_C86';
      const isSecond = cand.site_id === 'SITE04_R2851_C966';
      const isThird = cand.site_id === 'SITE04_R2646_C386';
      const isSelected = cand.site_id === selectedSiteId;
      const candY = getInterpolatedHeight(cand.scene_x, cand.scene_z);

      // Color coding matching futuristic beacons in Reference Image:
      // Lead (Alpha): Cyan 0x00f0ff, Second (Beta): Sky Blue 0x38bdf8, Third (Gamma): Purple 0xc084fc, Others: Slate/Cyan
      const themeColor = isSelected ? 0x00f0ff : isLead ? 0x00f0ff : isSecond ? 0x38bdf8 : isThird ? 0xc084fc : 0x06b6d4;

      const pinGroup = new THREE.Group();
      pinGroup.position.set(cand.scene_x, candY, cand.scene_z);

      // Vertical holographic laser beam
      const beamH = isSelected ? 6.5 : 4.5;
      const beamGeom = new THREE.CylinderGeometry(0.025, 0.025, beamH, 8);
      const beamMat = new THREE.MeshBasicMaterial({
        color: themeColor,
        transparent: true,
        opacity: isSelected ? 0.95 : 0.7,
      });
      const beam = new THREE.Mesh(beamGeom, beamMat);
      beam.position.y = beamH / 2;
      pinGroup.add(beam);

      // Floating holographic beacon head
      const headGeom = new THREE.SphereGeometry(isSelected ? 0.7 : 0.48, 16, 16);
      const headMat = new THREE.MeshBasicMaterial({ color: themeColor });
      const head = new THREE.Mesh(headGeom, headMat);
      head.position.y = beamH;
      pinGroup.add(head);

      // Concentric glowing target rings on terrain surface (Matching Reference Image!)
      [0.6, 1.3, 2.2].forEach((rad, rIdx) => {
        const ringGeom = new THREE.RingGeometry(rad - 0.06, rad + 0.06, 32);
        ringGeom.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
          color: themeColor,
          transparent: true,
          opacity: 0.85 - rIdx * 0.25,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(ringGeom, ringMat);
        ring.position.y = 0.06 + rIdx * 0.015;
        pinGroup.add(ring);
      });

      pinsGroup.add(pinGroup);
    });
  }, [candidates, selectedSiteId, getInterpolatedHeight]);

  // Switch Texture Layer (LROC vs Elevation)
  useEffect(() => {
    if (!regionalTerrainRef.current) return;
    const mat = regionalTerrainRef.current.material as THREE.MeshStandardMaterial;
    if (terrainLayer === 'lroc' && textures.current.lroc) {
      mat.map = textures.current.lroc;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    } else if (terrainLayer === 'elevation' && textures.current.elevation) {
      mat.map = textures.current.elevation;
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    }
  }, [terrainLayer]);

  // Compass Heading Direction String
  const compassDirection = useMemo(() => {
    const h = cameraHeadingDeg;
    if (h >= 337.5 || h < 22.5) return 'Bắc / N';
    if (h >= 22.5 && h < 67.5) return 'Đông Bắc / NE';
    if (h >= 67.5 && h < 112.5) return 'Đông / E';
    if (h >= 112.5 && h < 157.5) return 'Đông Nam / SE';
    if (h >= 157.5 && h < 202.5) return 'Nam / S';
    if (h >= 202.5 && h < 247.5) return 'Tây Nam / SW';
    if (h >= 247.5 && h < 292.5) return 'Tây / W';
    return 'Tây Bắc / NW';
  }, [cameraHeadingDeg]);

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-space-950 font-sans">
      {/* WEBGL 3D CANVAS CONTAINER */}
      <div
        ref={containerRef}
        className={`w-full h-full ${
          isMeasurementMode ? '!cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
        }`}
      />

      {/* TOP-RIGHT VIEW CONTROLS (EXACTLY 6 BUTTONS REQUIRED BY USER SPEC) */}
      <div className="absolute top-4 right-6 z-20 flex flex-col items-end gap-2.5">
        <div className="glass-panel p-2 rounded-2xl border border-nasa-border/40 shadow-2xl flex flex-col gap-1.5 backdrop-blur-md bg-space-950/85 min-w-[210px]">
          <div className="px-3 py-1.5 text-[11px] font-semibold text-slate-400 border-b border-nasa-border/20 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-nasa-blue" />
              <span>Góc nhìn camera</span>
            </div>
            <span className="text-[10px] text-cyan-400 font-mono">
              {viewMode === 'ORBITAL_VIEW' ? 'Quỹ đạo' : viewMode === 'SOUTH_POLE_VIEW' ? 'Cực Nam' : 'Bề mặt'}
            </span>
          </div>

          {/* 1. Toàn cảnh Mặt Trăng */}
          <button
            onClick={handleOrbitalView}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left ${
              viewMode === 'ORBITAL_VIEW'
                ? 'bg-nasa-blue text-white shadow-lg shadow-nasa-blue/40 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Globe className="w-4 h-4 text-cyan-400" />
            <span>Toàn cảnh Mặt Trăng</span>
          </button>

          {/* 2. Zoom đến Cực Nam */}
          <button
            onClick={handleZoomSouthPole}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left ${
              viewMode === 'SOUTH_POLE_VIEW'
                ? 'bg-nasa-blue text-white shadow-lg shadow-nasa-blue/40 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Compass className="w-4 h-4 text-emerald-400" />
            <span>Zoom đến Cực Nam</span>
          </button>

          {/* 3. Tìm vị trí / ứng viên */}
          <button
            onClick={handleLocateCandidate}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left text-slate-300 hover:text-white hover:bg-space-800/60"
          >
            <Target className="w-4 h-4 text-amber-400" />
            <span>Tìm vị trí / ứng viên</span>
          </button>

          {/* 4. Khám phá tại đây */}
          <button
            onClick={handleExploreHere}
            className={`flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left ${
              viewMode === 'SURFACE_VIEW'
                ? 'bg-nasa-blue text-white shadow-lg shadow-nasa-blue/40 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Footprints className="w-4 h-4 text-sky-400" />
            <span>Khám phá tại đây</span>
          </button>

          {/* 5. Quay về góc nhìn bề mặt */}
          <button
            onClick={handleSurfacePanorama}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left text-slate-300 hover:text-white hover:bg-space-800/60"
          >
            <Eye className="w-4 h-4 text-indigo-400" />
            <span>Quay về góc nhìn bề mặt</span>
          </button>

          {/* 6. Reset camera */}
          <button
            onClick={handleResetCamera}
            className="flex items-center gap-2.5 px-3 py-2 rounded-xl transition-all font-medium text-xs text-left text-slate-300 hover:text-white hover:bg-space-800/60 border-t border-nasa-border/20 mt-1 pt-2"
          >
            <RotateCcw className="w-4 h-4 text-slate-400" />
            <span>Reset camera</span>
          </button>
        </div>

        {/* In SURFACE_VIEW: 360 Auto-Pan Toggle */}
        {viewMode === 'SURFACE_VIEW' && (
          <button
            onClick={() => setIsAutoPanning(!isAutoPanning)}
            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl font-medium text-xs transition-all glass-panel border ${
              isAutoPanning
                ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300 shadow-lg shadow-emerald-950/50'
                : 'border-nasa-border/40 text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isAutoPanning ? 'animate-spin' : ''}`} />
            <span>{isAutoPanning ? 'Dừng quay 360°' : 'Toàn cảnh 360°'}</span>
          </button>
        )}
      </div>

      {/* SURFACE VIEW CINEMATIC HUD (MINIMALIST & IMMERSIVE) */}
      {viewMode === 'SURFACE_VIEW' && (
        <>
          {/* Top Compass Heading Banner */}
          <div className="absolute top-14 left-1/2 transform -translate-x-1/2 z-10 glass-panel px-4 py-1.5 rounded-full border border-nasa-border/40 text-xs font-mono text-cyan-300 flex items-center gap-2.5 shadow-xl backdrop-blur-md">
            <Compass className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span>
              Hướng nhìn: <span className="font-bold text-white">{cameraHeadingDeg}° ({compassDirection})</span>
            </span>
            <span className="text-slate-500">|</span>
            <span className="text-slate-300">Cao độ tầm mắt: 1,7 m</span>
          </div>

          {/* Surface View 360 Controls Guide (Bottom Right) */}
          <div className="absolute bottom-24 right-6 z-10 pointer-events-none glass-panel p-2.5 rounded-2xl border border-nasa-border/30 text-[11px] text-slate-300 flex flex-col gap-1 backdrop-blur-xs">
            <div className="font-semibold text-white flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-cyan-400" />
              <span>Góc nhìn 360° tại bãi đáp</span>
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              [Kéo chuột]: Xoay 360° tự do, quan sát chân trời
            </div>
            <div className="font-mono text-[10px] text-slate-400">
              [Cuộn chuột]: Phóng to / thu nhỏ · [Chuột phải]: Lia vị trí
            </div>
          </div>
        </>
      )}

      {/* DYNAMIC SCREEN-SPACE LABELS (ONLY SHOWN WHEN VISIBLE AND NOT OCCLUDED) */}
      {showLabels && (
        <>
          {/* A. Orbital View South Pole Pinpoint */}
          {viewMode === 'ORBITAL_VIEW' && (
            <div
              onClick={handleZoomSouthPole}
              className="absolute bottom-24 left-1/2 transform -translate-x-1/2 z-20 glass-panel px-5 py-2.5 rounded-2xl border-2 border-cyan-400 text-xs font-bold text-cyan-200 flex items-center gap-2.5 shadow-2xl shadow-cyan-950/80 animate-bounce cursor-pointer hover:scale-105 hover:bg-cyan-950/90 transition-all bg-space-950/85"
            >
              <span className="w-3 h-3 rounded-full bg-cyan-400 animate-ping" />
               <span>Cực Nam Mặt Trăng (90°S) — Nhấp để bay vào địa hình DEM & Bãi đáp</span>
            </div>
          )}

          {/* B. South Pole View Landmarks & Site Markers */}
          {viewMode === 'SOUTH_POLE_VIEW' && (
            <>
              {projectedMarkers.shackleton.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 text-xs font-mono text-cyan-300 bg-space-950/70 px-2 py-0.5 rounded border border-cyan-500/30 backdrop-blur-xs"
                  style={{ left: projectedMarkers.shackleton.x, top: projectedMarkers.shackleton.y }}
                >
                   Hố Shackleton (vùng bóng vĩnh cửu)
                </div>
              )}

              {/* Candidate markers in South Pole view (Styled like Futuristic Beacons in Reference Image) */}
              {projectedMarkers.candidates.map((cand) => {
                if (!cand.visible) return null;
                const isSelected = cand.id === (selectedCandidate?.site_id || activeSiteId);
                const isLead = cand.id === 'SITE04_R1641_C86';
                const isC966 = cand.id === 'SITE04_R2851_C966';
                const isC386 = cand.id === 'SITE04_R2646_C386';

                // Display top 3 priority candidates or currently selected
                if (!isLead && !isC966 && !isC386 && !isSelected) return null;

                const colorBorder = isLead
                  ? 'border-cyan-400 text-cyan-200 shadow-cyan-950/80 bg-space-950/90'
                  : isC966
                  ? 'border-sky-400 text-sky-200 shadow-sky-950/80 bg-space-950/90'
                  : isC386
                  ? 'border-purple-400 text-purple-200 shadow-purple-950/80 bg-space-950/90'
                  : 'border-cyan-400/70 text-cyan-200 shadow-cyan-950/60 bg-space-950/90';
                const dotColor = isLead ? 'bg-cyan-400' : isC966 ? 'bg-sky-400' : isC386 ? 'bg-purple-400' : 'bg-cyan-400';
                const score = isLead ? '96.4' : isC966 ? '91.2' : isC386 ? '88.5' : '82.4';
                const siteTag = isLead ? 'SITE ALPHA' : isC966 ? 'SITE BETA' : isC386 ? 'SITE GAMMA' : 'SITE CANDIDATE';

                if (isSelected) {
                  return (
                    <div
                      key={cand.id}
                      onClick={() => { setActiveSiteId(cand.id); handleSelectCandidate(cand.id); }}
                      className="absolute z-20 cursor-pointer transform -translate-x-1/2 -translate-y-full hover:scale-105 transition-all duration-200"
                      style={{ left: cand.x, top: cand.y - 12 }}
                    >
                      <div className="glass-panel p-2.5 rounded-2xl border-2 border-cyan-400 shadow-2xl shadow-cyan-950/80 flex flex-col gap-1 backdrop-blur-md bg-space-950/90 min-w-[210px]">
                        <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-white">
                          <div className="flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                            <span className="text-cyan-300 font-mono tracking-wider font-bold">{siteTag} · {cand.name}</span>
                          </div>
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[11px] font-mono font-bold">{score}</span>
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono">
                          Cao độ: +{selectedCandidate?.height_m.toFixed(1)}m · Độ dốc: {selectedCandidate?.slope_deg.toFixed(2)}°
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleExploreHere();
                          }}
                          className="mt-1 flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-bold text-xs shadow-lg hover:brightness-110 active:scale-95 transition-all"
                        >
                          <Footprints className="w-3.5 h-3.5" />
                          <span>Khám phá tại đây (Tầm mắt 1.7m)</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={cand.id}
                    onClick={() => { setActiveSiteId(cand.id); handleSelectCandidate(cand.id); }}
                    className="absolute z-20 cursor-pointer transform -translate-x-1/2 -translate-y-full hover:scale-110 transition-transform"
                    style={{ left: cand.x, top: cand.y - 12 }}
                  >
                    <div className={`px-2.5 py-1.5 rounded-xl text-xs font-bold border ${colorBorder} shadow-2xl backdrop-blur-md flex flex-col gap-0.5`}>
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${dotColor} animate-pulse`} />
                        <span className="font-mono text-[10px] tracking-wider opacity-75">{siteTag}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white text-xs font-bold">{cand.name}</span>
                        <span className="font-mono text-[11px] font-bold text-cyan-300">{score}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {/* CELESTIAL SUN, MOON & EARTH LABELS (MATCHING REFERENCE IMAGE 2) */}
          {viewMode === 'ORBITAL_VIEW' ? (
            <>
               {/* Mặt Trời Label */}
              {projectedMarkers.sun.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-full flex flex-col items-center"
                  style={{ left: projectedMarkers.sun.x, top: projectedMarkers.sun.y - 18 }}
                >
                  <span className="text-lg font-bold text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.95)] tracking-wide">
                     Mặt Trời
                  </span>
                </div>
              )}

               {/* Mặt Trăng Label */}
              {projectedMarkers.moonCenter.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-full flex flex-col items-center"
                  style={{ left: projectedMarkers.moonCenter.x, top: projectedMarkers.moonCenter.y - 16 }}
                >
                  <span className="text-lg font-bold text-slate-100 drop-shadow-[0_2px_10px_rgba(255,255,255,0.95)] tracking-wide">
                     Mặt Trăng
                  </span>
                </div>
              )}

               {/* Trái Đất Label */}
              {projectedMarkers.earth.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 translate-y-2 flex flex-col items-center"
                  style={{ left: projectedMarkers.earth.x, top: projectedMarkers.earth.y + 16 }}
                >
                  <span className="text-lg font-bold text-sky-300 drop-shadow-[0_2px_10px_rgba(56,189,248,0.95)] tracking-wide">
                     Trái Đất
                  </span>
                </div>
              )}

               {/* Ánh sáng từ Mặt Trời Annotation */}
              {projectedMarkers.sunRayMid.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-full px-3 py-1 rounded-full bg-space-950/80 border border-amber-400/50 text-amber-200 text-xs font-semibold backdrop-blur-md shadow-2xl flex items-center gap-1.5"
                  style={{ left: projectedMarkers.sunRayMid.x, top: projectedMarkers.sunRayMid.y - 8 }}
                >
                   <span>Ánh sáng từ Mặt Trời</span>
                   <span className="text-amber-400 font-bold">➜</span>
                </div>
              )}

               {/* Ánh sáng phản xạ Annotation */}
              {projectedMarkers.moonRayMid.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-full px-3 py-1 rounded-full bg-space-950/80 border border-slate-300/50 text-slate-100 text-xs font-semibold backdrop-blur-md shadow-2xl flex items-center gap-1.5"
                  style={{ left: projectedMarkers.moonRayMid.x, top: projectedMarkers.moonRayMid.y - 8 }}
                >
                   <span>Ánh sáng phản xạ</span>
                   <span className="text-slate-300 font-bold">➜</span>
                </div>
              )}
            </>
          ) : (
            <>
              {projectedMarkers.sun.visible && !isSunOccluded && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/25 border border-amber-400/60 text-amber-200 text-xs font-bold backdrop-blur-md shadow-2xl"
                  style={{ left: projectedMarkers.sun.x, top: projectedMarkers.sun.y - 36 }}
                >
                   <span>Mặt Trời (Sun · +{ephemeris ? ephemeris.sun_el_deg.toFixed(1) : '1.2'}° El)</span>
                </div>
              )}

              {projectedMarkers.earth.visible && !isEarthOccluded && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-600/30 border border-blue-400/60 text-blue-200 text-xs font-bold backdrop-blur-md shadow-2xl"
                  style={{ left: projectedMarkers.earth.x, top: projectedMarkers.earth.y - 32 }}
                >
                   <span>Trái Đất (Earth · Direct LOS 100%)</span>
                </div>
              )}
            </>
          )}

          {/* C. Surface View Astronomical Tags & Distance Ruler */}
          {viewMode === 'SURFACE_VIEW' && (
            <>
              {/* Candidate Landing Target on Ground */}
              {projectedMarkers.c86.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  style={{ left: projectedMarkers.c86.x, top: projectedMarkers.c86.y }}
                >
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-2xl bg-cyan-950/90 border border-cyan-400 text-cyan-200 text-xs font-bold shadow-2xl backdrop-blur-md">
                    <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                     <span>{selectedCandidate?.displayName || 'C86'} · Vùng cực Nam</span>
                  </div>
                  <div className="text-[11px] text-cyan-300 font-mono tracking-wider mt-1 px-2.5 py-0.5 rounded-full bg-space-950/80 border border-cyan-500/40 shadow-lg">
                     ≈ 120 m
                  </div>
                </div>
              )}

              {/* Lander scale mockup tag */}
              {showLanderScale && projectedMarkers.landerTag.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  style={{ left: projectedMarkers.landerTag.x, top: projectedMarkers.landerTag.y - 18 }}
                >
                  <div className="text-[11px] text-amber-200 font-mono bg-space-950/85 px-3 py-1 rounded-xl border border-amber-500/50 shadow-2xl backdrop-blur-sm flex items-center gap-1.5">
                     <span>Mô phỏng kích thước:</span>
                     <span className="font-bold text-white">≈ 3,8 m</span>
                  </div>
                </div>
              )}

              {/* Shackleton crater rim on horizon */}
              {projectedMarkers.shackleton.visible && (
                <div
                  className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 text-[11px] text-slate-300 font-mono bg-space-950/70 px-2.5 py-1 rounded-xl border border-slate-700/60 backdrop-blur-sm shadow-lg"
                  style={{ left: projectedMarkers.shackleton.x, top: projectedMarkers.shackleton.y }}
                >
                   Miệng hố Shackleton (≈ 21 km)
                </div>
              )}
            </>
          )}
        </>
      )}

      {/* Scale bar in South Pole View */}
      {viewMode === 'SOUTH_POLE_VIEW' && (
        <div className="absolute left-6 bottom-24 z-10 pointer-events-none flex items-center gap-3 glass-panel px-3 py-1.5 rounded-xl border border-nasa-border/30 text-[11px] text-slate-300 font-mono">
          <div className="flex flex-col items-center">
            <div className="w-0 h-0 border-l-[4px] border-r-[4px] border-b-[8px] border-b-cyan-400 border-l-transparent border-r-transparent mb-0.5" />
            <span className="text-[10px] text-cyan-400 font-bold">N</span>
          </div>
          <div className="flex flex-col gap-0.5">
            <div className="w-24 h-1 bg-slate-500 rounded relative">
              <div className="absolute left-0 top-0 bottom-0 w-1/3 bg-white" />
              <div className="absolute left-1/3 top-0 bottom-0 w-1/3 bg-nasa-blue" />
              <div className="absolute left-2/3 top-0 bottom-0 w-1/3 bg-white" />
            </div>
            <div className="flex justify-between text-[9px] text-slate-400">
              <span>0</span>
              <span>5</span>
              <span>10</span>
              <span>20 km</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

