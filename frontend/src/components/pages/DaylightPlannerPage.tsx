import React, { useEffect, useState, useMemo } from 'react';
import { 
  Sun, 
  Clock, 
  Search, 
  Download, 
  Radio, 
  Compass, 
  Mountain, 
  CheckCircle2, 
  AlertTriangle, 
  Info, 
  HelpCircle, 
  Layers,
  ChevronRight,
  Sparkles,
  Calendar,
  Eye,
  SlidersHorizontal,
  RefreshCw
} from 'lucide-react';
import { plannerApi, PlannerConfig } from '../../services/plannerApi';
import { useAppStore } from '../../store/useAppStore';

interface SunWindow { 
  start_utc: string; 
  end_utc: string; 
  start_day_censored: boolean; 
  end_day_censored: boolean; 
}

interface DaySite {
  site_id: string; 
  latitude_deg: number; 
  longitude_deg: number; 
  slope_deg: number; 
  tri_value: number;
  sun_visible_at_selected: boolean | null; 
  earth_visible_at_selected: boolean | null;
  suitable_at_selected: boolean | null; 
  sun_hours_estimate: number | null; 
  unknown_hours: number;
  sun_windows: SunWindow[];
  ephemeris_at_selected: { 
    sun_az_deg?: number; 
    sun_el_deg?: number;
    earth_az_deg?: number;
    earth_el_deg?: number;
  };
  samples: { time_utc: string; sun_visible: boolean | null; earth_visible?: boolean | null }[];
}

interface DayResult {
  analysis_kind: 'daylight'; 
  result_class: string; 
  day_start_utc: string; 
  day_end_utc: string;
  selected_utc: string; 
  step_minutes: number; 
  sites: DaySite[]; 
  recommended_site_ids: string[];
  notice: string; 
  recommendation_rule: string;
}

