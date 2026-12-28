import React, { useEffect, useState } from 'react';
import { Header } from './components/Header';
import { LunarExplorerPage } from './components/pages/LunarExplorerPage';
import { DaylightPlannerPage } from './components/pages/DaylightPlannerPage';
import { SiteAnalysisPage } from './components/pages/SiteAnalysisPage';
import { CompareSitesPage } from './components/pages/CompareSitesPage';
import { DataSourcesView } from './components/pages/DataSourcesView';
import { DataLayersModal } from './components/DataLayersModal';
import { SettingsModal } from './components/SettingsModal';
import { useAppStore } from './store/useAppStore';
import { fetchCandidates, fetchEphemeris, fetchTerrainDem } from './services/dataService';

export const App: React.FC = () => {
  const {
    currentPage,
    setCandidates,
    setEphemerisMap,
    setTerrainDem,
    selectedSiteId,
    setSelectedSiteId,
  } = useAppStore();

  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Load initial scientific data from NASA artifacts
  useEffect(() => {
    async function loadData() {
      setIsLoading(true);
      try {
        const [cands, ephem, dem] = await Promise.all([
          fetchCandidates(),
          fetchEphemeris(),
          fetchTerrainDem(),
        ]);
        setCandidates(cands);
        setEphemerisMap(ephem);
        setTerrainDem(dem);

        // Ensure selectedSiteId is valid
        if (cands.length > 0 && !cands.some((c) => c.site_id === selectedSiteId)) {
          setSelectedSiteId(cands[0].site_id);
        }
      } catch (err) {
        console.error('Failed to load initial dataset:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();
  }, [setCandidates, setEphemerisMap, setTerrainDem, selectedSiteId, setSelectedSiteId]);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-space-950 text-slate-100 font-sans select-none">
      {/* Top Navigation Header */}
      <Header />

      {/* Main Page Content */}
      <main className="relative flex-1 w-full h-[calc(100vh-57px)] overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-space-950/90 backdrop-blur-md text-white">
            <div className="w-12 h-12 rounded-full border-4 border-cyan-400 border-t-transparent animate-spin mb-4" />
            <div className="text-base font-semibold tracking-wide text-cyan-300">
              Đang khởi tạo hệ thống NASA Lunar South Pole Explorer...
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono">
              CesiumJS Moon Engine · NASA LOLA 5m DEM · LROC NAC · JPL Horizons Ephemeris
            </div>
          </div>
        )}

        {/* TRANG 1: TRANG CHỦ - BẢN ĐỒ 3D VÀ KHU VỰC TIỀM NĂNG BÊN PHẢI */}
        {(currentPage === 'home' || currentPage === 'explorer') && <LunarExplorerPage />}

        {/* TRANG 2: TÌM KIẾM - THỜI GIAN & ÁNH SÁNG */}
        {currentPage === 'planner' && <DaylightPlannerPage />}

        {/* TRANG 3: PHÂN TÍCH KHOA HỌC */}
        {currentPage === 'analysis' && <SiteAnalysisPage />}

        {/* TRANG 4: SO SÁNH BÃI ĐÁP */}
        {currentPage === 'compare' && <CompareSitesPage />}

        {/* TRANG 5: NGUỒN DỮ LIỆU & PHƯƠNG PHÁP */}
        {currentPage === 'data' && <DataSourcesView />}
      </main>

      {/* GIS Data Layers Manager Modal / Drawer */}
      <DataLayersModal />

      {/* Settings Modal */}
      <SettingsModal />
    </div>
  );
};

export default App;
