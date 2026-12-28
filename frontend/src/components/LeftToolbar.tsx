import React, { useState } from 'react';
import {
  MapPin,
  Compass,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  Crosshair,
  Layers,
  Ruler,
  BarChart3,
  X,
  ChevronRight,
  Globe2,
  Mountain,
  Eye,
  Check,
  Navigation,
} from 'lucide-react';
import { useAppStore, Explorer3DMode } from '../store/useAppStore';

interface LeftToolbarProps {
  onZoomIn?: () => void;
  onZoomOut?: () => void;
  onFlyToSouthPole?: () => void;
  onResetCamera?: () => void;
  onSelectSitePrompt?: () => void;
  onFlyToCoordinates?: (lat: number, lon: number) => void;
}

type ActiveFlyout = 'sites' | 'camera' | 'search' | 'layers' | null;

export const LeftToolbar: React.FC<LeftToolbarProps> = ({
  onZoomIn,
  onZoomOut,
  onFlyToSouthPole,
  onResetCamera,
  onFlyToCoordinates,
}) => {
  const {
    candidates,
    selectedSiteId,
    setSelectedSiteId,
    viewMode,
    setViewMode,
    activeTerrainLayer,
    setActiveTerrainLayer,
    verticalExaggeration,
    setVerticalExaggeration,
    showLabels,
    setShowLabels,
    isMeasurementMode,
    setIsMeasurementMode,
    clearMeasurement,
    setIsDataLayersOpen,
    setCurrentPage,
  } = useAppStore();

  const [activeFlyout, setActiveFlyout] = useState<ActiveFlyout>(null);

  // Coordinate Search State
  const [searchLat, setSearchLat] = useState<string>('-89.6308');
  const [searchLon, setSearchLon] = useState<string>('-130.0726');
  const [searchFeedback, setSearchFeedback] = useState<string | null>(null);

  const selectedCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];

  const toggleFlyout = (flyout: ActiveFlyout) => {
    setActiveFlyout((prev) => (prev === flyout ? null : flyout));
  };

  // 1. CHỌN ĐỊA ĐIỂM
  const handleSelectSite = (siteId: string) => {
    setSelectedSiteId(siteId);
    if (viewMode === 'ORBITAL_VIEW') {
      setViewMode('SOUTH_POLE_VIEW');
    }
    setActiveFlyout(null);
  };

  // 2. ĐIỀU KHIỂN CAMERA 3D
  const handleSetViewMode = (mode: Explorer3DMode) => {
    setViewMode(mode);
    if (mode === 'ORBITAL_VIEW' && onResetCamera) {
      onResetCamera();
    } else if (mode === 'SOUTH_POLE_VIEW' && onFlyToSouthPole) {
      onFlyToSouthPole();
    }
  };

  // 3. TÌM KIẾM TỌA ĐỘ
  const handleSearchCoordinates = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = parseFloat(searchLat);
    const lon = parseFloat(searchLon);

    if (isNaN(lat) || isNaN(lon)) {
      setSearchFeedback('Tọa độ không hợp lệ. Vui lòng nhập số.');
      return;
    }

    if (lat > 0 || lat < -90) {
      setSearchFeedback('Vĩ độ Cực Nam phải nằm trong khoảng [-90, 0].');
      return;
    }

    // Find candidate closest to this lat/lon
    let closestCandidate = candidates[0];
    let minDistance = Infinity;

    candidates.forEach((cand) => {
      const dLat = cand.latitude_deg - lat;
      const dLon = cand.longitude_deg - lon;
      const dist = Math.sqrt(dLat * dLat + dLon * dLon);
      if (dist < minDistance) {
        minDistance = dist;
        closestCandidate = cand;
      }
    });

    if (closestCandidate) {
      setSelectedSiteId(closestCandidate.site_id);
      if (viewMode === 'ORBITAL_VIEW') {
        setViewMode('SOUTH_POLE_VIEW');
      }
      setSearchFeedback(`Đã bay tới: ${closestCandidate.displayName} (${closestCandidate.site_id})`);
    } else {
      setSearchFeedback(`Đã bay tới tọa độ (${lat}°, ${lon}°).`);
    }

    if (onFlyToCoordinates) {
      onFlyToCoordinates(lat, lon);
    }
  };

  const handleApplyPreset = (lat: number, lon: number, name: string) => {
    setSearchLat(lat.toString());
    setSearchLon(lon.toString());

    // Jump to nearest candidate if available
    let closestCandidate = candidates[0];
    let minDistance = Infinity;

    candidates.forEach((cand) => {
      const dLat = cand.latitude_deg - lat;
      const dLon = cand.longitude_deg - lon;
      const dist = Math.sqrt(dLat * dLat + dLon * dLon);
      if (dist < minDistance) {
        minDistance = dist;
        closestCandidate = cand;
      }
    });

    if (closestCandidate) {
      setSelectedSiteId(closestCandidate.site_id);
      if (viewMode === 'ORBITAL_VIEW') {
        setViewMode('SOUTH_POLE_VIEW');
      }
    }
    setSearchFeedback(`Đã bay tới: ${name}`);

    if (onFlyToCoordinates) {
      onFlyToCoordinates(lat, lon);
    }
  };

  // 5. ĐO KHOẢNG CÁCH
  const handleToggleMeasurement = () => {
    if (isMeasurementMode) {
      clearMeasurement();
      setIsMeasurementMode(false);
    } else {
      setIsMeasurementMode(true);
      setActiveFlyout(null);
      if (viewMode === 'ORBITAL_VIEW' && onFlyToSouthPole) {
        onFlyToSouthPole();
      }
    }
  };

  return (
    <div className="absolute left-4 top-4 z-30 flex items-start gap-2">
      {/* Vertical Icon Bar - Exact 6 Main Tool Groups */}
      <div className="flex flex-col gap-2 p-1.5 bg-space-950/90 backdrop-blur-xl rounded-2xl border border-cyan-500/30 shadow-2xl shadow-space-950/90">
        
        {/* Nhóm 1: Chọn địa điểm */}
        <button
          onClick={() => toggleFlyout('sites')}
          className={`group relative p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
            activeFlyout === 'sites'
              ? 'bg-emerald-500 text-space-950 border-emerald-300 shadow-lg shadow-emerald-500/40 font-bold'
              : 'bg-space-900/80 text-emerald-400 hover:text-emerald-200 hover:bg-space-800 border-cyan-500/20 hover:border-emerald-400'
          }`}
          title="Nhóm 1: Chọn địa điểm khảo sát (Site Selection)"
        >
          <MapPin className="w-5 h-5" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            1. Chọn địa điểm ({selectedCandidate?.displayName || 'C86'})
          </span>
        </button>

        {/* Nhóm 2: Điều khiển camera 3D */}
        <button
          onClick={() => toggleFlyout('camera')}
          className={`group relative p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
            activeFlyout === 'camera'
              ? 'bg-cyan-500 text-space-950 border-cyan-300 shadow-lg shadow-cyan-500/40 font-bold'
              : 'bg-space-900/80 text-cyan-400 hover:text-white hover:bg-space-800 border-cyan-500/20 hover:border-cyan-400'
          }`}
          title="Nhóm 2: Điều khiển camera 3D (3D Camera Control)"
        >
          <Compass className="w-5 h-5 transition-transform group-hover:rotate-45" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            2. Điều khiển camera 3D
          </span>
        </button>

        {/* Nhóm 3: Tìm kiếm tọa độ */}
        <button
          onClick={() => toggleFlyout('search')}
          className={`group relative p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
            activeFlyout === 'search'
              ? 'bg-cyan-500 text-space-950 border-cyan-300 shadow-lg shadow-cyan-500/40 font-bold'
              : 'bg-space-900/80 text-cyan-400 hover:text-white hover:bg-space-800 border-cyan-500/20 hover:border-cyan-400'
          }`}
          title="Nhóm 3: Tìm kiếm tọa độ (Search Coordinates)"
        >
          <Search className="w-5 h-5" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            3. Tìm kiếm tọa độ
          </span>
        </button>

        {/* Nhóm 4: Bật/tắt lớp bản đồ */}
        <button
          onClick={() => toggleFlyout('layers')}
          className={`group relative p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
            activeFlyout === 'layers'
              ? 'bg-purple-600 text-white border-purple-400 shadow-lg shadow-purple-500/40 font-bold'
              : 'bg-space-900/80 text-purple-400 hover:text-purple-200 hover:bg-space-800 border-cyan-500/20 hover:border-purple-400'
          }`}
          title="Nhóm 4: Bật/tắt lớp bản đồ (Map Layers)"
        >
          <Layers className="w-5 h-5" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            4. Bật/tắt lớp bản đồ
          </span>
        </button>

        {/* Nhóm 5: Đo khoảng cách */}
        <button
          onClick={handleToggleMeasurement}
          className={`group relative p-2.5 rounded-xl border transition-all duration-200 cursor-pointer ${
            isMeasurementMode
              ? 'bg-amber-500 text-space-950 border-amber-300 shadow-lg shadow-amber-500/40 font-bold animate-pulse'
              : 'bg-space-900/80 text-amber-400 hover:text-amber-200 hover:bg-space-800 border-cyan-500/20 hover:border-amber-400'
          }`}
          title="Nhóm 5: Đo khoảng cách trắc địa trên Mặt Trăng (Measure Distance)"
        >
          <Ruler className="w-5 h-5" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            {isMeasurementMode ? '5. Thước đo: ĐANG BẬT (Click 2 điểm)' : '5. Đo khoảng cách'}
          </span>
        </button>

        {/* Divider */}
        <div className="w-full h-px bg-cyan-500/20 my-0.5" />

        {/* Nhóm 6: Chuyển trang phân tích */}
        <button
          onClick={() => setCurrentPage('analysis')}
          className="group relative p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-600 text-white hover:brightness-110 border border-cyan-300/40 shadow-lg shadow-cyan-600/30 transition-all duration-200 cursor-pointer"
          title="Nhóm 6: Chuyển trang phân tích chi tiết (Go to Site Analysis)"
        >
          <BarChart3 className="w-5 h-5 transition-transform group-hover:scale-110" />
          <span className="absolute left-14 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md bg-space-900 text-slate-100 text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-cyan-500/30 shadow-lg z-50">
            6. Chuyển trang phân tích (Site Analysis)
          </span>
        </button>
      </div>

      {/* FLYOUT PANELS */}

      {/* 1. Flyout: Chọn địa điểm */}
      {activeFlyout === 'sites' && (
        <div className="w-80 p-3.5 bg-space-950/95 backdrop-blur-xl rounded-2xl border border-emerald-500/30 shadow-2xl shadow-space-950/90 text-xs text-slate-200 flex flex-col gap-3 animate-in fade-in slide-in-from-left-2 duration-150">
          <div className="flex items-center justify-between border-b border-emerald-500/20 pb-2">
            <div className="flex items-center gap-2 text-emerald-300 font-bold">
              <MapPin className="w-4 h-4 text-emerald-400" />
              <span>Chọn địa điểm khảo sát</span>
            </div>
            <button
              onClick={() => setActiveFlyout(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="text-[11px] text-slate-400">
            Các điểm hạ cánh ứng viên theo dữ liệu LOLA 5m DEM & Artemis III:
          </div>

          <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
            {candidates.map((cand) => {
              const isSelected = cand.site_id === selectedSiteId;
              return (
                <button
                  key={cand.site_id}
                  onClick={() => handleSelectSite(cand.site_id)}
                  className={`w-full flex items-center justify-between p-2 rounded-xl text-left transition-all cursor-pointer border ${
                    isSelected
                      ? 'bg-emerald-950/80 border-emerald-400/60 text-emerald-200 shadow-md'
                      : 'bg-space-900/60 border-cyan-500/10 hover:border-emerald-500/30 hover:bg-space-800/80 text-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <div>
                      <div className="font-semibold text-white flex items-center gap-1.5">
                        <span>{cand.displayName}</span>
                        {cand.site_id === 'SITE04_R1641_C86' && (
                          <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-950 text-amber-300 border border-amber-500/40">
                            LEAD
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {cand.latitude_deg.toFixed(3)}° S, {cand.longitude_deg.toFixed(3)}° E
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[11px] font-mono text-cyan-300 font-semibold">
                      +{cand.height_m.toFixed(0)}m
                    </span>
                    <div className="text-[10px] text-slate-400">
                      Dốc {cand.slope_deg.toFixed(1)}°
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. Flyout: Điều khiển camera 3D */}
      {activeFlyout === 'camera' && (
        <div className="w-72 p-3.5 bg-space-950/95 backdrop-blur-xl rounded-2xl border border-cyan-500/30 shadow-2xl shadow-space-950/90 text-xs text-slate-200 flex flex-col gap-3 animate-in fade-in slide-in-from-left-2 duration-150">
          <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Compass className="w-4 h-4 text-cyan-400" />
              <span>Điều khiển camera 3D</span>
            </div>
            <button
              onClick={() => setActiveFlyout(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Zoom & Reset Buttons */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={onZoomIn}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-space-900 hover:bg-space-800 border border-cyan-500/20 hover:border-cyan-400 transition-colors cursor-pointer"
              title="Phóng to"
            >
              <ZoomIn className="w-4 h-4 text-cyan-300" />
              <span className="text-[10px]">Phóng to</span>
            </button>
            <button
              onClick={onZoomOut}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-space-900 hover:bg-space-800 border border-cyan-500/20 hover:border-cyan-400 transition-colors cursor-pointer"
              title="Thu nhỏ"
            >
              <ZoomOut className="w-4 h-4 text-cyan-300" />
              <span className="text-[10px]">Thu nhỏ</span>
            </button>
            <button
              onClick={onResetCamera}
              className="flex flex-col items-center gap-1 p-2 rounded-xl bg-space-900 hover:bg-space-800 border border-cyan-500/20 hover:border-cyan-400 transition-colors cursor-pointer"
              title="Đặt lại góc nhìn"
            >
              <RotateCcw className="w-4 h-4 text-amber-300" />
              <span className="text-[10px]">Đặt lại</span>
            </button>
          </div>

          {/* View Perspective Selector */}
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-semibold text-slate-400">Chọn chế độ không gian:</div>
            
            <button
              onClick={() => handleSetViewMode('ORBITAL_VIEW')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                viewMode === 'ORBITAL_VIEW'
                  ? 'bg-blue-950/80 border-blue-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Globe2 className="w-4 h-4 text-cyan-400" />
                <span>Quỹ đạo toàn cảnh (Globe)</span>
              </div>
              {viewMode === 'ORBITAL_VIEW' && <Check className="w-4 h-4 text-cyan-300" />}
            </button>

            <button
              onClick={() => handleSetViewMode('SOUTH_POLE_VIEW')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                viewMode === 'SOUTH_POLE_VIEW'
                  ? 'bg-blue-950/80 border-blue-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Mountain className="w-4 h-4 text-amber-400" />
                <span>Địa hình Cực Nam (LOLA DEM)</span>
              </div>
              {viewMode === 'SOUTH_POLE_VIEW' && <Check className="w-4 h-4 text-cyan-300" />}
            </button>

            <button
              onClick={() => handleSetViewMode('SURFACE_VIEW')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                viewMode === 'SURFACE_VIEW'
                  ? 'bg-blue-950/80 border-blue-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-emerald-400" />
                <span>Tầm mắt bề mặt (Surface FPS)</span>
              </div>
              {viewMode === 'SURFACE_VIEW' && <Check className="w-4 h-4 text-cyan-300" />}
            </button>
          </div>
        </div>
      )}

      {/* 3. Flyout: Tìm kiếm tọa độ */}
      {activeFlyout === 'search' && (
        <div className="w-80 p-3.5 bg-space-950/95 backdrop-blur-xl rounded-2xl border border-cyan-500/30 shadow-2xl shadow-space-950/90 text-xs text-slate-200 flex flex-col gap-3 animate-in fade-in slide-in-from-left-2 duration-150">
          <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
            <div className="flex items-center gap-2 text-cyan-300 font-bold">
              <Crosshair className="w-4 h-4 text-cyan-400" />
              <span>Tìm kiếm tọa độ Mặt Trăng</span>
            </div>
            <button
              onClick={() => setActiveFlyout(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSearchCoordinates} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-400 mb-1 block">Vĩ độ (Latitude, °S)</label>
                <input
                  type="text"
                  value={searchLat}
                  onChange={(e) => setSearchLat(e.target.value)}
                  placeholder="-89.6308"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-space-900 border border-cyan-500/30 text-white font-mono text-xs focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400 mb-1 block">Kinh độ (Longitude, °E)</label>
                <input
                  type="text"
                  value={searchLon}
                  onChange={(e) => setSearchLon(e.target.value)}
                  placeholder="-130.0726"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-space-900 border border-cyan-500/30 text-white font-mono text-xs focus:outline-none focus:border-cyan-400"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 text-white font-semibold text-xs hover:brightness-110 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Bay tới tọa độ này</span>
            </button>
          </form>

          {searchFeedback && (
            <div className="p-2 rounded-lg bg-cyan-950/60 border border-cyan-500/30 text-[11px] text-cyan-300">
              {searchFeedback}
            </div>
          )}

          {/* Quick Landmark Presets */}
          <div className="pt-1 space-y-1.5 border-t border-cyan-500/20">
            <div className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Địa danh trọng điểm Cực Nam:
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleApplyPreset(-90.0, 0.0, 'Cực Nam Mặt Trăng (South Pole 90°S)')}
                className="px-2 py-1.5 rounded-lg bg-space-900/80 hover:bg-space-800 border border-cyan-500/15 text-[11px] text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Cực Nam (-90°S)
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(-89.6308, -130.0726, 'Shackleton Ridge (C86)')}
                className="px-2 py-1.5 rounded-lg bg-space-900/80 hover:bg-space-800 border border-cyan-500/15 text-[11px] text-left text-emerald-300 hover:text-white transition-colors cursor-pointer"
              >
                Bãi đáp C86
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(-89.5417, -162.5494, 'Connecting Ridge (C966)')}
                className="px-2 py-1.5 rounded-lg bg-space-900/80 hover:bg-space-800 border border-cyan-500/15 text-[11px] text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Connecting Ridge
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset(-88.5, -87.1, 'Miệng hố de Gerlache')}
                className="px-2 py-1.5 rounded-lg bg-space-900/80 hover:bg-space-800 border border-cyan-500/15 text-[11px] text-left text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                Hố de Gerlache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Flyout: Bật/tắt lớp bản đồ */}
      {activeFlyout === 'layers' && (
        <div className="w-76 p-3.5 bg-space-950/95 backdrop-blur-xl rounded-2xl border border-purple-500/30 shadow-2xl shadow-space-950/90 text-xs text-slate-200 flex flex-col gap-3 animate-in fade-in slide-in-from-left-2 duration-150">
          <div className="flex items-center justify-between border-b border-purple-500/20 pb-2">
            <div className="flex items-center gap-2 text-purple-300 font-bold">
              <Layers className="w-4 h-4 text-purple-400" />
              <span>Bật/tắt lớp bản đồ</span>
            </div>
            <button
              onClick={() => setActiveFlyout(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Texture Layers */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-400">Lớp bề mặt địa hình 3D:</div>
            
            <button
              onClick={() => setActiveTerrainLayer('lroc')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                activeTerrainLayer === 'lroc'
                  ? 'bg-purple-950/80 border-purple-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div>
                <div>LROC NAC (Ảnh chụp quang học)</div>
                <div className="text-[10px] text-slate-400 font-normal">Độ phân giải 1m/pixel thực tế</div>
              </div>
              {activeTerrainLayer === 'lroc' && <Check className="w-4 h-4 text-purple-300" />}
            </button>

            <button
              onClick={() => setActiveTerrainLayer('elevation')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                activeTerrainLayer === 'elevation'
                  ? 'bg-purple-950/80 border-purple-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div>
                <div>LOLA 5m DEM (Bản đồ cao độ)</div>
                <div className="text-[10px] text-slate-400 font-normal">Màu sắc gradient theo độ cao m</div>
              </div>
              {activeTerrainLayer === 'elevation' && <Check className="w-4 h-4 text-purple-300" />}
            </button>

            <button
              onClick={() => setActiveTerrainLayer('slope')}
              className={`w-full flex items-center justify-between p-2 rounded-xl text-left border transition-all cursor-pointer ${
                activeTerrainLayer === 'slope'
                  ? 'bg-purple-950/80 border-purple-400 text-white font-semibold'
                  : 'bg-space-900/60 border-cyan-500/15 hover:bg-space-800 text-slate-300'
              }`}
            >
              <div>
                <div>Độ dốc địa hình (Slope Map)</div>
                <div className="text-[10px] text-slate-400 font-normal">Cảnh báo độ dốc hạ cánh an toàn</div>
              </div>
              {activeTerrainLayer === 'slope' && <Check className="w-4 h-4 text-purple-300" />}
            </button>
          </div>

          {/* Labels & Vertical Exaggeration */}
          <div className="pt-2 border-t border-purple-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Nhãn bãi đáp & địa danh:</span>
              <button
                onClick={() => setShowLabels(!showLabels)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer ${
                  showLabels
                    ? 'bg-purple-900/80 text-purple-200 border-purple-400'
                    : 'bg-space-900 text-slate-400 border-cyan-500/20'
                }`}
              >
                {showLabels ? 'ĐANG BẬT' : 'ĐANG TẮT'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-300">Phóng đại độ cao (Z):</span>
              <div className="flex items-center gap-1">
                {[1.0, 1.5, 2.0].map((exag) => (
                  <button
                    key={exag}
                    onClick={() => setVerticalExaggeration(exag)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer ${
                      verticalExaggeration === exag
                        ? 'bg-purple-600 text-white border-purple-300 font-bold'
                        : 'bg-space-900 text-slate-400 border-cyan-500/20 hover:text-white'
                    }`}
                  >
                    {exag}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Open full Data Layers Modal */}
          <button
            onClick={() => {
              setIsDataLayersOpen(true);
              setActiveFlyout(null);
            }}
            className="w-full py-2 px-3 rounded-lg bg-space-900 hover:bg-space-800 text-purple-300 hover:text-white border border-purple-500/30 text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Quản lý đầy đủ lớp GIS (Data Layers)</span>
          </button>
        </div>
      )}
    </div>
  );
};