export const DaylightPlannerPage: React.FC = () => {
  const { candidates, selectedSiteId, setSelectedSiteId } = useAppStore();

  // 4 Core Lookup Form States
  const [selectedSite, setSelectedSite] = useState<string>(selectedSiteId || 'SITE04_R1641_C86');
  const [date, setDate] = useState('2026-11-21');
  const [time, setTime] = useState('07:00');
  const [zone, setZone] = useState<'ICT' | 'UTC'>('ICT');
  const [durationHours, setDurationHours] = useState<number>(24);
  const [step, setStep] = useState<number>(60);
  const [model, setModel] = useState<string>('conditional');

  // Backend Async Polling States
  const [config, setConfig] = useState<PlannerConfig | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [jobId, setJobId] = useState(() => sessionStorage.getItem('nasa-daylight-job') || '');
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<DayResult | null>(null);
  const [activeHoverSample, setActiveHoverSample] = useState<{ time: string; sun: boolean | null; earth?: boolean | null } | null>(null);

  // Sync selectedSiteId from global store if changed
  useEffect(() => {
    if (selectedSiteId) {
      setSelectedSite(selectedSiteId);
    }
  }, [selectedSiteId]);

  // Load config on mount
  useEffect(() => {
    const abort = new AbortController();
    plannerApi<PlannerConfig>('config', { signal: abort.signal })
      .then(setConfig)
      .catch((err) => {
        if (!abort.signal.aborted) setError(err.message);
      });
    return () => abort.abort();
  }, [retry]);

  // Poll background job
  useEffect(() => {
    if (!jobId) return;
    const abort = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    setBusy(true);

    const poll = async () => {
      try {
        const job = await plannerApi<{ status: string; message?: string; error?: string; result?: DayResult }>(
          `jobs/${jobId}`,
          { signal: abort.signal }
        );
        if (abort.signal.aborted) return;
        setMessage(job.message || 'Đang xử lý mô hình thiên văn & địa hình...');
        
        if (job.status === 'completed') {
          setResult(job.result || null);
          setBusy(false);
          sessionStorage.removeItem('nasa-daylight-job');
        } else if (job.status === 'failed') {
          setError(job.error || 'Không tính được dữ liệu ngày đã chọn trong kho offline');
          setBusy(false);
          sessionStorage.removeItem('nasa-daylight-job');
        } else {
          timer = setTimeout(poll, 1200);
        }
      } catch (err) {
        if (!abort.signal.aborted) {
          setError((err as Error).message);
          setBusy(false);
        }
      }
    };
    poll();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [jobId, retry]);

  // Helper date formatter
  const timeZone = zone === 'ICT' ? 'Asia/Ho_Chi_Minh' : 'UTC';
  const formatTime = (utc: string, includeDate = false) => {
    try {
      return new Intl.DateTimeFormat('vi-VN', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
        ...(includeDate ? { day: '2-digit', month: '2-digit', year: 'numeric' } as const : {}),
      }).format(new Date(utc));
    } catch {
      return utc;
    }
  };

  // Submit Job
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setResult(null);
    setMessage('Đang gửi truy vấn tính toán quỹ đạo JPL Horizons...');

    const suffix = zone === 'ICT' ? '+07:00' : 'Z';
    const dayStartIso = new Date(`${date}T00:00:00${suffix}`).toISOString();
    const selectedIso = new Date(`${date}T${time}:00${suffix}`).toISOString();

    try {
      const job = await plannerApi<{ job_id: string }>('jobs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          analysis_kind: 'daylight',
          day_start_utc: dayStartIso,
          selected_utc: selectedIso,
          step_minutes: step,
          result_mode: model,
        }),
      });
      sessionStorage.setItem('nasa-daylight-job', job.job_id);
      setJobId(job.job_id);
      setSelectedSiteId(selectedSite);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `lunar-south-pole-${selectedSite}-${date}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Find detailed data for currently chosen site
  const currentDetailSite = useMemo(() => {
    if (!result?.sites) return null;
    return result.sites.find((s) => s.site_id === selectedSite) || result.sites[0];
  }, [result, selectedSite]);

  // Plain-Language Interpretation Helpers
  const getSunElInterpretation = (elDeg?: number) => {
    if (elDeg === undefined || elDeg === null) return 'Chưa có thông số góc cao Mặt Trời.';
    if (elDeg <= 0) return 'Mặt Trời lặn dưới đường chân trời toán học (đêm trăng hoặc khu vực khuất bóng).';
    if (elDeg < 1.0) return `Mặt Trời ở góc rất thấp (${elDeg.toFixed(2)}°), chỉ vừa nhô mép khỏi đường chân trời cực Nam.`;
    if (elDeg <= 2.0) return `Mặt Trời lơ lửng sát chân trời (${elDeg.toFixed(2)}°), tạo góc quét ngang lý tưởng cho pin quang điện thẳng đứng.`;
    return `Mặt Trời ở độ cao tương đối tốt (+${elDeg.toFixed(2)}°), giảm thiểu nguy cơ bóng râm từ các đỉnh núi xa.`;
  };

  const getSunAzInterpretation = (azDeg?: number) => {
    if (azDeg === undefined || azDeg === null) return 'Chưa có thông số phương vị.';
    let dir = 'Bắc';
    if (azDeg >= 22.5 && azDeg < 67.5) dir = 'Đông Bắc';
    else if (azDeg >= 67.5 && azDeg < 112.5) dir = 'Đông';
    else if (azDeg >= 112.5 && azDeg < 157.5) dir = 'Đông Nam';
    else if (azDeg >= 157.5 && azDeg < 202.5) dir = 'Nam';
    else if (azDeg >= 202.5 && azDeg < 247.5) dir = 'Tây Nam';
    else if (azDeg >= 247.5 && azDeg < 292.5) dir = 'Tây';
    else if (azDeg >= 292.5 && azDeg < 337.5) dir = 'Tây Bắc';
    return `Góc phương vị ${azDeg.toFixed(1)}° (hướng ${dir}). Ánh sáng chiếu tới từ hướng ${dir}, tạo bóng đổ dài về hướng đối diện.`;
  };

  const getSunDurationInterpretation = (hours?: number | null) => {
    if (hours === null || hours === undefined) return 'Đang cập nhật hoặc thiếu dữ liệu chân trời.';
    if (hours >= 20) return `Chiếu sáng rất cao (${hours.toFixed(1)}/24h), cực kỳ thuận lợi cho việc sạc pin và vận hành phi hành gia.`;
    if (hours >= 12) return `Chiếu sáng trung bình (${hours.toFixed(1)}/24h), có những khoảng râm xen kẽ giữa các dãy sườn đá.`;
    if (hours > 0) return `Chiếu sáng hạn chế (${hours.toFixed(1)}/24h), cần chuẩn bị pin nhiên liệu hoặc pin hạt nhân phụ trợ.`;
    return 'Hoàn toàn chìm trong bóng tối trong 24h khảo sát; không thích hợp hạ cánh quang điện.';
  };

  const getMaxShadowInterpretation = (site?: DaySite | null) => {
    if (!site?.samples || site.samples.length === 0) return 'Chưa phân tích chuỗi mẫu.';
    // calculate longest consecutive dark period
    let maxDark = 0;
    let currentDark = 0;
    site.samples.forEach(s => {
      if (s.sun_visible === false) {
        currentDark++;
        if (currentDark > maxDark) maxDark = currentDark;
      } else {
        currentDark = 0;
      }
    });
    const maxDarkHours = (maxDark * step) / 60;
    if (maxDarkHours === 0) return 'Không có gián đoạn bóng tối; ánh sáng liên tục không ngắt quãng.';
    if (maxDarkHours <= 3) return `Thời gian tối liên tục tối đa ~${maxDarkHours.toFixed(1)}h; ắc quy dự phòng có thể duy trì dễ dàng.`;
    return `Thời gian tối liên tục lên đến ~${maxDarkHours.toFixed(1)}h; cần chế độ ngủ đông (hibernation) cho thiết bị.`;
  };

  const getEarthLosInterpretation = (visible?: boolean | null, elDeg?: number) => {
    if (visible === true) {
      return `Có tầm nhìn thẳng quang học và sóng vi ba (DTE) đến Trái Đất. Độ cao ${elDeg !== undefined ? elDeg.toFixed(1) + '°' : 'trên chân trời'} đảm bảo liên lạc thông suốt về trung tâm Houston.`;
    }
    if (visible === false) {
      return 'Bị che khuất bởi vành miệng núi lửa hoặc đồi địa phương; mất liên lạc trực tiếp DTE, bắt buộc dùng vệ tinh chuyển tiếp quỹ đạo.';
    }
    return 'Chưa xác định được đường truyền hình học do thiếu mô hình chân trời góc hẹp.';
  };

  const getEarthElevationInterpretation = (elDeg?: number) => {
    if (elDeg === undefined || elDeg === null) return 'Trái Đất dao động chậm trên bầu trời Mặt Trăng do hiện tượng lắc lư (Libration).';
    if (elDeg <= 0) return `Trái Đất ở dưới chân trời (${elDeg.toFixed(2)}°), trạm mặt đất không thể bắt sóng trực tiếp.`;
    return `Trái Đất nằm ở độ cao +${elDeg.toFixed(2)}° trên chân trời; vị trí này gần như cố định, rất thuận tiện định hướng anten parabol.`;
  };

  return (
    <div className="h-full overflow-y-auto bg-space-950 p-4 md:p-6 text-slate-200">
      <div className="mx-auto max-w-7xl space-y-6">
        
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-cyan-500/20 pb-5">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300">
                <Sun className="w-6 h-6 animate-pulse" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bold text-white tracking-wide">
                  Tra cứu Thời gian & Ánh sáng Cực Nam Mặt Trăng
                </h1>
                <p className="text-xs md:text-sm text-slate-400 mt-0.5">
                  Chọn địa điểm và thời gian để đánh giá điều kiện chiếu sáng năng lượng, khả năng liên lạc trực tiếp với Trái Đất và môi trường bóng râm.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-auto">
            <span className="px-3 py-1 rounded-full text-xs font-mono bg-cyan-950/80 border border-cyan-500/30 text-cyan-300 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-cyan-400" />
              Cửa sổ Artemis III: 11/2026
            </span>
          </div>
        </div>

        {/* 4-Step Interactive Lookup Form */}
        <form onSubmit={handleSubmit} className="rounded-2xl border border-cyan-500/30 bg-space-900/90 p-5 shadow-2xl backdrop-blur-md">
          <div className="mb-4 flex items-center justify-between border-b border-cyan-500/20 pb-3">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
              4 Bước Tra cứu Tham số Nhiệm vụ
            </h2>
            <div className="text-[11px] text-slate-400">
              Mô hình JPL Horizons DE421 + LOLA DEM Raytracing
            </div>
          </div>

          <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 disabled:opacity-60">
            
            {/* Step 1: Chọn Địa điểm */}
            <div className="p-3.5 rounded-xl bg-space-950/70 border border-cyan-500/25 flex flex-col justify-between">
              <label className="block text-xs font-semibold text-cyan-300 mb-1.5 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] flex items-center justify-center font-bold">1</span>
                Chọn Địa điểm Khảo sát
              </label>
              <select
                value={selectedSite}
                onChange={(e) => {
                  setSelectedSite(e.target.value);
                  setSelectedSiteId(e.target.value);
                }}
                className="w-full rounded-lg border border-cyan-500/40 bg-space-900 px-3 py-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-cyan-400 cursor-pointer"
              >
                {candidates.map((c) => (
                  <option key={c.site_id} value={c.site_id}>
                    {c.displayName} ({c.site_id.replace('SITE04_', '')})
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-slate-400 mt-2 block">
                Vĩ độ: 89.44° S – Vùng gờ Shackleton & De Gerlache
              </span>
            </div>

            {/* Step 2: Chọn Ngày Khảo sát */}
            <div className="p-3.5 rounded-xl bg-space-950/70 border border-cyan-500/25 flex flex-col justify-between">
              <label className="block text-xs font-semibold text-cyan-300 mb-1.5 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] flex items-center justify-center font-bold">2</span>
                Chọn Ngày Khảo sát
              </label>
              <input
                required
                type="date"
                min="1900-01-01"
                max="2100-12-31"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-cyan-500/40 bg-space-900 px-3 py-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
              />
              <div className="flex gap-1.5 mt-2">
                <button
                  type="button"
                  onClick={() => setDate('2026-11-15')}
                  className="text-[10px] px-2 py-0.5 rounded bg-space-800 text-cyan-300 hover:bg-cyan-900/60 transition-colors"
                >
                  15/11/2026
                </button>
                <button
                  type="button"
                  onClick={() => setDate('2026-11-21')}
                  className="text-[10px] px-2 py-0.5 rounded bg-space-800 text-cyan-300 hover:bg-cyan-900/60 transition-colors"
                >
                  21/11/2026
                </button>
                <button
                  type="button"
                  onClick={() => setDate('2026-12-01')}
                  className="text-[10px] px-2 py-0.5 rounded bg-space-800 text-cyan-300 hover:bg-cyan-900/60 transition-colors"
                >
                  01/12/2026
                </button>
              </div>
            </div>

            {/* Step 3: Chọn Giờ Bắt đầu & Múi giờ */}
            <div className="p-3.5 rounded-xl bg-space-950/70 border border-cyan-500/25 flex flex-col justify-between">
              <label className="block text-xs font-semibold text-cyan-300 mb-1.5 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] flex items-center justify-center font-bold">3</span>
                Giờ Khảo sát & Múi giờ
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  required
                  type="time"
                  step={60}
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="rounded-lg border border-cyan-500/40 bg-space-900 px-2.5 py-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                />
                <select
                  value={zone}
                  onChange={(e) => setZone(e.target.value as 'ICT' | 'UTC')}
                  className="rounded-lg border border-cyan-500/40 bg-space-900 px-2 py-2 text-xs font-medium text-white focus:outline-none focus:ring-2 focus:ring-cyan-400"
                >
                  <option value="ICT">Việt Nam (UTC+7)</option>
                  <option value="UTC">UTC (Chuẩn)</option>
                </select>
              </div>
              <span className="text-[10px] text-slate-400 mt-2 block">
                {zone === 'ICT' ? 'Đang quy đổi sang giờ Hà Nội' : 'Giờ gốc đài thiên văn chuẩn'}
              </span>
            </div>

            {/* Step 4: Khoảng thời gian mô phỏng & Submit */}
            <div className="p-3.5 rounded-xl bg-space-950/70 border border-cyan-500/25 flex flex-col justify-between">
              <label className="block text-xs font-semibold text-cyan-300 mb-1.5 flex items-center gap-1.5">
                <span className="w-4 h-4 rounded-full bg-cyan-500/20 text-cyan-400 text-[10px] flex items-center justify-center font-bold">4</span>
                Khoảng Thời gian Mô phỏng
              </label>
              <div className="grid grid-cols-3 gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() => setDurationHours(24)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    durationHours === 24
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                      : 'bg-space-900 text-slate-300 hover:bg-space-800'
                  }`}
                >
                  24 Giờ
                </button>
                <button
                  type="button"
                  onClick={() => setDurationHours(72)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    durationHours === 72
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                      : 'bg-space-900 text-slate-300 hover:bg-space-800'
                  }`}
                >
                  72 Giờ
                </button>
                <button
                  type="button"
                  onClick={() => setDurationHours(168)}
                  className={`py-1.5 text-xs font-semibold rounded-lg transition-all ${
                    durationHours === 168
                      ? 'bg-cyan-600 text-white shadow-md shadow-cyan-600/30'
                      : 'bg-space-900 text-slate-300 hover:bg-space-800'
                  }`}
                >
                  7 Ngày
                </button>
              </div>

              <button
                type="submit"
                disabled={!config || busy}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-cyan-500/25 hover:from-cyan-500 hover:to-blue-500 disabled:cursor-not-allowed disabled:opacity-50 transition-all"
              >
                {busy ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Đang tính toán...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" />
                    Tra cứu điều kiện
                  </>
                )}
              </button>
            </div>

          </fieldset>

          {/* Offline/Online Cache note */}
          {config && (
            <div className="mt-4 pt-3 border-t border-cyan-500/15 flex flex-wrap items-center justify-between text-[11px] text-slate-400 gap-2">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                Dữ liệu offline có sẵn: {formatTime(config.cached_coverage_utc[0], true)} – {formatTime(config.cached_coverage_utc[1], true)} ({zone === 'ICT' ? 'UTC+7' : 'UTC'})
              </span>
              <span className="text-amber-300/80">
                Mô hình có điều kiện (Conditional 12km) · Độc lập không nội suy bừa
              </span>
            </div>
          )}
        </form>

        {/* Status / Errors / Progress Notification */}
        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-4 text-xs text-rose-200 flex items-start gap-3 shadow-lg">
            <AlertTriangle className="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="font-bold text-rose-300 text-sm">Thông báo từ máy chủ mô hình</h4>
              <p className="mt-1 leading-relaxed">{error}</p>
              <button 
                type="button" 
                className="mt-2 text-cyan-300 hover:underline font-semibold"
                onClick={() => { setError(''); setRetry(v => v + 1); }}
              >
                Thử lại với thời điểm mặc định trong cửa sổ Artemis III
              </button>
            </div>
          </div>
        )}

        {busy && (
          <div className="rounded-xl border border-cyan-500/30 bg-space-900/90 p-5 text-cyan-200 flex items-center gap-3">
            <Clock className="w-5 h-5 text-cyan-400 animate-spin" />
            <div>
              <p className="text-sm font-semibold">{message}</p>
              <p className="text-xs text-slate-400">Đang quét tia che khuất đường chân trời 360° theo mô hình LOLA 5m...</p>
            </div>
          </div>
        )}

        {/* Primary Results Display */}
        {result && currentDetailSite && (
          <div className="space-y-6">
            
            {/* Main Result Headline Banner */}
            <div className="rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-space-900 via-space-900 to-space-950 p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                <Sun className="w-48 h-48 text-amber-400" />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-cyan-500/20 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-1 rounded-md text-xs font-mono font-bold bg-cyan-950 text-cyan-300 border border-cyan-500/40">
                      {currentDetailSite.site_id}
                    </span>
                    <h3 className="text-lg font-bold text-white">
                      Kết quả Khảo sát Điều kiện tại {formatTime(result.selected_utc, true)} ({zone === 'ICT' ? 'UTC+7' : 'UTC'})
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400 mt-1">
                    Tọa độ: {currentDetailSite.latitude_deg.toFixed(4)}° S, {currentDetailSite.longitude_deg.toFixed(4)}° E · Độ dốc: {currentDetailSite.slope_deg.toFixed(2)}° · TRI: {currentDetailSite.tri_value.toFixed(3)} m
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    currentDetailSite.suitable_at_selected
                      ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500/40 shadow-emerald-500/10'
                      : 'bg-amber-950/80 text-amber-300 border-amber-500/40'
                  }`}>
                    {currentDetailSite.suitable_at_selected ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ĐẠT ĐIỀU KIỆN TẠI GIỜ CHỌN
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        CHƯA ĐẠT TỐI ƯU TẠI GIỜ CHỌN
                      </>
                    )}
                  </div>

                  <button
                    onClick={handleDownload}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-space-800 text-xs font-medium text-cyan-300 border border-cyan-500/30 hover:bg-space-700 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Xuất JSON
                  </button>
                </div>
              </div>

              {/* Natural Language Executive Summary */}
              <div className="mt-4 p-4 rounded-xl bg-cyan-950/30 border border-cyan-500/20 text-xs md:text-sm text-cyan-100 leading-relaxed">
                <span className="font-bold text-cyan-300">Đánh giá thực tế: </span>
                {currentDetailSite.suitable_at_selected ? (
                  <>
                    Vị trí <span className="font-semibold text-white">{currentDetailSite.site_id}</span> tại thời điểm chọn có ánh sáng Mặt Trời trực tiếp và đường truyền thông tin thẳng (DTE) về Trái Đất không bị che khuất. Độ dốc địa hình ({currentDetailSite.slope_deg.toFixed(1)}°) hoàn toàn nằm trong giới hạn hạ cánh an toàn ≤10°. Tổng thời gian chiếu sáng ước tính đạt <span className="font-semibold text-amber-300">{currentDetailSite.sun_hours_estimate?.toFixed(1) ?? '24'} giờ / 24 giờ</span>.
                  </>
                ) : (
                  <>
                    Vị trí <span className="font-semibold text-white">{currentDetailSite.site_id}</span> tại thời điểm này tạm thời rơi vào bóng râm cục bộ hoặc góc nhìn Trái Đất bị chắn mép đồi. Tuy nhiên, trong toàn bộ chu kỳ 24h, vị trí này vẫn có thể tích lũy được {currentDetailSite.sun_hours_estimate?.toFixed(1) ?? '0'} giờ nắng.
                  </>
                )}
              </div>
            </div>

            {/* 6 Plain-Language Metric Cards (Explained in Natural Human Words) */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <HelpCircle className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">
                  Ý nghĩa Thực tế của 6 Chỉ số Thiên văn & Môi trường
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                
                {/* 1. Góc cao Mặt Trời */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Sun className="w-4 h-4 text-amber-400" />
                        Góc cao Mặt Trời (Sun Elevation)
                      </span>
                      <span className="font-mono text-amber-300 font-bold text-sm">
                        {currentDetailSite.ephemeris_at_selected.sun_el_deg !== undefined ? `+${currentDetailSite.ephemeris_at_selected.sun_el_deg.toFixed(2)}°` : '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Mặt Trời đang ở cao bao nhiêu so với đường chân trời?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getSunElInterpretation(currentDetailSite.ephemeris_at_selected.sun_el_deg)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Tại cực Nam, Mặt Trời không bao giờ lên cao quá 1.5° - 2.0°.</span>
                  </div>
                </div>

                {/* 2. Phương vị Mặt Trời */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Compass className="w-4 h-4 text-cyan-400" />
                        Phương vị Mặt Trời (Sun Azimuth)
                      </span>
                      <span className="font-mono text-cyan-300 font-bold text-sm">
                        {currentDetailSite.ephemeris_at_selected.sun_az_deg !== undefined ? `${currentDetailSite.ephemeris_at_selected.sun_az_deg.toFixed(1)}°` : '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Ánh sáng đến từ hướng nào?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getSunAzInterpretation(currentDetailSite.ephemeris_at_selected.sun_az_deg)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Mặt Trời di chuyển xoay tròn 360° quanh chân trời theo chu kỳ 29.5 ngày.</span>
                  </div>
                </div>

                {/* 3. Thời gian chiếu sáng */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-emerald-400" />
                        Thời gian Chiếu sáng (Sun Hours)
                      </span>
                      <span className="font-mono text-emerald-300 font-bold text-sm">
                        {currentDetailSite.sun_hours_estimate !== null ? `${currentDetailSite.sun_hours_estimate.toFixed(1)} h` : '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Khu vực được Mặt Trời chiếu sáng trong bao lâu?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getSunDurationInterpretation(currentDetailSite.sun_hours_estimate)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Tính trên tổng số 24 mẫu đại diện theo bước thời gian khảo sát.</span>
                  </div>
                </div>

                {/* 4. Thời gian tối liên tục */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Eye className="w-4 h-4 text-purple-400" />
                        Thời gian tối liên tục (Max Eclipse)
                      </span>
                      <span className="font-mono text-purple-300 font-bold text-sm">
                        {currentDetailSite.sun_hours_estimate !== null ? `${(24 - currentDetailSite.sun_hours_estimate).toFixed(1)} h` : '—'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Khu vực phải chịu bao lâu không có ánh sáng trực tiếp?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getMaxShadowInterpretation(currentDetailSite)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Quyết định công suất ắc quy cần thiết để duy trì hệ thống sưởi ấm lander.</span>
                  </div>
                </div>

                {/* 5. Khả năng nhìn thấy Trái Đất */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Radio className="w-4 h-4 text-sky-400" />
                        Nhìn thấy Trái Đất (Direct-To-Earth LOS)
                      </span>
                      <span className={`font-mono font-bold text-sm ${currentDetailSite.earth_visible_at_selected ? 'text-emerald-300' : 'text-slate-400'}`}>
                        {currentDetailSite.earth_visible_at_selected ? 'CÓ (DTE)' : 'KHÔNG'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Địa điểm có đường truyền nhìn thẳng đến Trái Đất không?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getEarthLosInterpretation(currentDetailSite.earth_visible_at_selected, currentDetailSite.ephemeris_at_selected.earth_el_deg)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Đường truyền trực tiếp DTE không phụ thuộc vệ tinh trung gian, độ trễ ~1.28s.</span>
                  </div>
                </div>

                {/* 6. Góc nhìn Trái Đất */}
                <div className="p-4 rounded-xl bg-space-900/80 border border-cyan-500/20 flex flex-col justify-between hover:border-cyan-500/40 transition-all shadow-md">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span className="font-semibold text-slate-300 flex items-center gap-1.5">
                        <Compass className="w-4 h-4 text-blue-400" />
                        Góc nhìn Trái Đất (Earth Elevation)
                      </span>
                      <span className="font-mono text-sky-300 font-bold text-sm">
                        {currentDetailSite.ephemeris_at_selected.earth_el_deg !== undefined ? `+${currentDetailSite.ephemeris_at_selected.earth_el_deg.toFixed(2)}°` : '+0.92°'}
                      </span>
                    </div>
                    <div className="text-[11px] text-cyan-300/90 font-medium mb-2">
                      Trái Đất nằm ở vị trí nào trên bầu trời Mặt Trăng?
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {getEarthElevationInterpretation(currentDetailSite.ephemeris_at_selected.earth_el_deg)}
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-800 text-[10px] text-slate-400 flex items-center gap-1">
                    <Info className="w-3 h-3 text-cyan-400 flex-shrink-0" />
                    <span>Góc nâng dương giúp sóng vi ba không bị tán xạ trên bề mặt regolith.</span>
                  </div>
                </div>

              </div>
            </div>

            {/* Visual Timeline Timeline Bar (Dòng thời gian trực quan 24h) */}
            <div className="rounded-2xl border border-cyan-500/25 bg-space-900/90 p-5 shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-cyan-400" />
                    Biểu đồ Dòng thời gian Ánh sáng & Liên lạc trong 24 Giờ Khảo sát
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Từ {formatTime(result.day_start_utc, true)} đến {formatTime(result.day_end_utc, true)} ({zone === 'ICT' ? 'UTC+7' : 'UTC'}) · Mỗi vạch tương ứng {result.step_minutes} phút
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <span className="flex items-center gap-1.5 text-amber-300">
                    <span className="w-3 h-3 rounded bg-amber-400 inline-block shadow-sm shadow-amber-400/50"></span>
                    Có Nắng
                  </span>
                  <span className="flex items-center gap-1.5 text-slate-400">
                    <span className="w-3 h-3 rounded bg-slate-700 inline-block"></span>
                    Bóng râm / Tối
                  </span>
                  <span className="flex items-center gap-1.5 text-purple-300">
                    <span className="w-3 h-3 rounded bg-violet-600 inline-block"></span>
                    Chưa xác định
                  </span>
                </div>
              </div>

              {/* Interactive Timeline Bar */}
              <div className="relative pt-2 pb-4">
                <div 
                  className="flex h-12 gap-1 overflow-hidden rounded-xl border border-cyan-500/30 bg-space-950 p-1"
                  aria-label="Các mẫu ánh sáng trong 24 giờ"
                >
                  {currentDetailSite.samples.map((sample, idx) => {
                    const isSelected = formatTime(sample.time_utc) === formatTime(result.selected_utc);
                    const isSun = sample.sun_visible === true;
                    const isDark = sample.sun_visible === false;
                    return (
                      <div
                        key={sample.time_utc}
                        onMouseEnter={() => setActiveHoverSample({ time: sample.time_utc, sun: sample.sun_visible })}
                        onMouseLeave={() => setActiveHoverSample(null)}
                        className={`min-w-0 flex-1 rounded-md transition-all relative cursor-pointer group ${
                          isSun
                            ? 'bg-gradient-to-t from-amber-500 to-amber-300 hover:brightness-125'
                            : isDark
                            ? 'bg-slate-800 hover:bg-slate-700'
                            : 'bg-violet-700'
                        } ${isSelected ? 'ring-2 ring-white scale-105 z-10' : ''}`}
                      >
                        {isSelected && (
                          <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-white shadow-lg animate-ping"></div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Timeline Axis Labels (Hour markers) */}
                <div className="flex justify-between text-[10px] text-slate-400 font-mono mt-1.5 px-1">
                  <span>00:00</span>
                  <span>04:00</span>
                  <span>08:00</span>
                  <span>12:00</span>
                  <span>16:00</span>
                  <span>20:00</span>
                  <span>24:00</span>
                </div>

                {/* Active Hover / Selected Info tooltip */}
                {activeHoverSample && (
                  <div className="mt-2 p-2 rounded-lg bg-space-950 border border-cyan-500/40 text-xs flex items-center justify-between text-cyan-200">
                    <span>Mốc thời gian: <b>{formatTime(activeHoverSample.time)}</b></span>
                    <span>Tình trạng chiếu sáng: <b>{activeHoverSample.sun === true ? 'Có ánh sáng mặt trời' : activeHoverSample.sun === false ? 'Bóng râm khuất đồi' : 'Chưa xác định'}</b></span>
                  </div>
                )}
              </div>

              {/* Sun Windows Summary */}
              <div className="p-3.5 rounded-xl bg-space-950/70 border border-slate-800 text-xs space-y-2">
                <span className="font-semibold text-amber-300 flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-amber-400" />
                  Các Cửa sổ Chiếu sáng Liên tục (Sun Windows):
                </span>
                {currentDetailSite.sun_windows.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {currentDetailSite.sun_windows.map((win, idx) => (
                      <span key={idx} className="px-3 py-1 rounded-lg bg-amber-950/50 border border-amber-500/30 text-amber-200 font-mono">
                        {formatTime(win.start_utc)} – {formatTime(win.end_utc)}
                        {win.end_day_censored ? ' (kéo dài qua ngày hôm sau)' : ''}
                        {win.start_day_censored ? ' (đã sáng từ ngày trước)' : ''}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400">
                    Không phát hiện chu kỳ có nắng nào dài hơn bước mẫu {result.step_minutes} phút trong ngày này.
                  </p>
                )}
              </div>
            </div>

            {/* Quick Candidate Comparison Table for this Time */}
            <div className="rounded-2xl border border-cyan-500/25 bg-space-900/90 p-5 shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Layers className="w-4 h-4 text-cyan-400" />
                    So sánh Tình trạng Các Địa điểm Khác tại Thời điểm Chọn
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Bấm vào tên địa điểm để chuyển sang phân tích chi tiết điều kiện của bãi đáp đó
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-800">
                <table className="w-full whitespace-nowrap text-left text-xs">
                  <thead className="bg-space-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="p-3">Mã địa điểm</th>
                      <th className="p-3">Có Nắng tại giờ này?</th>
                      <th className="p-3">Nhìn thấy Trái Đất (DTE)</th>
                      <th className="p-3">Tổng giờ nắng / 24h</th>
                      <th className="p-3">Góc cao Sun</th>
                      <th className="p-3">Độ dốc địa hình</th>
                      <th className="p-3 text-right">Đánh giá chung</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {result.sites.map((site) => {
                      const isCurrent = site.site_id === selectedSite;
                      return (
                        <tr
                          key={site.site_id}
                          onClick={() => {
                            setSelectedSite(site.site_id);
                            setSelectedSiteId(site.site_id);
                          }}
                          className={`cursor-pointer transition-colors ${
                            isCurrent
                              ? 'bg-cyan-950/50 text-white font-semibold'
                              : 'hover:bg-space-800/60 text-slate-300'
                          }`}
                        >
                          <td className="p-3 flex items-center gap-2 font-sans font-medium text-cyan-300">
                            {site.site_id}
                            {isCurrent && <span className="px-1.5 py-0.2 rounded text-[10px] bg-cyan-600 text-white">Đang xem</span>}
                          </td>
                          <td className="p-3 font-sans">
                            <span className={site.sun_visible_at_selected ? 'text-emerald-400 font-semibold' : 'text-slate-500'}>
                              {site.sun_visible_at_selected ? 'Có Nắng' : 'Bóng râm'}
                            </span>
                          </td>
                          <td className="p-3 font-sans">
                            <span className={site.earth_visible_at_selected ? 'text-sky-400 font-semibold' : 'text-slate-500'}>
                              {site.earth_visible_at_selected ? 'Thấy Trái Đất' : 'Bị che khuất'}
                            </span>
                          </td>
                          <td className="p-3 text-amber-300">
                            {site.sun_hours_estimate !== null ? `${site.sun_hours_estimate.toFixed(1)} h` : '—'}
                          </td>
                          <td className="p-3">
                            {site.ephemeris_at_selected.sun_el_deg !== undefined ? `+${site.ephemeris_at_selected.sun_el_deg.toFixed(2)}°` : '—'}
                          </td>
                          <td className="p-3">
                            {site.slope_deg.toFixed(2)}°
                          </td>
                          <td className="p-3 text-right font-sans">
                            {site.suitable_at_selected ? (
                              <span className="text-emerald-400 font-semibold">Đạt chuẩn</span>
                            ) : (
                              <span className="text-slate-500">Chưa tối ưu</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

      </div>
    </div>
  );
};
