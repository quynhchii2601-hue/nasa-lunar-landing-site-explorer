import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Compass,
  ArrowRight,
  Sun,
  Radio,
  Mountain,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  Maximize2,
  Info,
  Globe2,
  Sparkles,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { assetUrl } from '../../services/assetUrl';

export const HomePage: React.FC = () => {
  const { candidates, selectedSiteId, setSelectedSiteId, setCurrentPage, setViewMode } = useAppStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const moonMeshRef = useRef<THREE.Mesh | null>(null);
  const [isAutoRotating, setIsAutoRotating] = useState<boolean>(true);

  // Primary Lead Candidate (C86)
  const leadCandidate = candidates.find((c) => c.site_id === 'SITE04_R1641_C86') || candidates[0];
  const secondaryCandidates = candidates.filter((c) => c.site_id !== (leadCandidate?.site_id || ''));

  // 1. THREE.JS SPACE SCENE: EARTH - MOON - SUN
  useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 500;

    // Scene & Camera
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x020617); // Deep Space Black/Navy

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
    camera.position.set(0, 10, 48);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Orbit Controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 18;
    controls.maxDistance = 85;
    controls.autoRotate = isAutoRotating;
    controls.autoRotateSpeed = 0.6;
    controlsRef.current = controls;

    // Stars Background
    const starsCount = 1200;
    const starGeom = new THREE.BufferGeometry();
    const starPos = new Float32Array(starsCount * 3);
    for (let i = 0; i < starsCount * 3; i += 3) {
      starPos[i] = (Math.random() - 0.5) * 500;
      starPos[i + 1] = (Math.random() - 0.5) * 500;
      starPos[i + 2] = -80 - Math.random() * 250;
    }
    starGeom.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.85, transparent: true, opacity: 0.75 });
    const stars = new THREE.Points(starGeom, starMat);
    scene.add(stars);

    // Texture Loader
    const textureLoader = new THREE.TextureLoader();

    // ── CENTER: THE MOON ──
    const moonRadius = 11.0;
    const moonGeom = new THREE.SphereGeometry(moonRadius, 64, 64);
    
    // Default high-contrast material while textures load
    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xcccccc,
      roughness: 0.92,
      metalness: 0.05,
    });

    // Try loading realistic LROC texture
    textureLoader.load(
      assetUrl('data/lunar_realistic_lroc.jpg'),
      (tex) => {
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        moonMat.map = tex;
        moonMat.needsUpdate = true;
      },
      undefined,
      () => {
        textureLoader.load(assetUrl('data/lunar_globe.jpg'), (fallbackTex) => {
          moonMat.map = fallbackTex;
          moonMat.needsUpdate = true;
        });
      }
    );

    const moonMesh = new THREE.Mesh(moonGeom, moonMat);
    moonMesh.position.set(0, -1.5, 0);
    // Tilt to show South Pole tilted slightly towards viewer
    moonMesh.rotation.x = 0.35;
    scene.add(moonMesh);
    moonMeshRef.current = moonMesh;

    // South Pole / C86 Glowing Beacon Marker on Moon
    const beaconGroup = new THREE.Group();
    const polePinGeom = new THREE.SphereGeometry(0.35, 16, 16);
    const polePinMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const polePin = new THREE.Mesh(polePinGeom, polePinMat);
    polePin.position.set(0, -moonRadius - 0.1, 1.2);
    beaconGroup.add(polePin);

    // Pulsing halo ring around South Pole
    const haloGeom = new THREE.RingGeometry(0.4, 0.9, 32);
    haloGeom.rotateX(Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
    const haloMesh = new THREE.Mesh(haloGeom, haloMat);
    haloMesh.position.copy(polePin.position);
    beaconGroup.add(haloMesh);
    moonMesh.add(beaconGroup);

    // ── UPPER-LEFT: THE EARTH (Realistic Blue Marble) ──
    const earthGroup = new THREE.Group();
    earthGroup.position.set(-25, 11, -12);

    // Procedural Blue Marble Canvas Texture
    const earthCanvas = document.createElement('canvas');
    earthCanvas.width = 512;
    earthCanvas.height = 256;
    const ctx = earthCanvas.getContext('2d');
    if (ctx) {
      // Deep blue ocean
      ctx.fillStyle = '#0a3672';
      ctx.fillRect(0, 0, 512, 256);
      // Continents (Africa, Eurasia, Americas approximation)
      ctx.fillStyle = '#2f7437';
      ctx.beginPath();
      ctx.arc(220, 110, 48, 0, Math.PI * 2);
      ctx.arc(260, 95, 38, 0, Math.PI * 2);
      ctx.arc(120, 100, 36, 0, Math.PI * 2);
      ctx.arc(140, 150, 28, 0, Math.PI * 2);
      ctx.fill();
      // Swirling white clouds
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.ellipse(200, 80, 80, 20, 0.2, 0, Math.PI * 2);
      ctx.ellipse(140, 140, 70, 15, -0.3, 0, Math.PI * 2);
      ctx.ellipse(240, 160, 60, 18, 0.1, 0, Math.PI * 2);
      ctx.fill();
    }
    const earthTexture = new THREE.CanvasTexture(earthCanvas);

    const earthMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4.8, 36, 36),
      new THREE.MeshStandardMaterial({
        map: earthTexture,
        roughness: 0.5,
        metalness: 0.1,
      })
    );
    earthMesh.rotation.z = THREE.MathUtils.degToRad(-23.4); // Axial tilt
    earthGroup.add(earthMesh);

    // Earth Atmospheric Cyan Glow
    const earthAtmosphere = new THREE.Mesh(
      new THREE.RingGeometry(4.9, 7.2, 32),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    earthAtmosphere.lookAt(camera.position);
    earthGroup.add(earthAtmosphere);
    scene.add(earthGroup);

    // ── UPPER-RIGHT: THE SUN ──
    const sunGroup = new THREE.Group();
    sunGroup.position.set(29, 13, -20);

    const sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(6.2, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xfffcf0 })
    );
    sunGroup.add(sunMesh);

    // Sun Golden Corona
    const coronaMesh = new THREE.Mesh(
      new THREE.RingGeometry(6.3, 14.5, 32),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.5,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    coronaMesh.lookAt(camera.position);
    sunGroup.add(coronaMesh);
    scene.add(sunGroup);

    // Directional Sunlight pointing at Moon
    const sunLight = new THREE.DirectionalLight(0xfff8e7, 3.2);
    sunLight.position.copy(sunGroup.position);
    sunLight.target = moonMesh;
    scene.add(sunLight);

    // Subtle Earth reflected light
    const earthLight = new THREE.DirectionalLight(0x60a5fa, 0.6);
    earthLight.position.copy(earthGroup.position);
    earthLight.target = moonMesh;
    scene.add(earthLight);

    // Ambient space light
    const ambientLight = new THREE.AmbientLight(0x0f172a, 0.4);
    scene.add(ambientLight);

    // ── CELESTIAL VECTOR CONNECTIONS ──
    // 1. Earth <-> Moon DTE Communication Beam (Cyan Dashed Line)
    const earthLineGeom = new THREE.BufferGeometry().setFromPoints([
      earthGroup.position,
      new THREE.Vector3(0, -1.5, 0),
    ]);
    const earthLineMat = new THREE.LineDashedMaterial({
      color: 0x38bdf8,
      dashSize: 1.2,
      gapSize: 0.8,
      transparent: true,
      opacity: 0.65,
      linewidth: 2,
    });
    const earthLine = new THREE.Line(earthLineGeom, earthLineMat);
    earthLine.computeLineDistances();
    scene.add(earthLine);

    // 2. Sun <-> Moon Solar Illumination Ray (Amber Dashed Line)
    const sunLineGeom = new THREE.BufferGeometry().setFromPoints([
      sunGroup.position,
      new THREE.Vector3(0, -1.5, 0),
    ]);
    const sunLineMat = new THREE.LineDashedMaterial({
      color: 0xf59e0b,
      dashSize: 1.5,
      gapSize: 1.0,
      transparent: true,
      opacity: 0.55,
      linewidth: 2,
    });
    const sunLine = new THREE.Line(sunLineGeom, sunLineMat);
    sunLine.computeLineDistances();
    scene.add(sunLine);

    // Animation Loop
    let animId: number;
    let clock = new THREE.Clock();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const delta = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      // Slowly rotate Earth
      earthMesh.rotation.y += delta * 0.15;
      earthAtmosphere.lookAt(camera.position);
      coronaMesh.lookAt(camera.position);

      // Pulse South Pole Halo
      const scale = 1.0 + Math.sin(elapsed * 3.5) * 0.25;
      haloMesh.scale.set(scale, scale, 1.0);

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // Resize Handler
    const handleResize = () => {
      if (!containerRef.current || !rendererRef.current || !cameraRef.current) return;
      const w = containerRef.current.clientWidth;
      const h = containerRef.current.clientHeight;
      if (w === 0 || h === 0) return;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);
    const ro = new ResizeObserver(handleResize);
    ro.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      ro.disconnect();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, [isAutoRotating]);

  // Camera action: Focus South Pole
  const handleFocusSouthPole = () => {
    if (!controlsRef.current || !cameraRef.current) return;
    setIsAutoRotating(false);
    cameraRef.current.position.set(0, -8, 26);
    controlsRef.current.target.set(0, -2, 0);
  };

  // Camera action: Reset view
  const handleResetSpace = () => {
    if (!controlsRef.current || !cameraRef.current) return;
    cameraRef.current.position.set(0, 10, 48);
    controlsRef.current.target.set(0, 0, 0);
    setIsAutoRotating(true);
  };

  const handleNavigateToExplorer = (siteId?: string) => {
    if (siteId) setSelectedSiteId(siteId);
    setViewMode('SOUTH_POLE_VIEW');
    setCurrentPage('explorer');
  };

  const handleNavigateToAnalysis = (siteId?: string) => {
    if (siteId) setSelectedSiteId(siteId);
    setCurrentPage('analysis');
  };

  return (
    <div className="w-full h-full overflow-y-auto bg-space-950 text-slate-100 flex flex-col custom-scrollbar">
      {/* ── PHẦN A: KHÔNG GIAN MẶT TRĂNG (EARTH - MOON - SUN 3D) ── */}
      <section className="relative w-full h-[52vh] min-h-[420px] max-h-[580px] bg-gradient-to-b from-[#020617] via-[#050c1e] to-space-950 overflow-hidden border-b border-cyan-500/20">
        {/* 3D WebGL Canvas */}
        <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Floating Space HUD Overlay */}
        <div className="absolute top-4 left-4 z-10 flex flex-col gap-1.5 pointer-events-none">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-cyan-950/90 text-cyan-300 border border-cyan-500/40 backdrop-blur-md shadow-lg">
              NASA ARTEMIS III · CỰC NAM MẶT TRĂNG
            </span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-950/80 text-emerald-300 border border-emerald-500/30 backdrop-blur-md">
              LIVE 3D SPACE VIEW
            </span>
          </div>
          <h2 className="text-xl md:text-2xl font-black tracking-tight text-white drop-shadow-md">
            Hệ Thiên Văn: Trái Đất — Mặt Trăng — Mặt Trời
          </h2>
          <p className="text-xs text-slate-300 max-w-lg hidden sm:block drop-shadow">
            Quan sát hướng chiếu rọi năng lượng mặt trời và đường truyền sóng thẳng Direct-to-Earth (DTE) về Trái Đất tại vùng Cực Nam.
          </p>
        </div>

        {/* Celestial Legend Badges (Upper Right) */}
        <div className="absolute top-4 right-4 z-10 flex flex-col gap-1.5 pointer-events-auto">
          {/* Earth Connection Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-space-900/80 border border-blue-500/30 backdrop-blur-md text-xs">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-slate-300 font-medium">Trái Đất:</span>
            <span className="font-mono text-cyan-300 font-semibold">+0.92° El (DTE Thông Suốt)</span>
          </div>

          {/* Sun Ray Indicator */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-space-900/80 border border-amber-500/30 backdrop-blur-md text-xs">
            <div className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="text-slate-300 font-medium">Mặt Trời:</span>
            <span className="font-mono text-amber-300 font-semibold">+1.18° El (Chiếu Sáng Bề Mặt)</span>
          </div>
        </div>

        {/* Interactive Viewport Controls (Bottom Left of 3D) */}
        <div className="absolute bottom-10 left-4 z-10 flex items-center gap-2 pointer-events-auto">
          <button
            onClick={handleFocusSouthPole}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-space-900/90 hover:bg-space-800 border border-cyan-500/40 text-xs font-semibold text-cyan-300 hover:text-white backdrop-blur-md shadow-xl transition-all cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-emerald-400" />
            <span>Tập trung Cực Nam (-89.63° S)</span>
          </button>

          <button
            onClick={() => setIsAutoRotating(!isAutoRotating)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold backdrop-blur-md shadow-xl transition-all cursor-pointer ${
              isAutoRotating
                ? 'bg-cyan-950/80 border-cyan-400 text-cyan-300'
                : 'bg-space-900/90 hover:bg-space-800 border-cyan-500/30 text-slate-300'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            <span>{isAutoRotating ? 'Dừng xoay' : 'Xoay tự do'}</span>
          </button>

          <button
            onClick={handleResetSpace}
            className="p-1.5 rounded-xl bg-space-900/90 hover:bg-space-800 border border-cyan-500/30 text-slate-300 hover:text-white backdrop-blur-md transition-all cursor-pointer"
            title="Đặt lại góc nhìn không gian"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scientific Transparency Alert (Bottom Banner) */}
        <div className="absolute bottom-2 left-4 right-4 z-10 text-center pointer-events-none">
          <p className="text-[10px] md:text-[11px] text-slate-400/80 font-mono">
            * Lưu ý khoa học: Ba thiên thể được ghép trong cùng khung nhìn để trực quan hóa hướng chiếu rọi và sóng liên lạc; tỷ lệ khoảng cách không phản ánh khoảng cách vật lý thực tế ngoài vũ trụ.
          </p>
        </div>
      </section>

      {/* ── PHẦN B: CÁC ĐỊA ĐIỂM ĐẠT TIÊU CHUẨN TẠI THỜI ĐIỂM HIỆN TẠI ── */}
      <section className="w-full flex-1 max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Section Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              <h3 className="text-lg md:text-xl font-bold text-white tracking-wide uppercase">
                Các Địa Điểm Tiềm Năng Hiện Tại
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/40">
                ĐÃ KIỂM ĐỊNH
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Kết quả mô phỏng tại cửa sổ đổ bộ Artemis III: <strong className="text-white">21/11/2026</strong> · Dữ liệu NASA LOLA 5m DEM & JPL Horizons DE421
            </p>
          </div>

          <button
            onClick={() => handleNavigateToExplorer()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-400/40 text-cyan-300 hover:text-white text-xs font-semibold transition-all cursor-pointer shadow-lg"
          >
            <Globe2 className="w-4 h-4 text-cyan-400" />
            <span>Mở Bản Đồ 3D Đầy Đủ</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* ── HERO SPOTLIGHT: C86 SHACKLETON CONNECTING RIDGE ── */}
        <div className="relative rounded-2xl bg-gradient-to-br from-space-900/90 via-[#071328] to-space-950 border border-cyan-400/40 p-5 md:p-6 shadow-2xl shadow-cyan-950/60 overflow-hidden">
          {/* Subtle Accent Glow */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-start justify-between gap-6">
            {/* Left Column: Site Info & Core 4 Metrics */}
            <div className="flex-1 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-500/50 flex items-center gap-1.5 shadow-sm">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  ĐẠT ĐIỀU KIỆN HẠ CÁNH (HẠNG 1)
                </span>
                <span className="font-mono text-xs text-cyan-300 px-2 py-0.5 rounded bg-space-800 border border-cyan-500/20">
                  SITE04_R1641_C86
                </span>
                <span className="text-xs text-slate-400">
                  Điểm tổng hợp MCDA: <strong className="text-amber-300 font-mono">0.967 / 1.0</strong>
                </span>
              </div>

              <div>
                <h4 className="text-2xl md:text-3xl font-black text-white tracking-tight flex items-center gap-2">
                  <span>C86 – Shackleton Connecting Ridge</span>
                </h4>
                <p className="text-xs text-cyan-400/90 mt-1 font-mono">
                  Tọa độ: 89.6308° S, 130.0726° E · Khu vực Site 04 Artemis III
                </p>
              </div>

              {/* BỘ 4 THÔNG SỐ CỐT LÕI (4 Core Metrics) */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                {/* 1. Độ dốc */}
                <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 shadow-inner">
                  <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                    <Mountain className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Độ dốc địa hình</span>
                  </div>
                  <div className="text-lg font-mono font-black text-emerald-300 mt-1">
                    3.13°
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Rất bằng phẳng, đạt chuẩn an toàn chân đáp (&lt; 5.0°)
                  </div>
                </div>

                {/* 2. Cao độ */}
                <div className="p-3 rounded-xl bg-space-950/80 border border-cyan-500/20 shadow-inner">
                  <div className="flex items-center gap-1.5 text-slate-400 text-[11px]">
                    <Compass className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Cao độ LOLA DEM</span>
                  </div>
                  <div className="text-lg font-mono font-black text-cyan-300 mt-1">
                    +863.8 m
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Đỉnh sống núi nhô cao so với bán kính chuẩn R=1.737,4 km
                  </div>
                </div>

                {/* 3. Chiếu sáng */}
                <div className="p-3 rounded-xl bg-space-950/80 border border-amber-500/30 shadow-inner">
                  <div className="flex items-center gap-1.5 text-amber-300 text-[11px]">
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Chiếu sáng (168h)</span>
                  </div>
                  <div className="text-lg font-mono font-black text-amber-300 mt-1">
                    100.0%
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Nắng liên tục 7 ngày, pin mặt trời tạo điện không gián đoạn
                  </div>
                </div>

                {/* 4. Nhìn thấy Trái Đất */}
                <div className="p-3 rounded-xl bg-space-950/80 border border-blue-500/30 shadow-inner">
                  <div className="flex items-center gap-1.5 text-blue-300 text-[11px]">
                    <Radio className="w-3.5 h-3.5 text-blue-400" />
                    <span>Nhìn thấy Trái Đất</span>
                  </div>
                  <div className="text-lg font-mono font-black text-blue-300 mt-1">
                    CÓ (100%)
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    Đường truyền thẳng DTE thông suốt, không bị núi che khuất
                  </div>
                </div>
              </div>

              {/* KHỐI GIẢI THÍCH THEN CHỐT: TẠI SAO ĐỊA ĐIỂM NÀY ĐƯỢC CHỌN? */}
              <div className="p-3.5 rounded-xl bg-cyan-950/40 border border-cyan-400/30 text-xs leading-relaxed space-y-1">
                <div className="text-cyan-300 font-bold flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-cyan-400" />
                  <span>Tại sao địa điểm C86 được lựa chọn hàng đầu?</span>
                </div>
                <p className="text-slate-300 text-[11px]">
                  Bãi đáp C86 sở hữu sống núi thoai thoải với độ dốc chỉ <strong className="text-white">3.13°</strong>, đón ánh nắng mặt trời gần như liên tục và luôn có hướng nhìn thẳng về Trái Đất để truyền hình ảnh và dữ liệu đo đạc mà không cần vệ tinh trung chuyển.
                </p>
              </div>
            </div>

            {/* Right Column: Actions */}
            <div className="lg:w-72 flex flex-col justify-between gap-3 p-4 rounded-xl bg-space-950/90 border border-cyan-500/20">
              <div className="space-y-2">
                <div className="text-xs font-bold text-white uppercase tracking-wider">
                  Hành động khả dụng:
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Bạn có thể phóng to khảo sát chi tiết bãi đáp này trên bản đồ 3D hoặc đọc phân tích toán học.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <button
                  onClick={() => handleNavigateToExplorer('SITE04_R1641_C86')}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-600 to-teal-500 text-white font-semibold text-xs shadow-lg shadow-cyan-600/30 hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Globe2 className="w-4 h-4" />
                  <span>Khám phá bãi đáp trên bản đồ 3D</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => handleNavigateToAnalysis('SITE04_R1641_C86')}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-space-900 hover:bg-space-800 text-cyan-300 hover:text-white border border-cyan-500/30 text-xs font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Xem phân tích khoa học chi tiết</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ── CÁC ĐỊA ĐIỂM DỰ PHÒNG KHÁC (SECONDARY CANDIDATES) ── */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              <span>Các bãi đáp ứng viên dự phòng</span>
            </h4>
            <span className="text-xs text-slate-400">
              Nhấp vào bãi đáp để xem nhanh
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {secondaryCandidates.slice(0, 3).map((site) => (
              <div
                key={site.site_id}
                onClick={() => handleNavigateToExplorer(site.site_id)}
                className="group p-4 rounded-xl bg-space-900/60 hover:bg-space-900 border border-cyan-500/15 hover:border-cyan-400/50 transition-all cursor-pointer shadow-md flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                      {site.displayName}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-space-950 text-slate-300 border border-cyan-500/20">
                      {site.site_id}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Connecting Ridge · Cao độ +{site.height_m.toFixed(0)}m
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-cyan-500/10 text-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Độ dốc</span>
                    <span className="text-xs font-mono font-semibold text-emerald-400">
                      {site.slope_deg.toFixed(1)}°
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Chiếu sáng</span>
                    <span className="text-xs font-mono font-semibold text-amber-300">
                      {site.ranking_sample?.sun_ratio_pct ?? 90}%
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Liên lạc</span>
                    <span className="text-xs font-mono font-semibold text-blue-300">
                      {site.ranking_sample?.earth_ratio_pct ?? 85}%
                    </span>
                  </div>
                </div>

                <div className="text-[11px] text-cyan-400/80 group-hover:text-cyan-300 flex items-center justify-between pt-1">
                  <span>Xem trên bản đồ 3D</span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── TIÊU CHUẨN ĐÁNH GIÁ (CRITERIA TRANSPARENCY) ── */}
        <div className="p-4 rounded-xl bg-space-900/40 border border-cyan-500/15 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-cyan-400 flex-shrink-0" />
            <span>
              <strong>Tiêu chuẩn an toàn Artemis III:</strong> Độ dốc ≤ 5.0° (tránh lật tàu HLS), Độ nhám vi địa hình TRI ≤ 0.5m, Chiếu sáng ≥ 70%, Sóng Trái Đất ≥ 80%.
            </span>
          </div>

          <button
            onClick={() => setCurrentPage('compare')}
            className="text-cyan-300 hover:text-white font-medium underline flex items-center gap-1 cursor-pointer"
          >
            <span>So sánh đầy đủ bảng xếp hạng MCDA →</span>
          </button>
        </div>
      </section>
    </div>
  );
};
