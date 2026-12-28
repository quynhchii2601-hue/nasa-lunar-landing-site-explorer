import React, { useEffect } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Clock, 
  Sun, 
  Radio, 
  Globe 
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { getEphemerisForSiteTime } from '../services/dataService';

export const TimelineBar: React.FC = () => {
  const {
    landingTimeUtc,
    setLandingTimeUtc,
    missionDurationHours,
    isSimulating,
    setIsSimulating,
    simulationSpeed,
    setSimulationSpeed,
    timeDisplayMode,
    setTimeDisplayMode,
    ephemerisMap,
    selectedSiteId,
  } = useAppStore();

  const baseDate = new Date('2026-11-21T00:00:00Z');
  const currentDate = new Date(landingTimeUtc);
  
  // Hours elapsed from start
  const elapsedHours = Math.max(
    0,
    Math.min(missionDurationHours, (currentDate.getTime() - baseDate.getTime()) / (3600 * 1000))
  );

  // Play/Pause simulation loop
  useEffect(() => {
    if (!isSimulating) return;

    const interval = setInterval(() => {
      const nextTime = new Date(currentDate.getTime() + simulationSpeed * 3600 * 1000);
      const maxTime = new Date(baseDate.getTime() + missionDurationHours * 3600 * 1000);

      if (nextTime >= maxTime) {
        setLandingTimeUtc(baseDate.toISOString());
      } else {
        setLandingTimeUtc(nextTime.toISOString());
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [isSimulating, currentDate, simulationSpeed, missionDurationHours, baseDate, setLandingTimeUtc]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const hours = parseFloat(e.target.value);
    const newTime = new Date(baseDate.getTime() + hours * 3600 * 1000);
    setLandingTimeUtc(newTime.toISOString());
  };

  const handleResetTime = () => {
    setLandingTimeUtc(baseDate.toISOString());
    setIsSimulating(false);
  };

  // Format time display
  const formatDisplayTime = (isoString: string) => {
    const d = new Date(isoString);
    if (timeDisplayMode === 'LOCAL') {
      // Local Vietnam/ICT UTC+7
      return (
        d.toLocaleString('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }) + ' (ICT / UTC+7)'
      );
    }
    // Standard UTC
    return isoString.replace('T', ' ').replace('.000Z', ' UTC').replace('Z', ' UTC');
  };

  // Check backend ephemeris data for current site and epoch
  const currentEphem = getEphemerisForSiteTime(ephemerisMap, selectedSiteId, landingTimeUtc);

  // Dynamic celestial angles with ephemeris & physical diurnal/libration model
  const sunAzimuth = currentEphem?.sun_az_deg ?? ((171.5 + (elapsedHours / 708.0) * 360.0) % 360);
  const sunElevation = currentEphem?.sun_el_deg ?? (1.18 + Math.sin((elapsedHours / 708.0) * Math.PI * 2) * 0.45);
  const earthAzimuth = currentEphem?.earth_az_deg ?? ((123.0 + Math.sin((elapsedHours / 655.0) * Math.PI * 2) * 2.5) % 360);
  const earthElevation = currentEphem?.earth_el_deg ?? (0.92 + Math.sin((elapsedHours / 655.0) * Math.PI * 2) * 0.35);

  const isSunUp = sunElevation > 0;
  const isEarthUp = earthElevation > 0;

  return (
    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-4xl px-4 py-2.5 bg-space-950/90 backdrop-blur-xl rounded-2xl border border-cyan-500/30 shadow-2xl shadow-space-950/90 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
      {/* Left: Play/Pause, Reset Controls */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setIsSimulating(!isSimulating)}
          className={`p-2 rounded-xl transition-all duration-200 border cursor-pointer ${
            isSimulating
              ? 'bg-amber-500 text-space-950 border-amber-300 shadow-md shadow-amber-500/30'
              : 'bg-cyan-600 text-white border-cyan-400 hover:bg-cyan-500 shadow-md shadow-cyan-600/30'
          }`}
          title={isSimulating ? 'Tạm dừng mô phỏng thời gian' : 'Chạy mô phỏng chuyển động Mặt Trăng'}
        >
          {isSimulating ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <button
          onClick={handleResetTime}
          className="p-2 rounded-xl bg-space-900/80 text-slate-300 hover:text-white hover:bg-space-800 border border-cyan-500/20 transition-colors cursor-pointer"
          title="Đặt lại mốc thời gian ban đầu (2026-11-21 00:00 UTC)"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
      </div>

      {/* Center: Timeline Slider and Timestamp Display */}
      <div className="flex-1 min-w-[240px] flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-1.5 font-mono text-cyan-300 font-semibold">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <span>{formatDisplayTime(landingTimeUtc)}</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-400 font-mono text-[10px]">
              T+{elapsedHours.toFixed(1)}h / {missionDurationHours}h
            </span>

            {/* Timezone Switch Button */}
            <button
              onClick={() => setTimeDisplayMode(timeDisplayMode === 'UTC' ? 'LOCAL' : 'UTC')}
              className="px-2 py-0.5 rounded-md bg-space-800 hover:bg-space-700 text-[10px] font-mono text-slate-300 border border-cyan-500/30 flex items-center gap-1 transition-colors cursor-pointer"
              title="Chuyển đổi hiển thị UTC / Local ICT"
            >
              <Globe className="w-3 h-3 text-cyan-400" />
              <span>{timeDisplayMode}</span>
            </button>
          </div>
        </div>

        {/* Range Scrubber */}
        <input
          type="range"
          min={0}
          max={missionDurationHours}
          step={0.5}
          value={elapsedHours}
          onChange={handleSliderChange}
          className="w-full h-1.5 bg-space-800 rounded-lg appearance-none cursor-pointer accent-cyan-400"
        />
      </div>

      {/* Right: Live Celestial Direction Badges */}
      <div className="hidden sm:flex items-center gap-2">
        {/* Sun Status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
          isSunUp
            ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
            : 'bg-slate-900 border-slate-700 text-slate-400'
        }`}>
          <Sun className="w-3.5 h-3.5 text-amber-400" />
          <span>Mặt Trời: {sunElevation > 0 ? `+${sunElevation.toFixed(2)}°` : `${sunElevation.toFixed(2)}°`}</span>
        </div>

        {/* Earth Status */}
        <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
          isEarthUp
            ? 'bg-blue-950/40 border-blue-500/30 text-blue-300'
            : 'bg-rose-950/40 border-rose-500/30 text-rose-300'
        }`}>
          <Radio className="w-3.5 h-3.5 text-blue-400" />
          <span>Trái Đất: {earthElevation > 0 ? `+${earthElevation.toFixed(2)}°` : `${earthElevation.toFixed(2)}°`}</span>
        </div>
      </div>
    </div>
  );
};
