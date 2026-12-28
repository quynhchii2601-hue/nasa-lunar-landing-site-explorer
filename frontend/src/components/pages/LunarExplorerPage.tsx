import React, { useState } from 'react';
import { useAppStore } from '../../store/useAppStore';
import { ImmersiveLunarExplorer } from '../ImmersiveLunarExplorer';
import { CesiumMoonGlobe } from '../CesiumMoonGlobe';
import { LeftToolbar } from '../LeftToolbar';
import { RightMetricPanel } from '../RightMetricPanel';
import { TimelineBar } from '../TimelineBar';
import { MeasurementOverlay } from '../MeasurementOverlay';
import { getEphemerisForSiteTime } from '../../services/dataService';
import { Info, Maximize2 } from 'lucide-react';

export const LunarExplorerPage: React.FC = () => {
  const {
    candidates,
    selectedSiteId,
    setSelectedSiteId,
    viewMode,
    setViewMode,
    terrainDem,
    ephemerisMap,
    landingTimeUtc,
    activeTerrainLayer,
    setActiveTerrainLayer,
    verticalExaggeration,
    setVerticalExaggeration,
    showLabels,
    setShowLabels,
    setCurrentPage,
  } = useAppStore();

  const [isRightPanelOpen, setIsRightPanelOpen] = useState<boolean>(true);
  const [flyToTarget, setFlyToTarget] = useState<{ lat: number; lon: number } | null>(null);

  const selectedCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];
  const currentEphemeris = getEphemerisForSiteTime(ephemerisMap, selectedSiteId, landingTimeUtc);

  // Toolbar Actions mapped to 3-Tier Exploration
  const handleZoomIn = () => {
    if (viewMode === 'ORBITAL_VIEW') {
      setViewMode('SOUTH_POLE_VIEW');
    } else if (viewMode === 'SOUTH_POLE_VIEW') {
      setViewMode('SURFACE_VIEW');
    }
  };

  const handleZoomOut = () => {
    if (viewMode === 'SURFACE_VIEW') {
      setViewMode('SOUTH_POLE_VIEW');
    } else if (viewMode === 'SOUTH_POLE_VIEW') {
      setViewMode('ORBITAL_VIEW');
    }
  };

  const handleFlyToSouthPole = () => {
    setViewMode('SOUTH_POLE_VIEW');
  };

  const handleResetCamera = () => {
    setViewMode('ORBITAL_VIEW');
  };

  const handleSelectSitePrompt = () => {
    // Cycle to next candidate
    const currentIndex = candidates.findIndex((c) => c.site_id === selectedSiteId);
    const nextIndex = (currentIndex + 1) % (candidates.length || 1);
    if (candidates[nextIndex]) {
      setSelectedSiteId(candidates[nextIndex].site_id);
      if (viewMode === 'ORBITAL_VIEW') {
        setViewMode('SOUTH_POLE_VIEW');
      }
    }
  };

  return (
    <div className="relative flex flex-col lg:flex-row w-full h-[calc(100vh-62px)] overflow-hidden bg-space-950 select-none">
      {/* KHÔNG GIAN 1: MẶT TRĂNG 3D (70–75% không gian nhìn) */}
      <div
        className={`relative flex-1 ${
          isRightPanelOpen ? 'lg:w-[73%] xl:w-[75%]' : 'w-full'
        } h-full overflow-hidden transition-all duration-300`}
      >
        {/* 3D Viewport Engine */}
        {viewMode === 'GLOBE_CESIUM' ? (
          <CesiumMoonGlobe />
        ) : (
          <ImmersiveLunarExplorer
            terrainData={terrainDem}
            candidates={candidates}
            selectedSiteId={selectedSiteId}
            onSelectSite={setSelectedSiteId}
            ephemeris={currentEphemeris}
            landingTimeUtc={landingTimeUtc}
            terrainLayer={activeTerrainLayer === 'elevation' ? 'elevation' : 'lroc'}
            onSelectLayer={(l) => setActiveTerrainLayer(l)}
            verticalExaggeration={verticalExaggeration}
            onSelectExaggeration={setVerticalExaggeration}
            showLabels={showLabels}
            onToggleLabels={() => setShowLabels(!showLabels)}
            flyToTarget={flyToTarget}
            initialMode={
              viewMode === 'SOUTH_POLE_VIEW'
                ? 'SOUTH_POLE_VIEW'
                : viewMode === 'SURFACE_VIEW'
                ? 'SURFACE_VIEW'
                : 'ORBITAL_VIEW'
            }
            onNavigateToTerrain={() => setCurrentPage('analysis')}
          />
        )}

        {/* Sáu nhóm công cụ chính bên trái */}
        <LeftToolbar
          onZoomIn={handleZoomIn}
          onZoomOut={handleZoomOut}
          onFlyToSouthPole={handleFlyToSouthPole}
          onResetCamera={handleResetCamera}
          onSelectSitePrompt={handleSelectSitePrompt}
          onFlyToCoordinates={(lat, lon) => setFlyToTarget({ lat, lon })}
        />

        {/* HUD Đo khoảng cách trắc địa */}
        <MeasurementOverlay />

        {/* Thanh thời gian khảo sát đặt phía dưới màn hình 3D */}
        <TimelineBar />

        {/* Re-open button if Right Panel is collapsed */}
        {!isRightPanelOpen && (
          <button
            onClick={() => setIsRightPanelOpen(true)}
            className="absolute right-4 top-4 z-20 flex items-center gap-2 px-3 py-2 bg-space-950/90 hover:bg-space-900 backdrop-blur-xl rounded-xl border border-cyan-500/40 text-xs font-semibold text-cyan-300 shadow-2xl hover:border-cyan-300 transition-all cursor-pointer group"
            title="Mở lại bảng thông số khảo sát (25%)"
          >
            <Info className="w-4 h-4 text-cyan-400 group-hover:scale-110 transition-transform" />
            <span>Bảng thông số ({selectedCandidate?.displayName})</span>
            <Maximize2 className="w-3.5 h-3.5 text-slate-400" />
          </button>
        )}
      </div>

      {/* KHÔNG GIAN 2: BẢNG THÔNG TIN BÊN PHẢI (20–25% không gian nhìn) */}
      <div
        className={`${
          isRightPanelOpen
            ? 'w-full lg:w-[27%] xl:w-[25%] flex'
            : 'hidden'
        } h-full border-l border-cyan-500/25 z-20 flex-shrink-0 transition-all duration-300 shadow-2xl`}
      >
        <RightMetricPanel onToggleCollapse={() => setIsRightPanelOpen(false)} />
      </div>
    </div>
  );
};
