import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Maximize2, Compass, Eye, Mountain, Video, Layers, ChevronDown, Sparkles } from 'lucide-react';
import { CandidateSite, EphemerisEntry, TerrainDemData, CameraPreset } from '../types';
import { assetUrl } from '../services/assetUrl';

interface Lunar3DSceneProps {
  terrainData: TerrainDemData | null;
  candidates: CandidateSite[];
  selectedSiteId: string;
  onSelectSite: (siteId: string) => void;
  ephemeris: EphemerisEntry | null;
  terrainLayer: 'lroc' | 'elevation';
  onSelectLayer: (layer: 'lroc' | 'elevation') => void;
  verticalExaggeration: number;
  onSelectExaggeration: (factor: number) => void;
  showLabels: boolean;
}

export const Lunar3DScene: React.FC<Lunar3DSceneProps> = ({
  terrainData,
  candidates,
  selectedSiteId,
  onSelectSite,
  ephemeris,
  terrainLayer,
  onSelectLayer,
  verticalExaggeration,
  onSelectExaggeration,
  showLabels,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);

  // Diagnostic mode toggle for Phase 1 verification (wireframe)
  const [isWireframe, setIsWireframe] = useState<boolean>(false);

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

  // Active camera preset
  const [activePreset, setActivePreset] = useState<CameraPreset>('oblique');

  // 2D screen projections for billboard labels
  const [projectedLabels, setProjectedLabels] = useState<{
    sun: { x: number; y: number; visible: boolean };
    earth: { x: number; y: number; visible: boolean };
    earthLosMid: { x: number; y: number; visible: boolean };
    candidates: Array<{ id: string; name: string; x: number; y: number; visible: boolean; isSelected: boolean }>;
    craters: Array<{ name: string; x: number; y: number; visible: boolean }>;
  }>({
    sun: { x: 0, y: 0, visible: false },
    earth: { x: 0, y: 0, visible: false },
    earthLosMid: { x: 0, y: 0, visible: false },
    candidates: [],
    craters: [],
  });

  const selectedCandidate = useMemo(() => {
    return candidates.find((c) => c.site_id === selectedSiteId) || candidates[0] || null;
  }, [candidates, selectedSiteId]);

  // Texture references
  const textures = useRef<{
    lroc: THREE.Texture | null;
    elevation: THREE.Texture | null;
    normal: THREE.Texture | null;
  }>({ lroc: null, elevation: null, normal: null });

  // Smooth camera flight function
  const flyCameraTo = useCallback(
    (targetPos: THREE.Vector3, cameraPos: THREE.Vector3, duration = 900) => {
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

  // Apply Camera Preset
  const applyCameraPreset = useCallback(
    (preset: CameraPreset) => {
      setActivePreset(preset);
      const candX = selectedCandidate ? selectedCandidate.scene_x : -18.9;
      const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.5;
      const candY = selectedCandidate ? selectedCandidate.height_m * 0.0025 * verticalExaggeration : 3.2;

      if (preset === 'oblique') {
        // Oblique view: tilted perspective showcasing craters and candidate ridge
        flyCameraTo(
          new THREE.Vector3(candX, candY, candZ),
          new THREE.Vector3(candX + 7.0, candY + 8.5, candZ + 15.0),
          1000
        );
      } else if (preset === 'top') {
        // Top view: nadir vertical view over the 16km South Pole site
        flyCameraTo(
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 44.0, 0.01),
          1000
        );
      } else if (preset === 'surface') {
        // Surface view: astronaut eye-level perspective looking towards crater rim
        flyCameraTo(
          new THREE.Vector3(candX - 6.0, candY + 0.7, candZ - 6.0),
          new THREE.Vector3(candX + 1.2, candY + 0.8, candZ + 1.8),
          1100
        );
      } else if (preset === 'reset') {
        // Reset view: wide overview of the 16km site
        flyCameraTo(
          new THREE.Vector3(-6, 2, 0),
          new THREE.Vector3(0, 24, 34),
          900
        );
      }
    },
    [flyCameraTo, selectedCandidate, verticalExaggeration]
  );

  // Fly to selected candidate when selection changes
  useEffect(() => {
    if (selectedCandidate && activePreset !== 'top') {
      const candX = selectedCandidate.scene_x;
      const candZ = selectedCandidate.scene_z;
      const candY = selectedCandidate.height_m * 0.0025 * verticalExaggeration;
      flyCameraTo(
        new THREE.Vector3(candX, candY, candZ),
        new THREE.Vector3(candX + 7.0, candY + 8.5, candZ + 15.0),
        850
      );
    }
  }, [selectedSiteId, selectedCandidate, verticalExaggeration, flyCameraTo, activePreset]);

  // 1. Initialize Three.js Scene
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    // SCENE
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x050b14); // Deep space black
    sceneRef.current = scene;

    // STARFIELD (Deep Space)
    const starGeom = new THREE.BufferGeometry();
    const starCount = 2800;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      const r = 240 + Math.random() * 200;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPositions[i + 2] = r * Math.cos(phi);
    }
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 1.0,
      transparent: true,
      opacity: 0.8,
    });
    const starfield = new THREE.Points(starGeom, starMat);
    scene.add(starfield);

    // CAMERA
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 1000);
    // Initial camera at oblique angle looking at C86 ridge
    camera.position.set(-10, 16, 26);
    cameraRef.current = camera;

    // RENDERER
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // ORBIT CONTROLS
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 2.0;
    controls.maxDistance = 140.0;
    controls.target.set(-10, 2.5, 0);
    controlsRef.current = controls;

    // LIGHTING (ROBUST ILLUMINATION SETUP)
    // 1. Ambient Light: Pure white ambient ensures crater floors and slopes are NEVER pitch black
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(ambientLight);

    // 2. Main Directional Light (Sun): elevated angle to cast crisp relief without occlusion
    const mainSunLight = new THREE.DirectionalLight(0xfff8ee, 2.0);
    mainSunLight.position.set(20, 28, 45);
    mainSunLight.target.position.set(0, 0, 0);
    scene.add(mainSunLight);
    scene.add(mainSunLight.target);

    // 3. Earthshine / Fill Light: from opposite direction to reveal subtle ridge slopes
    const fillLight = new THREE.DirectionalLight(0x94a3b8, 0.45);
    fillLight.position.set(-25, 20, -35);
    fillLight.target.position.set(0, 0, 0);
    scene.add(fillLight);
    scene.add(fillLight.target);

    // PRELOAD HIGH-RES TEXTURES
    const texLoader = new THREE.TextureLoader();

    // 1. Normal Map from LOLA DEM 5m
    texLoader.load(assetUrl('data/lunar_normal_map.png'), (tex) => {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.normal = tex;
      if (terrainMeshRef.current) {
        const mat = terrainMeshRef.current.material as THREE.MeshStandardMaterial;
        mat.normalMap = tex;
        mat.normalScale = new THREE.Vector2(1.4, 1.4);
        mat.needsUpdate = true;
      }
    });

    // 2. NASA LROC Lunar Realistic Texture (Default)
    texLoader.load(assetUrl('data/lroc_surface.jpg'), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.lroc = tex;
      if (terrainMeshRef.current && terrainLayer === 'lroc') {
        const mat = terrainMeshRef.current.material as THREE.MeshStandardMaterial;
        mat.map = tex;
        mat.needsUpdate = true;
      }
    });

    // 3. Elevation Heatmap Texture
    texLoader.load(assetUrl('data/elevation_colormap.jpg'), (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      textures.current.elevation = tex;
      if (terrainMeshRef.current && terrainLayer === 'elevation') {
        const mat = terrainMeshRef.current.material as THREE.MeshStandardMaterial;
        mat.map = tex;
        mat.needsUpdate = true;
      }
    });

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

    // RENDER / ANIMATION LOOP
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

      controls.update();
      renderer.render(scene, camera);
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
  }, []);

  // 2. Build or Update Terrain Geometry from LOLA DEM
  useEffect(() => {
    if (!sceneRef.current || !terrainData) return;
    const scene = sceneRef.current;

    const { width, height, elevations } = terrainData;
    const meshSize = 40.0; // 40 units representing 16,000 meters
    const horizontalScale = 40.0 / 16000.0; // 0.0025 units/meter

    if (terrainMeshRef.current) {
      // If geometry exists, update vertex heights smoothly
      const geom = terrainMeshRef.current.geometry;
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

    // First time mesh creation
    const geometry = new THREE.PlaneGeometry(meshSize, meshSize, width - 1, height - 1);
    geometry.rotateX(-Math.PI / 2); // X=East, -Z=North, Y=Up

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

    // Default to Lunar Realistic (LROC surface)
    const activeTex = terrainLayer === 'lroc' ? textures.current.lroc : textures.current.elevation;

    const material = new THREE.MeshStandardMaterial({
      map: activeTex || undefined,
      normalMap: textures.current.normal || undefined,
      normalScale: new THREE.Vector2(1.4, 1.4),
      color: activeTex ? 0xffffff : 0x9ca3af,
      roughness: 0.82,
      metalness: 0.03,
      wireframe: isWireframe,
      flatShading: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'lunar_terrain';
    scene.add(mesh);
    terrainMeshRef.current = mesh;

    // Latitude guide rings (88°S and 89°S)
    const ringGroup = new THREE.Group();
    ringGroup.name = 'lat_rings';
    [7.5, 14.5].forEach((rad) => {
      const ringGeom = new THREE.RingGeometry(rad - 0.06, rad + 0.06, 64);
      ringGeom.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
      });
      const ringMesh = new THREE.Mesh(ringGeom, ringMat);
      ringMesh.position.y = 0.15;
      ringGroup.add(ringMesh);
    });
    scene.add(ringGroup);

    return () => {
      if (terrainMeshRef.current) {
        scene.remove(terrainMeshRef.current);
      }
    };
  }, [terrainData, verticalExaggeration]);

  // Wireframe toggle
  useEffect(() => {
    if (terrainMeshRef.current) {
      const mat = terrainMeshRef.current.material as THREE.MeshStandardMaterial;
      mat.wireframe = isWireframe;
      mat.needsUpdate = true;
    }
  }, [isWireframe]);

  // 3. Switch Texture Layer (LROC vs Elevation Heatmap)
  useEffect(() => {
    if (!terrainMeshRef.current) return;
    const mat = terrainMeshRef.current.material as THREE.MeshStandardMaterial;
    if (terrainLayer === 'lroc' && textures.current.lroc) {
      mat.map = textures.current.lroc;
      mat.normalScale = new THREE.Vector2(1.4, 1.4);
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    } else if (terrainLayer === 'elevation' && textures.current.elevation) {
      mat.map = textures.current.elevation;
      mat.normalScale = new THREE.Vector2(1.0, 1.0);
      mat.color.setHex(0xffffff);
      mat.needsUpdate = true;
    }
  }, [terrainLayer]);

  // 4. Astronomical Sun & Earth Visual Objects in Space
  const sunGroupRef = useRef<THREE.Group | null>(null);
  const earthGroupRef = useRef<THREE.Group | null>(null);
  const losLineRef = useRef<THREE.Line | null>(null);

  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    // Cleanup
    if (sunGroupRef.current) scene.remove(sunGroupRef.current);
    if (earthGroupRef.current) scene.remove(earthGroupRef.current);
    if (losLineRef.current) scene.remove(losLineRef.current);

    // Ephemeris values
    const sunAz = ephemeris ? ephemeris.sun_az_deg : 171.5;
    const sunEl = ephemeris ? ephemeris.sun_el_deg : 1.18;
    const earthAz = ephemeris ? ephemeris.earth_az_deg : 123.0;
    const earthEl = ephemeris ? ephemeris.earth_el_deg : 4.17;

    const sunDist = 74.0;
    const earthDist = 66.0;

    const sunAzRad = (sunAz * Math.PI) / 180;
    const sunElRad = Math.max(0.025, (sunEl * Math.PI) / 180);
    const sunX = Math.cos(sunElRad) * Math.sin(sunAzRad) * sunDist;
    const sunY = Math.sin(sunElRad) * sunDist + 12.0;
    const sunZ = -Math.cos(sunElRad) * Math.cos(sunAzRad) * sunDist;

    const earthAzRad = (earthAz * Math.PI) / 180;
    const earthElRad = Math.max(0.075, (earthEl * Math.PI) / 180);
    const earthX = Math.cos(earthElRad) * Math.sin(earthAzRad) * earthDist;
    const earthY = Math.sin(earthElRad) * earthDist + 14.0;
    const earthZ = -Math.cos(earthElRad) * Math.cos(earthAzRad) * earthDist;

    // SUN OBJECT
    const sunGroup = new THREE.Group();
    sunGroup.position.set(sunX, sunY, sunZ);

    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(3.0, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfffaea })
    );
    sunGroup.add(sunMesh);

    const coronaMesh = new THREE.Mesh(
      new THREE.RingGeometry(3.1, 7.0, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    coronaMesh.lookAt(0, 0, 0);
    sunGroup.add(coronaMesh);

    scene.add(sunGroup);
    sunGroupRef.current = sunGroup;

    // EARTH OBJECT
    const earthGroup = new THREE.Group();
    earthGroup.position.set(earthX, earthY, earthZ);

    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = 256;
    earthCanvas.height = 128;
    const ctx = earthCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.arc(60, 50, 26, 0, Math.PI * 2);
      ctx.arc(170, 65, 30, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(80, 45, 18, 0, Math.PI * 2);
      ctx.arc(140, 55, 24, 0, Math.PI * 2);
      ctx.fill();
    }
    const earthTex = new THREE.CanvasTexture(earthCanvas);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.5, 32, 32),
      new THREE.MeshStandardMaterial({ map: earthTex, roughness: 0.65 })
    );
    earthGroup.add(earthMesh);

    const atmosMesh = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.8, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    atmosMesh.lookAt(0, 0, 0);
    earthGroup.add(atmosMesh);

    scene.add(earthGroup);
    earthGroupRef.current = earthGroup;

    // EARTH LOS COMMUNICATION BEAM
    const candX = selectedCandidate ? selectedCandidate.scene_x : -18.9;
    const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.5;
    const candY = selectedCandidate ? selectedCandidate.height_m * 0.0025 * verticalExaggeration : 3.2;

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(candX, candY + 0.6, candZ),
      new THREE.Vector3(earthX * 0.4, earthY * 0.5 + 8, earthZ * 0.4),
      new THREE.Vector3(earthX, earthY, earthZ)
    );
    const points = curve.getPoints(50);
    const losGeom = new THREE.BufferGeometry().setFromPoints(points);
    const losMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 1.5,
      gapSize: 0.8,
      transparent: true,
      opacity: 0.75,
    });
    const losLine = new THREE.Line(losGeom, losMat);
    losLine.computeLineDistances();
    scene.add(losLine);
    losLineRef.current = losLine;
  }, [ephemeris, selectedCandidate, verticalExaggeration]);

  // 5. Update Candidate 3D Pins on the DEM Mesh
  const pinsGroupRef = useRef<THREE.Group | null>(null);
  useEffect(() => {
    if (!sceneRef.current) return;
    const scene = sceneRef.current;

    if (pinsGroupRef.current) scene.remove(pinsGroupRef.current);

    const group = new THREE.Group();
    group.name = 'candidate_pins';

    candidates.forEach((cand) => {
      const isSelected = cand.site_id === selectedSiteId;
      const isLead = cand.site_id === 'SITE04_R1641_C86';
      const candX = cand.scene_x;
      const candZ = cand.scene_z;
      const candY = cand.height_m * 0.0025 * verticalExaggeration;

      const pinGroup = new THREE.Group();
      pinGroup.position.set(candX, candY, candZ);

      // Vertical stem
      const stemHeight = isSelected ? 2.2 : 1.4;
      const stemGeom = new THREE.CylinderGeometry(0.06, 0.08, stemHeight, 16);
      stemGeom.translate(0, stemHeight / 2, 0);
      const stemColor = isSelected ? 0x22c55e : isLead ? 0x10b981 : 0x38bdf8;
      const stemMat = new THREE.MeshBasicMaterial({ color: stemColor });
      const stem = new THREE.Mesh(stemGeom, stemMat);
      pinGroup.add(stem);

      // Glowing Head
      const headGeom = new THREE.SphereGeometry(isSelected ? 0.42 : 0.28, 16, 16);
      headGeom.translate(0, stemHeight, 0);
      const headMat = new THREE.MeshBasicMaterial({ color: stemColor });
      const head = new THREE.Mesh(headGeom, headMat);
      pinGroup.add(head);

      // Ground beacon circle
      const groundGeom = new THREE.RingGeometry(0.3, 0.65, 32);
      groundGeom.rotateX(-Math.PI / 2);
      const groundMat = new THREE.MeshBasicMaterial({
        color: stemColor,
        transparent: true,
        opacity: isSelected ? 0.85 : 0.45,
        side: THREE.DoubleSide,
      });
      const ground = new THREE.Mesh(groundGeom, groundMat);
      ground.position.y = 0.04;
      pinGroup.add(ground);

      group.add(pinGroup);
    });

    scene.add(group);
    pinsGroupRef.current = group;
  }, [candidates, selectedSiteId, verticalExaggeration]);

  // 6. Update Screen-Space 2D Billboard Labels each frame
  useEffect(() => {
    let animId: number;
    const updateLabels = () => {
      animId = requestAnimationFrame(updateLabels);
      if (!cameraRef.current || !containerRef.current) return;
      const cam = cameraRef.current;
      const contW = containerRef.current.clientWidth;
      const contH = containerRef.current.clientHeight;

      const project = (pos: THREE.Vector3) => {
        const p = pos.clone().project(cam);
        return {
          x: ((p.x + 1) * contW) / 2,
          y: ((-p.y + 1) * contH) / 2,
          visible: p.z > 0 && p.z < 1,
        };
      };

      // Project Sun & Earth
      if (sunGroupRef.current && earthGroupRef.current) {
        const sunP = project(sunGroupRef.current.position);
        const earthP = project(earthGroupRef.current.position);

        const candX = selectedCandidate ? selectedCandidate.scene_x : -18.9;
        const candZ = selectedCandidate ? selectedCandidate.scene_z : 0.5;
        const candY = selectedCandidate ? selectedCandidate.height_m * 0.0025 * verticalExaggeration : 3.2;
        const midP = project(
          new THREE.Vector3(
            (candX + earthGroupRef.current.position.x) / 2,
            (candY + earthGroupRef.current.position.y) / 2 + 3,
            (candZ + earthGroupRef.current.position.z) / 2
          )
        );

        // Project Candidate Pins
        const candLabels = candidates.map((cand) => {
          const y = cand.height_m * 0.0025 * verticalExaggeration + 1.8;
          const p = project(new THREE.Vector3(cand.scene_x, y, cand.scene_z));
          return {
            id: cand.site_id,
            name: cand.displayName,
            x: p.x,
            y: p.y,
            visible: p.visible,
            isSelected: cand.site_id === selectedSiteId,
          };
        });

        // Crater landmarks
        const craters = [
          { name: 'Cực Nam (90°S)', x: 0, y: 0, z: 0 },
          { name: 'Shackleton', x: 14.5, y: -4.5, z: 1.5 },
          { name: 'de Gerlache', x: 15.0, y: -2.8, z: -14.0 },
          { name: 'Crater C', x: -4.0, y: 1.2, z: -11.0 },
        ].map((cr) => {
          const p = project(new THREE.Vector3(cr.x, cr.y, cr.z));
          return { name: cr.name, x: p.x, y: p.y, visible: p.visible };
        });

        setProjectedLabels({
          sun: sunP,
          earth: earthP,
          earthLosMid: midP,
          candidates: candLabels,
          craters,
        });
      }
    };
    animate();
    function animate() {
      animId = requestAnimationFrame(updateLabels);
    }
    return () => cancelAnimationFrame(animId);
  }, [candidates, selectedSiteId, selectedCandidate, verticalExaggeration]);

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-space-950">
      {/* 3D WebGL Canvas Container */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* 2D Billboard Labels for Sun & Earth */}
      {projectedLabels.sun.visible && (
        <div
          className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-medium backdrop-blur-sm"
          style={{ left: projectedLabels.sun.x, top: projectedLabels.sun.y - 28 }}
        >
          <span>☀️ Mặt Trời (Góc tới ~85,33°)</span>
        </div>
      )}

      {projectedLabels.earth.visible && (
        <div
          className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/40 text-blue-200 text-[11px] font-medium backdrop-blur-sm"
          style={{ left: projectedLabels.earth.x, top: projectedLabels.earth.y - 28 }}
        >
          <span>🌍 Trái Đất (Earth LOS)</span>
        </div>
      )}

      {projectedLabels.earthLosMid.visible && (
        <div
          className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 text-[10px] text-cyan-300 font-mono tracking-wider bg-space-950/70 px-2 py-0.5 rounded border border-cyan-500/30 backdrop-blur-sm"
          style={{ left: projectedLabels.earthLosMid.x, top: projectedLabels.earthLosMid.y }}
        >
          <span>((•)) Đường truyền liên lạc (LOS 100%)</span>
        </div>
      )}

      {/* 2D Candidate Marker Labels */}
      {showLabels &&
        projectedLabels.candidates.map((cand) => {
          if (!cand.visible) return null;
          const isSelected = cand.isSelected;
          const isLead = cand.name === 'C86';

          return (
            <div
              key={cand.id}
              onClick={() => onSelectSite(cand.id)}
              className={`absolute z-10 cursor-pointer transform -translate-x-1/2 -translate-y-full transition-transform duration-150 ${
                isSelected ? 'scale-110 z-20' : 'scale-90 hover:scale-100'
              }`}
              style={{ left: cand.x, top: cand.y - 12 }}
            >
              <div
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl shadow-lg border text-xs font-bold backdrop-blur-md transition-all ${
                  isSelected
                    ? 'bg-nasa-green/90 text-white border-green-300 ring-2 ring-green-400/50'
                    : isLead
                    ? 'bg-space-900/85 text-nasa-green border-nasa-green/60'
                    : 'bg-space-900/80 text-amber-300 border-amber-500/40 hover:border-nasa-blue'
                }`}
              >
                <div
                  className={`w-2 h-2 rounded-full ${
                    isSelected ? 'bg-white animate-ping' : isLead ? 'bg-nasa-green' : 'bg-amber-400'
                  }`}
                />
                <span>{cand.name}</span>
              </div>
            </div>
          );
        })}

      {/* 2D Crater Landmark Labels */}
      {showLabels &&
        projectedLabels.craters.map((cr) => {
          if (!cr.visible) return null;
          return (
            <div
              key={cr.name}
              className="absolute z-10 pointer-events-none transform -translate-x-1/2 -translate-y-1/2 text-[11px] text-slate-300 font-medium tracking-wide bg-space-950/60 px-2 py-0.5 rounded-full border border-slate-700/50 backdrop-blur-xs flex items-center gap-1"
              style={{ left: cr.x, top: cr.y }}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
              <span>{cr.name}</span>
            </div>
          );
        })}

      {/* Right Action Presets Controls */}
      <div className="absolute right-4 top-20 z-20 flex flex-col items-end gap-2">
        {/* Camera Preset Toolbar */}
        <div className="glass-panel p-1.5 rounded-2xl border border-nasa-border/40 shadow-xl flex flex-col gap-1 text-xs">
          <button
            onClick={() => applyCameraPreset('oblique')}
            title="Góc nhìn nghiêng 3D"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activePreset === 'oblique'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>Góc nghiêng 3D</span>
          </button>

          <button
            onClick={() => applyCameraPreset('top')}
            title="Nhìn thẳng từ trên xuống"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activePreset === 'top'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Nhìn từ trên đỉnh (Top)</span>
          </button>

          <button
            onClick={() => applyCameraPreset('surface')}
            title="Góc nhìn cận bề mặt"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activePreset === 'surface'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <Mountain className="w-3.5 h-3.5" />
            <span>Cận cảnh bề mặt</span>
          </button>

          <button
            onClick={() => applyCameraPreset('reset')}
            title="Đặt lại góc nhìn"
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl transition-all ${
              activePreset === 'reset'
                ? 'bg-nasa-blue text-white shadow-md shadow-nasa-blue/30 font-medium'
                : 'text-slate-300 hover:text-white hover:bg-space-800/60'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại toàn cảnh</span>
          </button>
        </div>

        {/* Diagnostic Wireframe Toggle for Phase 1 verification */}
        <button
          onClick={() => setIsWireframe(!isWireframe)}
          className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs glass-panel border transition-all ${
            isWireframe
              ? 'border-amber-400 text-amber-300 bg-amber-950/40'
              : 'border-nasa-border/40 text-slate-400 hover:text-white'
          }`}
          title="Bật/tắt lưới khung dây DEM kiểm tra hình học 3D"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{isWireframe ? 'Tắt khung dây' : 'Lưới khung dây DEM'}</span>
        </button>
      </div>

      {/* Scale & Direction Marker (Bottom Left) */}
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
            <span>15 km</span>
          </div>
        </div>
      </div>
    </div>
  );
};
