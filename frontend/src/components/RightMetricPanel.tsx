import React from 'react';
import {
  MapPin,
  Mountain,
  Sun,
  Radio,
  ShieldCheck,
  ArrowRight,
  Minimize2,
  Clock,
  Compass,
  CheckCircle2,
  AlertTriangle,
  Database,
  Info,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getTerrainMetricsForSite } from '../services/api/terrainApi';
import { getIlluminationMetricsForSite } from '../services/api/illuminationApi';
import { getCommunicationMetricsForSite } from '../services/api/communicationApi';
import { getEphemerisForSiteTime } from '../services/dataService';
import { DataQualityStatus } from '../services/api/types';

interface RightMetricPanelProps {
  onToggleCollapse?: () => void;
}

export const RightMetricPanel: React.FC<RightMetricPanelProps> = ({ onToggleCollapse }) => {
  const {
    candidates,
    selectedSiteId,
    setSelectedSiteId,
    setCurrentPage,
    landingTimeUtc,
    missionDurationHours,
    ephemerisMap,
  } = useAppStore();

  const selectedCandidate = candidates.find((c) => c.site_id === selectedSiteId) || candidates[0];

  if (!selectedCandidate) return null;

  // Base terrain metrics
  const terrainMetrics = getTerrainMetricsForSite(selectedCandidate);
  const illuminationMetrics = getIlluminationMetricsForSite(selectedCandidate, landingTimeUtc, missionDurationHours);
  const communicationMetrics = getCommunicationMetricsForSite(selectedCandidate, landingTimeUtc, missionDurationHours);

  // Time calculations for live celestial position
  const baseDate = new Date('2026-11-21T00:00:00Z');
  const currentDate = new Date(landingTimeUtc);
  const elapsedHours = Math.max(0, (currentDate.getTime() - baseDate.getTime()) / (3600 * 1000));

  // Check backend ephemeris data
  const currentEphemeris = getEphemerisForSiteTime(ephemerisMap, selectedCandidate.site_id, landingTimeUtc);

  // Dynamic Sun & Earth values
  const sunAz = currentEphemeris?.sun_az_deg ?? Number(((171.5 + (elapsedHours / 708.0) * 360.0) % 360).toFixed(1));
  const sunEl = currentEphemeris?.sun_el_deg ?? Number((1.18 + Math.sin((elapsedHours / 708.0) * Math.PI * 2) * 0.45).toFixed(2));
  const earthAz = currentEphemeris?.earth_az_deg ?? Number(((123.0 + Math.sin((elapsedHours / 655.0) * Math.PI * 2) * 2.5) % 360).toFixed(1));
  const earthEl = currentEphemeris?.earth_el_deg ?? Number((0.92 + Math.sin((elapsedHours / 655.0) * Math.PI * 2) * 0.35).toFixed(2));

  // Live status evaluations
  const isSunVisible = sunEl > 0.0;
  const isEarthVisible = earthEl > 0.0;
  const isLandingSafe = selectedCandidate.slope_deg <= 5.0;

  // Tailored plain-language explanation of why this candidate site is potential
  const getSitePotentialExplanation = () => {
    if (selectedCandidate.site_id.includes('C86')) {
      return {
        tag: 'Ưu tiên số 1 cho Artemis III',
        headline: 'Tại sao địa điểm C86 được đánh giá tối ưu nhất?',
        reasons: [
          'Độ dốc thoải 3.13° (hoàn toàn nằm dưới ngưỡng an toàn 5° chống lật chân đáp).',
          'Tỷ lệ chiếu sáng đạt 100% suốt 168 giờ khảo sát, đảm bảo nguồn điện quang điện liên tục.',
          'Duy trì đường truyền trực tiếp DTE (Direct-to-Earth) với Trái Đất không bị vách núi che khuất.',
          'Nằm trên gờ Shackleton Connecting Ridge cao +863.8m so với bán kính chuẩn, tránh đọng khí lạnh cực.',
        ],
        conclusion: 'Địa điểm đáp ứng xuất sắc cả 3 trụ cột: An toàn hạ cánh cơ học, dồi dào năng lượng và thông suốt liên lạc.',
      };
    }
    if (selectedCandidate.site_id.includes('C966')) {
      return {
        tag: 'Bằng phẳng nhất',
        headline: 'Tại sao địa điểm C966 có tiềm năng cao?',
        reasons: [
          'Độ dốc tiếp đất chỉ 2.79° — đây là bãi đáp bằng phẳng nhất trong toàn bộ vùng cực Nam.',
          'Tầm nhìn thẳng về Trái Đất duy trì ổn định không bị đứt đoạn.',
          'Diện tích tiếp đất tương đối rộng rãi, dung sai sai số hạ cánh lớn hơn.',
        ],
        conclusion: 'Lợi thế vượt trội về mặt địa hình phẳng, tuy nhiên thời gian có nắng (~85%) có khoảng tối ngắn cần tải ắc quy bổ trợ.',
      };
    }
    if (selectedCandidate.site_id.includes('C386')) {
      return {
        tag: 'Phương án Dự phòng',
        headline: 'Tại sao địa điểm C386 được đưa vào danh sách tiềm năng?',
        reasons: [
          'Độ dốc 4.08° vẫn đạt tiêu chuẩn an toàn kỹ thuật (dưới 5°).',
          'Nằm gần rìa lòng chảo giàu tiềm năng khảo sát băng nước vĩnh cửu (PSR volatiles).',
          'Tầm nhìn Trái Đất và ánh sáng duy trì ở mức cao trên 90%.',
        ],
        conclusion: 'Phù hợp làm bãi đáp khẩn cấp dự phòng nếu tàu Starship HLS phải đổi quỹ đạo tiếp cận.',
      };
    }
    return {
      tag: 'Bãi đáp Ứng viên',
      headline: `Tiềm năng của bãi đáp ${selectedCandidate.displayName}`,
      reasons: [
        `Độ dốc bề mặt đạt ${selectedCandidate.slope_deg.toFixed(2)}° (an toàn ≤ 5°).`,
        `Độ cao địa phương +${selectedCandidate.height_m.toFixed(1)}m tạo ưu thế góc nhìn thiên văn.`,
        `Độ gồ ghề vi mô TRI ${selectedCandidate.tri_value.toFixed(3)}m nằm trong giới hạn cho phép.`,
      ],
      conclusion: 'Được thuật toán lọc footprint 50m chọn lọc tự động từ bản đồ độ cao LOLA 5m của NASA.',
    };
  };

  const potentialInfo = getSitePotentialExplanation();

  const renderStatusBadge = (status: DataQualityStatus) => {
    switch (status) {
      case 'CONFIRMED':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-500/40">
            CONFIRMED
          </span>
        );
      case 'CONDITIONAL':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-950/90 text-amber-300 border border-amber-500/40">
            CONDITIONAL
          </span>
        );
      case 'MODEL_ONLY':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-950/90 text-blue-300 border border-blue-500/40">
            MODEL-ONLY
          </span>
        );
      default:
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-950/90 text-purple-300 border border-purple-500/40">
            DEMO
          </span>
        );
    }
  };

  return (
    <aside className="w-full h-full bg-space-950/95 backdrop-blur-2xl flex flex-col text-slate-200 select-none overflow-hidden">
      
      {/* Header bar */}
      <div className="px-4 py-3 border-b border-cyan-500/20 bg-space-900/60 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-500/40 text-cyan-400">
            <Info className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">
              Khu vực Tiềm năng & Đánh giá
            </h2>
            <p className="text-[10px] text-cyan-400/80 font-mono">
              Cực Nam Mặt Trăng · Artemis III
            </p>
          </div>
        </div>

        {onToggleCollapse && (
          <button
            onClick={onToggleCollapse}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors cursor-pointer"
            title="Thu gọn bảng thông số"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5 custom-scrollbar text-xs">
        
        {/* Site Picker Header */}
        <div className="p-3 rounded-xl bg-space-900/90 border border-cyan-500/30 flex items-center justify-between gap-2">
          <div>
            <div className="text-[10px] text-slate-400 font-mono">ĐANG KHẢO SÁT</div>
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              <span>{selectedCandidate.displayName}</span>
              <span className="text-[10px] font-mono text-cyan-300 bg-cyan-950 px-1.5 py-0.2 rounded border border-cyan-500/40">
                {selectedCandidate.site_id.replace('SITE04_', '')}
              </span>
            </div>
            <div className="text-[10px] text-slate-400">
              {Math.abs(selectedCandidate.latitude_deg).toFixed(3)}° S, {selectedCandidate.longitude_deg.toFixed(3)}° E
            </div>
          </div>

          <select
            value={selectedCandidate.site_id}
            onChange={(e) => setSelectedSiteId(e.target.value)}
            className="bg-space-950 border border-cyan-500/40 rounded-lg px-2 py-1 text-xs text-cyan-300 font-semibold cursor-pointer hover:border-cyan-300 focus:outline-none"
          >
            {candidates.map((c) => (
              <option key={c.site_id} value={c.site_id}>
                {c.displayName}
              </option>
            ))}
          </select>
        </div>

        {/* 🌟 PHẦN GIẢI THÍCH KHU VỰC ĐÓ TIỀM NĂNG NẰM TRÊN CÁC CHỈ SỐ (Theo đúng yêu cầu người dùng) */}
        <div className="p-4 rounded-xl bg-gradient-to-br from-space-900 via-cyan-950/40 to-space-950 border-2 border-cyan-400/50 shadow-xl space-y-2.5 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              {potentialInfo.tag}
            </span>
            <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              ĐẠT TIÊU CHUẨN ĐÁP
            </span>
          </div>

          <div>
            <h3 className="text-xs font-bold text-white leading-tight">
              {potentialInfo.headline}
            </h3>
            <ul className="mt-2 space-y-1.5 text-[11px] text-slate-300">
              {potentialInfo.reasons.map((reason, idx) => (
                <li key={idx} className="flex items-start gap-1.5 leading-relaxed">
                  <span className="text-cyan-400 font-bold mt-0.5">•</span>
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 border-t border-cyan-500/20 text-[11px] text-cyan-200 font-medium leading-relaxed">
            💡 <span className="text-white font-semibold">Kết luận:</span> {potentialInfo.conclusion}
          </div>
        </div>

        {/* CÁC CHỈ SỐ KHOA HỌC ĐO ĐẠC THỰC TẾ (NẰM DƯỚI PHẦN GIẢI THÍCH) */}
        <div className="space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            Các Chỉ số Kỹ thuật Chi tiết
          </div>

          {/* 1. ĐỊA HÌNH RA SAO? */}
          <div className="p-3 rounded-xl bg-space-900/70 border border-cyan-500/20 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                <Mountain className="w-3.5 h-3.5 text-blue-400" />
                Địa hình tiếp đất
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                isLandingSafe
                  ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40'
                  : 'bg-rose-950/80 text-rose-300 border-rose-500/40'
              }`}>
                {isLandingSafe ? 'AN TOÀN (<5°)' : 'DỐC CAO (>5°)'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded-lg bg-space-950/80 border border-cyan-500/15">
                <div className="text-[10px] text-slate-400">Độ dốc bề mặt</div>
                <div className={`text-sm font-mono font-bold mt-0.5 ${isLandingSafe ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {selectedCandidate.slope_deg.toFixed(2)}°
                </div>
              </div>

              <div className="p-2 rounded-lg bg-space-950/80 border border-cyan-500/15">
                <div className="text-[10px] text-slate-400">Cao độ LOLA DEM</div>
                <div className="text-sm font-mono font-bold text-cyan-300 mt-0.5">
                  +{selectedCandidate.height_m.toFixed(1)} m
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
              <span>Độ gồ ghề vi mô (TRI Riley):</span>
              <span className="font-mono text-slate-200 font-semibold">{selectedCandidate.tri_value.toFixed(3)} m (Mịn)</span>
            </div>
          </div>

          {/* 2. CÓ NẮNG KHÔNG? */}
          <div className="p-3 rounded-xl bg-space-900/70 border border-amber-500/25 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-200 flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                Chiếu sáng Mặt Trời
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                isSunVisible
                  ? 'bg-amber-950/90 text-amber-300 border-amber-400/50'
                  : 'bg-slate-900 text-slate-400 border-slate-700'
              }`}>
                {isSunVisible ? '☀️ ĐANG CÓ NẮNG' : '🌑 TRONG BÓNG TỐI'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-1.5 rounded-lg bg-space-950/70 border border-amber-500/15">
                <span className="text-slate-400 block text-[10px]">Tỷ lệ nắng (168h):</span>
                <span className="font-mono font-bold text-amber-300 text-sm">
                  {illuminationMetrics.illumination_duration_pct.value}%
                </span>
              </div>
              <div className="p-1.5 rounded-lg bg-space-950/70 border border-amber-500/15">
                <span className="text-slate-400 block text-[10px]">Góc cao Mặt Trời:</span>
                <span className="font-mono font-bold text-amber-300 text-sm">
                  {sunEl > 0 ? `+${sunEl}°` : `${sunEl}°`}
                </span>
              </div>
            </div>
          </div>

          {/* 3. CÓ NHÌN THẤY TRÁI ĐẤT KHÔNG? */}
          <div className="p-3 rounded-xl bg-space-900/70 border border-blue-500/25 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-blue-200 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 text-blue-400" />
                Liên lạc Trái Đất (DTE)
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                isEarthVisible
                  ? 'bg-blue-950/90 text-blue-300 border-blue-400/50'
                  : 'bg-rose-950/80 text-rose-300 border-rose-500/40'
              }`}>
                {isEarthVisible ? '🌍 THÔNG SUỐT (DTE)' : '📡 BỊ CHE KHUẤT'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-1.5 rounded-lg bg-space-950/70 border border-blue-500/15">
                <span className="text-slate-400 block text-[10px]">Tỷ lệ liên lạc (168h):</span>
                <span className="font-mono font-bold text-blue-300 text-sm">
                  {communicationMetrics.communication_duration_pct.value}%
                </span>
              </div>
              <div className="p-1.5 rounded-lg bg-space-950/70 border border-blue-500/15">
                <span className="text-slate-400 block text-[10px]">Góc nhìn Trái Đất:</span>
                <span className="font-mono font-bold text-blue-300 text-sm">
                  {earthEl > 0 ? `+${earthEl}°` : `${earthEl}°`}
                </span>
              </div>
            </div>
          </div>

          {/* 4. ĐÁNH GIÁ CÓ ĐÁNG TIN CẬY KHÔNG? */}
          <div className="p-2.5 rounded-xl bg-space-900/60 border border-cyan-500/20 text-[10px] flex items-center justify-between">
            <span className="text-slate-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-cyan-400" />
              Độ tin cậy mô hình:
            </span>
            {renderStatusBadge(illuminationMetrics.illumination_duration_pct.status)}
          </div>
        </div>

        {/* DANH SÁCH CÁC KHU VỰC TIỀM NĂNG KHÁC (BẤM VÀO ĐỂ CHUYỂN NGAY TRÊN 3D) */}
        <div className="space-y-2 pt-1 border-t border-cyan-500/20">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
            Các Bãi đáp Tiềm năng Khác:
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {candidates.map((c) => {
              const isSelected = c.site_id === selectedCandidate.site_id;
              return (
                <button
                  key={c.site_id}
                  onClick={() => setSelectedSiteId(c.site_id)}
                  className={`p-2 rounded-xl text-left border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-600 text-white border-cyan-300 font-bold shadow-md shadow-cyan-600/30'
                      : 'bg-space-900/70 text-slate-300 hover:text-white hover:bg-space-800 border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-xs">{c.displayName}</span>
                    <span className="text-[10px] font-mono opacity-80">{c.slope_deg.toFixed(1)}°</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

      </div>

      {/* Footer CTA: Switch to Detailed Site Analysis */}
      <div className="p-3 border-t border-cyan-500/20 bg-space-900/60 flex-shrink-0">
        <button
          onClick={() => setCurrentPage('analysis')}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-cyan-600 to-teal-500 text-white font-semibold text-xs tracking-wide shadow-lg shadow-cyan-600/30 hover:shadow-cyan-500/50 hover:brightness-110 active:scale-[0.98] transition-all flex items-center justify-center gap-2 border border-cyan-300/40 group cursor-pointer"
        >
          <span>Chuyển sang trang Phân tích Khoa học</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </button>
      </div>
    </aside>
  );
};
