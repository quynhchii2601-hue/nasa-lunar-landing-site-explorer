import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Maximize2, Compass, Eye, Mountain, Video, Layers, ChevronRight, Globe, ArrowUpRight } from 'lucide-react';
import { CandidateSite, EphemerisEntry } from '../types';
import { assetUrl } from '../services/assetUrl';

interface MoonGlobeSceneProps {
  candidates: CandidateSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  ephemeris: EphemerisEntry | null;
  onNavigateToTerrain: () => void;
  showLabels?: boolean;
}

export const MoonGlobeScene: React.FC<MoonGlobeSceneProps> = ({
  candidates,
  selectedSiteId,
  onSelectSite,
  ephemeris,
  onNavigateToTerrain,
  showLabels = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const moonGlobeRef = useRef<THREE.Mesh | null>(null);
  const moonGroupRef = useRef<THREE.Group | null>(null);

  const [isAutoRotating, setIsAutoRotating] = useState(false);
  const [activeViewMode, setActiveViewMode] = useState<'orbit' | 'south_pole' | 'target'>('south_pole');

  // Animation state for smooth camera transitions
  const cameraAnimRef = useRef<{
    startTime: number;
    duration: number;
    startCamPos: THREE.Vector3;
    endCamPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    isAnimating: boolean;
  }>({
    startTime: 0,
    duration: 1000,
    startCamPos: new THREE.Vector3(),
    endCamPos: new THREE.Vector3(),
    startTarget: new THREE.Vector3(),
    endTarget: new THREE.Vector3(),
    isAnimating: false,
  });

  // 2D screen projected labels
  const [projectedMarkers, setProjectedMarkers] = useState<
    Array<{
      id: string;
      name: string;
      x: number;
      y: number;
      visible: boolean;
      isSelected: boolean;
    }>
  >([]);

  const [projectedAstro, setProjectedAstro] = useState<{
    sun: { x: number; y: number; visible: boolean };
    earth: { x: number; y: number; visible: boolean };
  }>({
    sun: { x: 0, y: 0, visible: false },
    earth: { x: 0, y: 0, visible: false },
  });

  const selectedCandidate = useMemo(() => {
    return candidates.find((c) => c.site_id === selectedSiteId) || candidates[0] || null;
  }, [candidates, selectedSiteId]);

  // Smooth camera flight
  const flyCameraTo = useCallback(
    (targetPos: THREE.Vector3, cameraPos: THREE.Vector3, duration = 1000) => {
      if (!cameraRef.current || !controlsRef.current) return;
      const anim = cameraAnimRef.current;
      anim.startTime = performance.now();
      anim.duration = duration;
      anim.startCamPos.copy(cameraRef.current.position);
      anim.endCamPos.copy(cameraPos);
      anim.startTarget.copy(controlsRef.current.target);
      anim.endTarget.copy(targetPos);
      anim.isAnimating = true;
    },
    []
  );

  // Radius of the Moon globe in 3D units
  const MOON_RADIUS = 12.0;

  // Convert latitude & longitude to 3D sphere surface
  // South pole is at lat = -90 (Y = -MOON_RADIUS)
  const getCandidateSpherePos = useCallback((c: CandidateSite): THREE.Vector3 => {
    const latRad = (c.latitude_deg * Math.PI) / 180;
    const lonRad = (c.longitude_deg * Math.PI) / 180;
    
    const y = MOON_RADIUS * Math.sin(latRad);
    const rCos = MOON_RADIUS * Math.cos(latRad);
    const x = rCos * Math.sin(lonRad);
    const z = rCos * Math.cos(lonRad);

    return new THREE.Vector3(x, y, z);
  }, [MOON_RADIUS]);

  // Apply Camera View Modes
  const handleViewMode = (mode: 'orbit' | 'south_pole' | 'target') => {
    setActiveViewMode(mode);
    if (mode === 'orbit') {
      // Wide overview of the Moon in space
      flyCameraTo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 8, 38), 1000);
    } else if (mode === 'south_pole') {
      // Focused on South Polar region
      flyCameraTo(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 5, 26), 1000);
    } else if (mode === 'target' && selectedCandidate) {
      // Zoom into selected candidate
      const candPos = getCandidateSpherePos(selectedCandidate);
      // Transform by moon group rotation
      const worldCandPos = candPos.clone();
      if (moonGroupRef.current) {
        worldCandPos.applyMatrix4(moonGroupRef.current.matrixWorld);
      }
      const camPos = worldCandPos.clone().multiplyScalar(1.35).add(new THREE.Vector3(0, 1.5, 3.0));
      flyCameraTo(worldCandPos, camPos, 1100);
    }
  };

  // Fly to selected candidate when selection changes
  useEffect(() => {
    if (selectedCandidate && activeViewMode === 'target') {
      const candPos = getCandidateSpherePos(selectedCandidate);
      const worldCandPos = candPos.clone();
      if (moonGroupRef.current) {
        worldCandPos.applyMatrix4(moonGroupRef.current.matrixWorld);
      }
      const camPos = worldCandPos.clone().multiplyScalar(1.45).add(new THREE.Vector3(0, 1.5, 3.5));
      flyCameraTo(worldCandPos, camPos, 900);
    }
  }, [selectedSiteId, selectedCandidate, activeViewMode, flyCameraTo, getCandidateSpherePos]);

  // Main Scene Setup
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // 1. SCENE
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b14); // Deep space black
    sceneRef.current = scene;

    // 2. STARFIELD (Deep space background)
    const starGeom = new THREE.BufferGeometry();
    const starCount = 3000;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      const r = 250 + Math.random() * 200;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i + 2] = r * Math.cos(phi);
    }
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x93c5fd,
      size: 1.1,
      transparent: true,
      opacity: 0.85,
    });
    const starfield = new THREE.Points(starGeom, starMat);
    scene.add(starfield);

    // 3. CAMERA
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    // Initial camera position gives a majestic full-disk view of the Moon Globe
    camera.position.set(0, 8, 36);
    cameraRef.current = camera;

    // 4. RENDERER
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // 5. ORBIT CONTROLS
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 14.0;
    controls.maxDistance = 90.0;
    controls.target.set(0, 0, 0);
    controlsRef.current = controls;

    // 6. LIGHTING (Carefully balanced to avoid clipping/overexposure)
    // Ambient light: soft space fill
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.25);
    scene.add(ambientLight);

    // Directional Sun Light: authentic contrast across lunar features
    const sunLight = new THREE.DirectionalLight(0xfff8ee, 1.35);
    sunLight.position.set(45, 20, 48);
    scene.add(sunLight);

    // Earthshine / fill light from opposite side
    const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.25);
    fillLight.position.set(-40, -10, -30);
    scene.add(fillLight);

    // 7. MOON GLOBE GROUP
    const moonGroup = new THREE.Group();
    // Rotate to face the iconic Near Side of the Moon (Earth-facing side with Mare Tranquillitatis, Imbrium, Procellarum)
    // Tilted slightly so South Pole remains visible at the lower rim
    moonGroup.rotation.x = 0.28;
    moonGroup.rotation.y = Math.PI + 0.15;
    scene.add(moonGroup);
    moonGroupRef.current = moonGroup;

    // Moon Sphere Mesh with high-contrast NASA lunar surface texture
    const moonGeom = new THREE.SphereGeometry(MOON_RADIUS, 64, 64);
    const texLoader = new THREE.TextureLoader();
    const moonTex = texLoader.load(assetUrl('data/lunar_globe.jpg'));
    moonTex.colorSpace = THREE.SRGBColorSpace;
    moonTex.wrapS = THREE.RepeatWrapping;
    moonTex.wrapT = THREE.ClampToEdgeWrapping;

    const moonMat = new THREE.MeshStandardMaterial({
      map: moonTex,
      roughness: 0.9,
      metalness: 0.02,
    });
    const moonMesh = new THREE.Mesh(moonGeom, moonMat);
    moonGroup.add(moonMesh);
    moonGlobeRef.current = moonMesh;

    // Polar Rings (88°S and 89°S latitude circles)
    [88, 89].forEach((lat) => {
      const latRad = (-lat * Math.PI) / 180;
      const rRing = MOON_RADIUS * Math.cos(latRad);
      const yRing = MOON_RADIUS * Math.sin(latRad);
      const ringGeom = new THREE.RingGeometry(rRing - 0.04, rRing + 0.04, 64);
      ringGeom.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.position.y = yRing;
      moonGroup.add(ringMesh);
    });

    // 8. SUN OBJECT (Visual Representation in Space)
    const sunAz = ephemeris ? ephemeris.sun_az_deg : 171.5;
    const sunEl = ephemeris ? ephemeris.sun_el_deg : 1.18;
    const sunAzRad = (sunAz * Math.PI) / 180;
    const sunElRad = (sunEl * Math.PI) / 180;
    const sunDist = 75.0;

    const sunX = Math.cos(sunElRad) * Math.sin(sunAzRad) * sunDist;
    const sunY = Math.sin(sunElRad) * sunDist + 15.0;
    const sunZ = -Math.cos(sunElRad) * Math.cos(sunAzRad) * sunDist;

    const sunGroup = new THREE.Group();
    sunGroup.position.set(sunX, sunY, sunZ);

    const sunSphere = new THREE.Mesh(
      new THREE.SphereGeometry(3.2, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfffaed })
    );
    sunGroup.add(sunSphere);

    const sunCorona = new THREE.Mesh(
      new THREE.RingGeometry(3.3, 7.5, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    sunCorona.lookAt(0, 0, 0);
    sunGroup.add(sunCorona);
    scene.add(sunGroup);

    // 9. EARTH OBJECT (Visual Representation with LOS line)
    const earthAz = ephemeris ? ephemeris.earth_az_deg : 123.0;
    const earthEl = ephemeris ? ephemeris.earth_el_deg : 4.17;
    const earthAzRad = (earthAz * Math.PI) / 180;
    const earthElRad = (earthEl * Math.PI) / 180;
    const earthDist = 68.0;

    const earthX = Math.cos(earthElRad) * Math.sin(earthAzRad) * earthDist;
    const earthY = Math.sin(earthElRad) * earthDist + 18.0;
    const earthZ = -Math.cos(earthElRad) * Math.cos(earthAzRad) * earthDist;

    const earthGroup = new THREE.Group();
    earthGroup.position.set(earthX, earthY, earthZ);

    // Procedural Blue Marble
    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = 256;
    earthCanvas.height = 128;
    const ctx = earthCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1d4ed8'; // Ocean
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#15803d'; // Land
      ctx.beginPath();
      ctx.arc(60, 50, 28, 0, Math.PI * 2);
      ctx.arc(170, 65, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'; // Clouds
      ctx.beginPath();
      ctx.arc(90, 40, 20, 0, Math.PI * 2);
      ctx.arc(150, 60, 26, 0, Math.PI * 2);
      ctx.fill();
    }
    const earthTex = new THREE.CanvasTexture(earthCanvas);
    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.4, 32, 32),
      new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.6 })
    );
    earthGroup.add(earthMesh);

    // Earth atmosphere glow
    const earthGlow = new THREE.Mesh(
      new THREE.RingGeometry(2.5, 3.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    earthGlow.lookAt(0, 0, 0);
    earthGroup.add(earthGlow);
    scene.add(earthGroup);

    // RESIZE LISTENER
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    // ANIMATION LOOP
    let animId: number;
    const animate = () => {
      animId = requestAnimationFrame(animate);

      // Camera smooth interpolation
      const anim = cameraAnimRef.current;
      if (anim.isAnimating && cameraRef.current && controlsRef.current) {
        const now = performance.now();
        const progress = Math.min(1.0, (now - anim.startTime) / anim.duration);
        const ease = 1 - Math.pow(1 - progress, 3);

        cameraRef.current.position.lerpVectors(anim.startCamPos, anim.endCamPos, ease);
        controlsRef.current.target.lerpVectors(anim.startTarget, anim.endTarget, ease);

        if (progress >= 1.0) {
          anim.isAnimating = false;
        }
      }

      // Auto rotation if enabled
      if (isAutoRotating && moonGroupRef.current) {
        moonGroupRef.current.rotation.y += 0.002;
      }

      controls.update();
      renderer.render(scene, camera);

      // Project labels to 2D screen coordinates
      if (cameraRef.current && containerRef.current && moonGroupRef.current) {
        const cam = cameraRef.current;
        const contW = containerRef.current.clientWidth;
        const contH = containerRef.current.clientHeight;

        // Project Candidate Markers
        const markers = candidates.map((c) => {
          const localPos = getCandidateSpherePos(c);
          const worldPos = localPos.clone().applyMatrix4(moonGroupRef.current!.matrixWorld);
          
          // Check if facing camera
          const normal = worldPos.clone().normalize();
          const camDir = cam.position.clone().sub(worldPos).normalize();
          const isFacing = normal.dot(camDir) > -0.15; // slightly lenient for horizon edge

          const proj = worldPos.clone().project(cam);
          const x = ((proj.x + 1) * contW) / 2;
          const y = ((-proj.y + 1) * contH) / 2;
          const visible = isFacing && proj.z > 0 && proj.z < 1;

          return {
            id: c.site_id,
            name: c.displayName,
            x,
            y,
            visible,
            isSelected: c.site_id === selectedSiteId,
          };
        });
        setProjectedMarkers(markers);

        // Project Sun & Earth
        const sunWorld = sunGroup.position.clone().project(cam);
        const earthWorld = earthGroup.position.clone().project(cam);

        setProjectedAstro({
          sun: {
            x: ((sunWorld.x + 1) * contW) / 2,
            y: ((-sunWorld.y + 1) * contH) / 2,
            visible: sunWorld.z > 0 && sunWorld.z < 1,
          },
          earth: {
            x: ((earthWorld.x + 1) * contW) / 2,
            y: ((-earthWorld.y + 1) * contH) / 2,
            visible: earthWorld.z > 0 && earthWorld.z < 1,
          },
        });
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [ephemeris, isAutoRotating, MOON_RADIUS, getCandidateSpherePos, candidates, selectedSiteId]);

  // Update Candidate 3D Pins on the Moon Globe
  const candidatePinsGroupRef = useRef<THREE.Group | null>(null);
  useEffect(() => {
    if (!moonGroupRef.current) return;
    const moonGroup = moonGroupRef.current;

    if (candidatePinsGroupRef.current) {
      moonGroup.remove(candidatePinsGroupRef.current);
    }

    const pinsGroup = new THREE.Group();
    pinsGroup.name = 'candidate_pins';

    candidates.forEach((c) => {
      const pos = getCandidateSpherePos(c);
      const isSelected = c.site_id === selectedSiteId;
      const isLeader = c.site_id === 'SITE04_R1641_C86';

      const pinGroup = new THREE.Group();
      pinGroup.position.copy(pos);

      // Align pin normal to sphere surface
      const normal = pos.clone().normalize();
      pinGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), normal);

      // Pin stem
      const stemHeight = isSelected ? 1.6 : 1.0;
      const stemGeom = new THREE.CylinderGeometry(0.06, 0.08, stemHeight, 16);
      stemGeom.translate(0, stemHeight / 2, 0);
      const stemColor = isSelected ? 0x22c55e : isLeader ? 0x10b981 : 0x38bdf8;
      const stemMat = new THREE.MeshBasicMaterial({ color: stemColor });
      const stem = new THREE.Mesh(stemGeom, stemMat);
      pinGroup.add(stem);

      // Pin Head / Glowing Beacon
      const headGeom = new THREE.SphereGeometry(isSelected ? 0.32 : 0.22, 16, 16);
      headGeom.translate(0, stemHeight, 0);
      const headMat = new THREE.MeshBasicMaterial({ color: stemColor });
      const head = new THREE.Mesh(headGeom, headMat);
      pinGroup.add(head);

      // Ground beacon circle
      const circleGeom = new THREE.RingGeometry(0.2, 0.45, 32);
      circleGeom.rotateX(-Math.PI / 2);
      const circleMat = new THREE.MeshBasicMaterial({
        color: stemColor,
        transparent: true,
        opacity: isSelected ? 0.8 : 0.45,
        side: THREE.DoubleSide,
      });
      const circle = new THREE.Mesh(circleGeom, circleMat);
      pinGroup.add(circle);

      pinsGroup.add(pinGroup);
    });

    moonGroup.add(pinsGroup);
    candidatePinsGroupRef.current = pinsGroup;
  }, [candidates, selectedSiteId, getCandidateSpherePos]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-space-950">
      {/* 3D WebGL Canvas Container */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top Right Mode / Quick Navigation Controls */}
      <div className="absolute right-4 top-20 z-20 flex flex-col items-end gap-2.5">
        {/* View Mode Presets */}
        <div className="glass-panel p-1.5 rounded-2xl border border-nasa-border/40 shadow-xl flex flex-col gap-1 text-xs">
          <button
            onClick={() => handleViewMode('south_pole')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activeViewMode === 'south_pole'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Cực Nam Mặt Trăng</span>
          </button>

          <button
            onClick={() => handleViewMode('orbit')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activeViewMode === 'orbit'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Toàn cảnh quỹ đạo</span>
          </button>

          <button
            onClick={() => handleViewMode('target')}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activeViewMode === 'target'
                ? 'bg-nasa-green text-white shadow-md shadow-nasa-green/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Đến ứng viên ({selectedCandidate?.displayName})</span>
          </button>
        </div>

        {/* Action Button: Jump directly into 3D DEM local terrain */}
        <button
          onClick={onNavigateToTerrain}
          className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-gradient-to-r from-nasa-blue to-cyan-500 hover:from-blue-600 hover:to-cyan-400 text-white font-semibold text-xs shadow-lg shadow-nasa-blue/40 border border-cyan-400/30 transition-all transform hover:scale-105 active:scale-95"
        >
          <Mountain className="w-4 h-4" />
          <span>Khám phá Địa hình 3D (DEM)</span>
          <ArrowUpRight className="w-4 h-4" />
        </button>

        {/* Rotation toggle */}
        <button
          onClick={() => setIsAutoRotating(!isAutoRotating)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs glass-panel border transition-all ${
            isAutoRotating
              ? 'border-nasa-cyan text-nasa-cyan bg-cyan-950/40'
              : 'border-nasa-border/40 text-slate-300 hover:text-white'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isAutoRotating ? 'Dừng xoay' : 'Tự động xoay'}</span>
        </button>
      </div>

      {/* 2D Billboard Labels for Sun & Earth */}
      {projectedAstro.sun.visible && (
        <div
          className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-medium backdrop-blur-sm"
          style={{ left: projectedAstro.sun.x, top: projectedAstro.sun.y - 28 }}
        >
          <span>☀️ Mặt Trời (El: {ephemeris?.sun_el_deg.toFixed(1)}°)</span>
        </div>
      )}

      {projectedAstro.earth.visible && (
        <div
          className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-[11px] font-medium backdrop-blur-sm"
          style={{ left: projectedAstro.earth.x, top: projectedAstro.earth.y - 26 }}
        >
          <span>🌍 Trái Đất (Earth LOS)</span>
        </div>
      )}

      {/* 2D Screen Candidate Labels */}
      {showLabels &&
        projectedMarkers.map((m) => {
          if (!m.visible) return null;
          const isSelected = m.isSelected;
          const isLead = m.name === 'C86';

          return (
            <div
              key={m.id}
              onClick={() => onSelectSite(m.id)}
              className={`absolute z-10 cursor-pointer transform -translate-x-1/2 -translate-y-full transition-all duration-200 ${
                isSelected ? 'scale-110 z-20' : 'scale-95 hover:scale-105'
              }`}
              style={{ left: m.x, top: m.y - 12 }}
            >
              <div
                className={`flex items-center gap-1 px-2 py-1 rounded-xl shadow-lg border text-xs font-semibold backdrop-blur-md transition-all ${
                  isSelected
                    ? 'bg-nasa-green/90 text-white border-green-300 ring-2 ring-green-400/50'
                    : isLead
                    ? 'bg-space-900/85 text-nasa-green border-nasa-green/60'
                    : 'bg-space-900/80 text-slate-200 border-nasa-border/50 hover:border-nasa-blue'
                }`}
              >
                <span>{m.name}</span>
                {isLead && <span className="text-[10px] text-green-300">★</span>}
              </div>
            </div>
          );
        })}

      {/* Scientific Notice Banner (Bottom Center) */}
      <div className="absolute bottom-20 left-1/2 transform -translate-x-1/2 z-10 glass-panel px-4 py-1.5 rounded-full border border-nasa-border/40 text-[11px] text-slate-300 flex items-center gap-2 shadow-xl">
        <span className="w-2 h-2 rounded-full bg-nasa-blue animate-pulse" />
        <span>Mô hình 3D Quả cầu Mặt Trăng · Tọa độ NASA LROC & LOLA · Vùng Cực Nam Mặt Trăng</span>
      </div>
    </div>
  );
};
