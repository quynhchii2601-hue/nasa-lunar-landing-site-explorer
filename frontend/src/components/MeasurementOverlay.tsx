import React from 'react';
import { Ruler, X, RotateCcw, Check } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export const MeasurementOverlay: React.FC = () => {
  const {
    isMeasurementMode,
    setIsMeasurementMode,
    measurementPoints,
    measuredDistanceM,
    clearMeasurement,
  } = useAppStore();

  if (!isMeasurementMode) return null;

  return (
    <div className="absolute top-20 left-20 z-20 p-3.5 bg-space-950/90 backdrop-blur-xl rounded-2xl border border-cyan-400/50 shadow-2xl shadow-cyan-950/80 text-xs text-slate-200 flex flex-col gap-2.5 min-w-[280px]">
      <div className="flex items-center justify-between border-b border-cyan-500/20 pb-2">
        <div className="flex items-center gap-2 text-cyan-300 font-bold tracking-wide">
          <Ruler className="w-4 h-4 text-cyan-400" />
          <span>Đo khoảng cách trắc địa Mặt Trăng</span>
        </div>
        <button
          onClick={() => {
            clearMeasurement();
            setIsMeasurementMode(false);
          }}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-space-800 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-1.5 text-[11px]">
        <div className="flex items-center justify-between text-slate-300">
          <span>Điểm 1 (Start):</span>
          <span className="font-mono text-cyan-300">
            {measurementPoints[0]
              ? `${measurementPoints[0].lat.toFixed(3)}° S, ${measurementPoints[0].lon.toFixed(3)}° E`
              : 'Click điểm đầu trên Mặt Trăng'}
          </span>
        </div>

        <div className="flex items-center justify-between text-slate-300">
          <span>Điểm 2 (End):</span>
          <span className="font-mono text-cyan-300">
            {measurementPoints[1]
              ? `${measurementPoints[1].lat.toFixed(3)}° S, ${measurementPoints[1].lon.toFixed(3)}° E`
              : measurementPoints[0]
              ? 'Click điểm thứ 2...'
              : '---'}
          </span>
        </div>
      </div>

      {measuredDistanceM !== null && (
        <div className="mt-1 p-2.5 rounded-xl bg-cyan-950/70 border border-cyan-400/40 flex items-center justify-between">
          <span className="text-slate-300 font-medium">Khoảng cách bề mặt:</span>
          <div className="text-right">
            <div className="text-sm font-mono font-bold text-cyan-300">
              {(measuredDistanceM / 1000.0).toFixed(2)} km
            </div>
            <div className="text-[10px] font-mono text-slate-400">
              ({measuredDistanceM.toLocaleString()} m · Moon R=1,737.4 km)
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <button
          onClick={clearMeasurement}
          className="flex-1 py-1.5 px-3 rounded-lg bg-space-900 hover:bg-space-800 text-slate-300 border border-cyan-500/20 text-center text-[11px] font-medium transition-colors flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Đo lại</span>
        </button>
      </div>
    </div>
  );
};
