import React, { useEffect, useRef } from 'react';
import * as Cesium from 'cesium';
import { useAppStore } from '../store/useAppStore';
import { 
  MoonEllipsoid, 
  calculateMoonGeodesicDistance, 
  createMoonTrekWacProvider,
  createLocalMoonFallbackProvider
} from '../services/cesiumMoonHelper';

interface CesiumMoonGlobeProps {
  onViewerReady?: (viewer: Cesium.Viewer) => void;
}

export const CesiumMoonGlobe: React.FC<CesiumMoonGlobeProps> = ({ onViewerReady }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);

  const {
    candidates,
    selectedSiteId,
    setSelectedSiteId,
    isMeasurementMode,
    measurementPoints,
    addMeasurementPoint,
    setMeasuredDistanceM,
    useLiveMoonTrek,
    showLabels,
  } = useAppStore();

  useEffect(() => {
    if (!containerRef.current) return;

    // Ensure Cesium default token (not required for local / Moon Trek WMTS)
    Cesium.Ion.defaultAccessToken = '';

    // Initialize Cesium with strict Lunar Moon Ellipsoid
    const globe = new Cesium.Globe(MoonEllipsoid);
    globe.baseColor = Cesium.Color.fromCssColorString('#0B1528');
    globe.enableLighting = false; // Uniform scientific illumination
    globe.showGroundAtmosphere = false;

    const viewer = new Cesium.Viewer(containerRef.current, {
      globe: globe,
      mapProjection: new Cesium.GeographicProjection(MoonEllipsoid),
      baseLayer: false, // We add custom Moon Trek / LOLA imagery below
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      vrButton: false,
      infoBox: false,
      selectionIndicator: false,
      skyAtmosphere: false,
      orderIndependentTranslucency: false,
      contextOptions: {
        webgl: {
          alpha: true,
          preserveDrawingBuffer: true,
        },
      },
    });

    viewerRef.current = viewer;

    // Add Base Moon Imagery Layer (NASA Moon Trek WAC or Local Fallback)
    try {
      if (useLiveMoonTrek) {
        const trekProvider = createMoonTrekWacProvider();
        viewer.imageryLayers.addImageryProvider(trekProvider);
      } else {
        const localProvider = createLocalMoonFallbackProvider();
        viewer.imageryLayers.addImageryProvider(localProvider);
      }
    } catch (e) {
      console.warn('Falling back to local lunar mosaic:', e);
      const fallbackProvider = createLocalMoonFallbackProvider();
      viewer.imageryLayers.addImageryProvider(fallbackProvider);
    }

    // Set camera to initial view looking directly at Moon South Pole
    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(
        -130.07,
        -89.63,
        600000.0, // 600 km altitude directly over South Pole
        MoonEllipsoid
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-85),
        roll: 0.0,
      },
    });

    // Notify parent
    if (onViewerReady) {
      onViewerReady(viewer);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (viewer && !viewer.isDestroyed()) {
        viewer.resize();
      }
    });
    if (containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      resizeObserver.disconnect();
      if (viewer && !viewer.isDestroyed()) {
        viewer.destroy();
        viewerRef.current = null;
      }
    };
  }, [useLiveMoonTrek, onViewerReady]);

  // Update Candidate Site Entities / Pins
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    // Remove previous candidate entities
    viewer.entities.removeAll();

    candidates.forEach((cand) => {
      const isSelected = cand.site_id === selectedSiteId;
      const position = Cesium.Cartesian3.fromDegrees(
        cand.longitude_deg,
        cand.latitude_deg,
        cand.height_m || 800,
        MoonEllipsoid
      );

      // Candidate Marker Entity
      viewer.entities.add({
        id: cand.site_id,
        name: cand.displayName,
        position: position,
        point: {
          pixelSize: isSelected ? 14 : 9,
          color: isSelected
            ? Cesium.Color.fromCssColorString('#00F0FF')
            : Cesium.Color.fromCssColorString('#39E77B'),
          outlineColor: Cesium.Color.WHITE,
          outlineWidth: isSelected ? 3 : 1.5,
          disableDepthTestDistance: Number.POSITIVE_INFINITY, // Ensure pin is always visible
        },
        label: showLabels
          ? {
              text: `${cand.displayName} (${cand.height_m.toFixed(0)}m)`,
              font: isSelected ? 'bold 12px Inter, sans-serif' : '11px Inter, sans-serif',
              fillColor: isSelected
                ? Cesium.Color.fromCssColorString('#00F0FF')
                : Cesium.Color.WHITE,
              outlineColor: Cesium.Color.BLACK,
              outlineWidth: 2,
              style: Cesium.LabelStyle.FILL_AND_OUTLINE,
              pixelOffset: new Cesium.Cartesian2(0, -18),
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            }
          : undefined,
      });
    });

    // Add Earth and Sun 3D Visual Context Objects
    // Sun position in space
    const sunCartesian = Cesium.Cartesian3.fromDegrees(171.5, 1.2, 8000000.0, MoonEllipsoid);
    viewer.entities.add({
      id: 'celestial-sun',
      name: 'Mặt Trời (Horizons Ephemeris)',
      position: sunCartesian,
      point: {
        pixelSize: 22,
        color: Cesium.Color.fromCssColorString('#FEF08A'),
        outlineColor: Cesium.Color.fromCssColorString('#F59E0B'),
        outlineWidth: 4,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: 'Mặt Trời (Sun · +1.18° El)',
        font: 'bold 11px sans-serif',
        fillColor: Cesium.Color.fromCssColorString('#FDE047'),
        pixelOffset: new Cesium.Cartesian2(0, -22),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

    // Earth position in space
    const earthCartesian = Cesium.Cartesian3.fromDegrees(35.8, 0.9, 6500000.0, MoonEllipsoid);
    viewer.entities.add({
      id: 'celestial-earth',
      name: 'Trái Đất (Earth Direct-to-Earth Link)',
      position: earthCartesian,
      point: {
        pixelSize: 18,
        color: Cesium.Color.fromCssColorString('#38BDF8'),
        outlineColor: Cesium.Color.fromCssColorString('#1D4ED8'),
        outlineWidth: 3,
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
      label: {
        text: 'Trái Đất (Earth · +0.92° El)',
        font: 'bold 11px sans-serif',
        fillColor: Cesium.Color.fromCssColorString('#38BDF8'),
        pixelOffset: new Cesium.Cartesian2(0, -20),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });

  }, [candidates, selectedSiteId, showLabels]);

  // Click handler for Candidate Selection & Distance Measurement
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    handler.setInputAction((movement: { position: Cesium.Cartesian2 }) => {
      // 1. Check if clicking on an entity
      const pickedObject = viewer.scene.pick(movement.position);

      if (Cesium.defined(pickedObject) && pickedObject.id && typeof pickedObject.id.id === 'string') {
        const id = pickedObject.id.id;
        if (id.startsWith('SITE04_')) {
          setSelectedSiteId(id);
          return;
        }
      }

      // 2. If in measurement mode, raycast to globe surface
      if (isMeasurementMode) {
        const ray = viewer.camera.getPickRay(movement.position);
        if (ray) {
          const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
          if (cartesian) {
            const cartographic = MoonEllipsoid.cartesianToCartographic(cartesian);
            const lat = Cesium.Math.toDegrees(cartographic.latitude);
            const lon = Cesium.Math.toDegrees(cartographic.longitude);

            addMeasurementPoint({ lat, lon });

            // If we now have 2 points, calculate distance
            if (measurementPoints.length === 1) {
              const p1 = measurementPoints[0];
              const dist = calculateMoonGeodesicDistance(p1.lat, p1.lon, lat, lon);
              setMeasuredDistanceM(dist);

              // Draw measurement polyline
              viewer.entities.add({
                id: 'measure-line',
                polyline: {
                  positions: [
                    Cesium.Cartesian3.fromDegrees(p1.lon, p1.lat, 500, MoonEllipsoid),
                    Cesium.Cartesian3.fromDegrees(lon, lat, 500, MoonEllipsoid),
                  ],
                  width: 3,
                  material: new Cesium.PolylineGlowMaterialProperty({
                    glowPower: 0.25,
                    color: Cesium.Color.fromCssColorString('#00F0FF'),
                  }),
                },
              });
            }
          }
        }
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    return () => {
      handler.destroy();
    };
  }, [isMeasurementMode, measurementPoints, setSelectedSiteId, addMeasurementPoint, setMeasuredDistanceM]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-space-950">
      <div ref={containerRef} className="w-full h-full" />
    </div>
  );
};
