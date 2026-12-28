import * as Cesium from 'cesium';
import { CandidateSite } from '../types';
import { assetUrl } from './assetUrl';

/**
 * NASA Lunar Reference Ellipsoid
 * Radius: 1,737,400.0 m (GCS_Moon_2000 / IAU 2000 Moon Sphere)
 * CRITICAL RULE: Never use default Earth WGS84 ellipsoid (6,378,137m) for lunar geometry.
 */
export const MOON_RADIUS_METERS = 1737400.0;
export const MoonEllipsoid = new Cesium.Ellipsoid(
  MOON_RADIUS_METERS,
  MOON_RADIUS_METERS,
  MOON_RADIUS_METERS
);

/**
 * Calculates accurate geodesic surface distance across the Moon
 */
export function calculateMoonGeodesicDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const carto1 = Cesium.Cartographic.fromDegrees(lon1, lat1, 0, new Cesium.Cartographic());
  const carto2 = Cesium.Cartographic.fromDegrees(lon2, lat2, 0, new Cesium.Cartographic());
  const geodesic = new Cesium.EllipsoidGeodesic(carto1, carto2, MoonEllipsoid);
  return geodesic.surfaceDistance; // meters
}

/**
 * Converts Lunar Lat/Lon/Height to Cartesian3 on the Moon Ellipsoid
 */
export function lunarToCartesian(lat: number, lon: number, heightM: number = 0): Cesium.Cartesian3 {
  return Cesium.Cartesian3.fromDegrees(lon, lat, heightM, MoonEllipsoid);
}

/**
 * Creates live NASA Moon Trek WAC WMTS imagery provider
 * Endpoint: LRO_WAC_Mosaic_Global_303ppd
 */
export function createMoonTrekWacProvider(): Cesium.UrlTemplateImageryProvider {
  return new Cesium.UrlTemplateImageryProvider({
    url: 'https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd/1.0.0/default/default028mm/{z}/{y}/{x}.jpg',
    ellipsoid: MoonEllipsoid,
    tilingScheme: new Cesium.GeographicTilingScheme({
      ellipsoid: MoonEllipsoid,
      numberOfLevelZeroTilesX: 2,
      numberOfLevelZeroTilesY: 1,
    }),
    maximumLevel: 7,
    credit: new Cesium.Credit('NASA / GSFC / ASU / JPL Moon Trek'),
  });
}

/**
 * Creates high-resolution local Moon fallback provider
 */
export function createLocalMoonFallbackProvider(): Cesium.SingleTileImageryProvider {
  return new Cesium.SingleTileImageryProvider({
    url: assetUrl('data/lunar_globe.jpg'),
    ellipsoid: MoonEllipsoid,
    credit: new Cesium.Credit('NASA LRO WAC Global Photographic Mosaic'),
  });
}

/**
 * Fly camera smoothly to South Pole candidate site
 */
export function flyCameraToSite(
  viewer: Cesium.Viewer,
  site: CandidateSite,
  altitudeMeters: number = 45000.0,
  durationSeconds: number = 2.0
): void {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(
      site.longitude_deg,
      site.latitude_deg,
      altitudeMeters,
      MoonEllipsoid
    ),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-65),
      roll: 0.0,
    },
    duration: durationSeconds,
  });
}

/**
 * Fly camera smoothly to full orbital view of the Moon
 */
export function flyCameraToMoonOrbital(
  viewer: Cesium.Viewer,
  durationSeconds: number = 2.0
): void {
  viewer.camera.flyTo({
    destination: Cesium.Cartesian3.fromDegrees(
      -130.0,
      -45.0,
      4500000.0, // 4,500 km orbital altitude
      MoonEllipsoid
    ),
    orientation: {
      heading: Cesium.Math.toRadians(0),
      pitch: Cesium.Math.toRadians(-80),
      roll: 0.0,
    },
    duration: durationSeconds,
  });
}
