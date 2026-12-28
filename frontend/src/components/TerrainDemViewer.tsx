import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { 
  Eye, 
  Mountain, 
  RotateCcw, 
  Sliders, 
  Maximize2, 
  Sun, 
  Radio, 
  ArrowLeft 
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { fetchTerrainDem } from '../services/dataService';
import { assetUrl } from '../services/assetUrl';

export const TerrainDemViewer: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const terrainMeshRef = useRef<THREE.Mesh | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);

  const {
    candidates,
    selectedSiteId,
    setSelectedSiteId,
    terrainDem,
    setTerrainDem,
    viewMode,
    setViewMode,
    verticalExaggeration,
    setVerticalExaggeration,
    activeTerrainLayer,
    setActiveTerrainLayer,
    showLabels,
  } = useAppStore();

  const [isLoadingDem, setIsLoadingDem] = useState<boolean>(!terrainDem);
  const selectedCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];

  // Load DEM data if not already present
  useEffect(() => {
    if (!terrainDem) {
      setIsLoadingDem(true);
      fetchTerrainDem().then((data) => {
        setTerrainDem(data);
        setIsLoadingDem(false);
      });
    }
  }, [terrainDem, setTerrainDem]);

  // Texture Cache
  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    return {
      lroc: loader.load(assetUrl('data/lroc_surface.jpg')),
      elevation: loader.load(assetUrl('data/elevation_colormap.jpg')),
      normal: loader.load(assetUrl('data/lunar_normal_map.png')),
    };
  }, []);

  // Initialize Three.js WebGL Scene
  useEffect(() => {
    if (!containerRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;

    // Scene
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07111F');
    sceneRef.current = scene;

    // Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 50000);
    camera.position.set(0, 450, 600);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    containerRef.current.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Orbit Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxDistance = 3000;
    controls.minDistance = 5;
    controlsRef.current = controls;

    // Lighting (Scientific Sun Vector: Azimuth ~171.5°, Elevation ~1.2°)
    const ambientLight = new THREE.AmbientLight(0x1a2639, 0.4);
    scene.add(ambientLight);

    const sunLight = new THREE.DirectionalLight(0xfff8e7, 2.5);
    // Low grazing angle at South Pole
    sunLight.position.set(150, 40, -400);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    scene.add(sunLight);
    sunLightRef.current = sunLight;

    // Starfield background
    const starGeometry = new THREE.BufferGeometry();
    const starCount = 1200;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount * 3; i += 3) {
      starPositions[i] = (Math.random() - 0.5) * 8000;
      starPositions[i + 1] = Math.random() * 4000;
      starPositions[i + 2] = (Math.random() - 0.5) * 8000;
    }
    starGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMaterial = new THREE.PointsMaterial({ color: 0xffffff, size: 2.0, transparent: true, opacity: 0.8 });
    const starField = new THREE.Points(starGeometry, starMaterial);
    scene.add(starField);

    // Animation Loop
    let animationFrameId: number;
    const animate = () => {
      animationFrameId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Handle Resize
    const handleResize = () => {
      if (!containerRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
      renderer.dispose();
      if (containerRef.current && renderer.domElement) {
        containerRef.current.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Build / Update Terrain Mesh from LOLA DEM
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !terrainDem) return;

    // Remove previous mesh
    if (terrainMeshRef.current) {
      scene.remove(terrainMeshRef.current);
      terrainMeshRef.current.geometry.dispose();
      terrainMeshRef.current = null;
    }

    const { width, height, elevations } = terrainDem;
    const geometry = new THREE.PlaneGeometry(600, 600, width - 1, height - 1);
    geometry.rotateX(-Math.PI / 2);

    const pos = geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const row = Math.floor(i / width);
      const col = i % width;
      const elev = elevations[row] ? elevations[row][col] || 0 : 0;
      // Center elevation around mean and apply vertical exaggeration
      const normalizedHeight = (elev - terrainDem.mean_elevation_m) * 0.08 * verticalExaggeration;
      pos.setY(i, normalizedHeight);
    }
    geometry.computeVertexNormals();

    const selectedTex = activeTerrainLayer === 'elevation' ? textures.elevation : textures.lroc;

    const material = new THREE.MeshStandardMaterial({
      map: selectedTex,
      normalMap: textures.normal,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughness: 0.85,
      metalness: 0.1,
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    scene.add(mesh);
    terrainMeshRef.current = mesh;

    // If surface view mode, position camera at ground level at site C86
    if (viewMode === 'SURFACE_VIEW' && cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 15, 30);
      controlsRef.current.target.set(0, 10, 0);
      controlsRef.current.update();
    }
  }, [terrainDem, verticalExaggeration, activeTerrainLayer, textures, viewMode]);

  const handleResetCamera = () => {
    if (cameraRef.current && controlsRef.current) {
      cameraRef.current.position.set(0, 450, 600);
      controlsRef.current.target.set(0, 0, 0);
      controlsRef.current.update();
    }
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-space-950">
      <div ref={containerRef} className="w-full h-full" />

      {isLoadingDem && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-space-950/80 backdrop-blur-md text-white">
          <div className="w-10 h-10 rounded-full border-4 border-cyan-400 border-t-transparent animate-spin mb-3" />
          <div className="text-sm font-semibold tracking-wide text-cyan-300">
            Đang nạp mô hình địa hình LOLA 5m/pixel...
          </div>
        </div>
      )}

      {/* Top Banner: Switch Back to Globe View */}
      <div className="absolute top-4 left-4 z-20 flex items-center gap-3">
        <button
          onClick={() => setViewMode('GLOBE_CESIUM')}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-space-950/90 text-cyan-300 hover:text-white hover:bg-space-900 border border-cyan-500/30 shadow-xl transition-all"
        >
          <ArrowLeft className="w-4 h-4 text-cyan-400" />
          <span className="text-xs font-semibold">Quay về Quả cầu Mặt Trăng (Globe View)</span>
        </button>

        <div className="px-3 py-1.5 rounded-xl bg-space-950/90 border border-cyan-500/20 text-slate-300 text-xs font-mono hidden md:flex items-center gap-2">
          <Mountain className="w-3.5 h-3.5 text-amber-400" />
          <span>Lưới DEM LOLA: 384 × 384 điểm · Tỉ lệ phóng đại {verticalExaggeration}×</span>
        </div>
      </div>

      {/* Floating Vertical Exaggeration Controller */}
      <div className="absolute bottom-24 right-4 z-20 p-3 bg-space-950/90 backdrop-blur-xl rounded-2xl border border-cyan-500/25 shadow-xl text-xs text-slate-200 flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-cyan-300 font-semibold text-[11px]">
          <Sliders className="w-3.5 h-3.5" />
          <span>Phóng đại độ cao (Exaggeration)</span>
        </div>
        <div className="flex items-center gap-1 font-mono">
          {[1.0, 1.5, 2.0, 4.0].map((factor) => (
            <button
              key={factor}
              onClick={() => setVerticalExaggeration(factor)}
              className={`px-2.5 py-1 rounded-lg transition-colors text-xs ${
                verticalExaggeration === factor
                  ? 'bg-cyan-600 text-white font-bold shadow-md shadow-cyan-600/30'
                  : 'bg-space-900 text-slate-400 hover:text-white'
              }`}
            >
              {factor}×
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
