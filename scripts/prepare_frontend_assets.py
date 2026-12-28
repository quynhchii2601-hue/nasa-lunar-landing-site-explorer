"""
Export NASA LOLA DEM, LROC optical imagery, normal map, ephemeris, and candidate site metrics
into high-fidelity web assets for the Three.js 3D Lunar Landing Site Explorer.
"""

import json
import os
import shutil
import numpy as np
import rasterio
from PIL import Image, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLIC_DIR = os.path.join(ROOT, "frontend", "public", "data")
DIST_DIR = os.path.join(ROOT, "frontend", "dist", "data")
os.makedirs(PUBLIC_DIR, exist_ok=True)
os.makedirs(DIST_DIR, exist_ok=True)

print("Starting high-fidelity frontend assets preparation...")

# 1. LOLA DEM Loading (3200x3200, 5m/pixel)
dem_path = os.path.join(ROOT, "data", "raw", "lola", "Site04_final_adj_5mpp_surf.tif")
with rasterio.open(dem_path) as src:
    dem = src.read(1)
    bounds = [src.bounds.left, src.bounds.bottom, src.bounds.right, src.bounds.top]
    transform = src.transform

valid_mask = ~np.isnan(dem)
min_elev = float(np.min(dem[valid_mask]))
max_elev = float(np.max(dem[valid_mask]))
mean_elev = float(np.mean(dem[valid_mask]))
dem_clean = np.where(np.isnan(dem), min_elev, dem)

print(f"LOLA DEM loaded: bounds={bounds}, min={min_elev:.1f}m, max={max_elev:.1f}m, mean={mean_elev:.1f}m")

# 2. Downsample DEM to 384x384 for smooth 3D geometry mesh
grid_size = 384
step_r = dem_clean.shape[0] / grid_size
step_c = dem_clean.shape[1] / grid_size

dem_384 = np.zeros((grid_size, grid_size), dtype=np.float32)
for r in range(grid_size):
    r_start = int(r * step_r)
    r_end = int((r + 1) * step_r)
    for c in range(grid_size):
        c_start = int(c * step_c)
        c_end = int((c + 1) * step_c)
        dem_384[r, c] = np.mean(dem_clean[r_start:r_end, c_start:c_end])

dem_json = {
    "width": grid_size,
    "height": grid_size,
    "min_elevation_m": round(min_elev, 2),
    "max_elevation_m": round(max_elev, 2),
    "mean_elevation_m": round(mean_elev, 2),
    "bounds": bounds,
    "width_m": bounds[2] - bounds[0],
    "height_m": bounds[3] - bounds[1],
    "horizontal_scale": 40.0 / (bounds[2] - bounds[0]), # units per meter (0.0025)
    "elevations": np.round(dem_384, 2).tolist()
}

with open(os.path.join(PUBLIC_DIR, "terrain_dem_384.json"), "w", encoding="utf-8") as f:
    json.dump(dem_json, f)
print(f"Saved terrain_dem_384.json ({grid_size}x{grid_size} grid)")

# Also save as legacy terrain_dem_256.json for backward compatibility
dem_256 = np.zeros((256, 256), dtype=np.float32)
step_r256 = dem_clean.shape[0] / 256
step_c256 = dem_clean.shape[1] / 256
for r in range(256):
    r_start = int(r * step_r256)
    r_end = int((r + 1) * step_r256)
    for c in range(256):
        c_start = int(c * step_c256)
        c_end = int((c + 1) * step_c256)
        dem_256[r, c] = np.mean(dem_clean[r_start:r_end, c_start:c_end])

dem_json_256 = {
    "width": 256,
    "height": 256,
    "min_elevation_m": round(min_elev, 2),
    "max_elevation_m": round(max_elev, 2),
    "mean_elevation_m": round(mean_elev, 2),
    "bounds": bounds,
    "width_m": bounds[2] - bounds[0],
    "height_m": bounds[3] - bounds[1],
    "horizontal_scale": 40.0 / (bounds[2] - bounds[0]),
    "elevations": np.round(dem_256, 2).tolist()
}
with open(os.path.join(PUBLIC_DIR, "terrain_dem_256.json"), "w", encoding="utf-8") as f:
    json.dump(dem_json_256, f)

# 3. High-Resolution Normal Map (2048x2048) from LOLA DEM Gradient
print("Computing 2048x2048 Normal Map from 5m LOLA DEM...")
dy, dx = np.gradient(dem_clean, 5.0, 5.0)
dz_dx = dx
dz_dy = -dy  # Row increases southward in raster

# Normal vector pointing outward: (-dz_dx, -dz_dy, 1.0)
mag = np.sqrt(dz_dx**2 + dz_dy**2 + 1.0)
nx = -dz_dx / mag
ny = -dz_dy / mag
nz = 1.0 / mag

norm_r = np.clip((nx * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
norm_g = np.clip((ny * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)
norm_b = np.clip((nz * 0.5 + 0.5) * 255.0, 0, 255).astype(np.uint8)

norm_rgb = np.stack([norm_r, norm_g, norm_b], axis=-1)
img_norm = Image.fromarray(norm_rgb, mode="RGB")
img_norm_2048 = img_norm.resize((2048, 2048), Image.Resampling.BILINEAR)
img_norm_2048.save(os.path.join(PUBLIC_DIR, "lunar_normal_map.png"))
print("Saved lunar_normal_map.png (2048x2048)")

# 4. Realistic Lunar Surface Texture from NASA LROC (2048x2048)
print("Generating authentic Lunar Realistic texture from LROC...")
lroc_path = os.path.join(ROOT, "data", "processed", "site04_real", "lroc_on_dem.tif")
with rasterio.open(lroc_path) as src:
    lroc = src.read(1)

lroc_clean = np.nan_to_num(lroc, nan=0.0)
valid_lroc = lroc_clean[lroc_clean > 0]
p1 = np.percentile(valid_lroc, 1)
p99 = np.percentile(valid_lroc, 99)

# Gentle gamma stretch to preserve shadowed crater floors while showing rim details
lroc_norm = np.clip((lroc_clean - p1) / max(1e-5, p99 - p1), 0.0, 1.0)
lroc_gamma = np.power(lroc_norm, 0.46)

# Authentic Lunar Regolith color tone (anorthositic grey with fine dust highlights)
# Base tone: #8C8E91
lunar_grey = np.zeros((lroc.shape[0], lroc.shape[1], 3), dtype=np.uint8)
# Subtle slope-shading modulation to bring out micro-relief
slope_mod = np.clip(1.0 - np.sqrt(dz_dx**2 + dz_dy**2) * 0.08, 0.6, 1.15)

val = lroc_gamma * slope_mod
lunar_grey[:, :, 0] = np.clip(val * 195.0 + 18.0, 15, 240).astype(np.uint8) # R
lunar_grey[:, :, 1] = np.clip(val * 196.0 + 18.0, 15, 240).astype(np.uint8) # G
lunar_grey[:, :, 2] = np.clip(val * 200.0 + 20.0, 16, 245).astype(np.uint8) # B (subtle cool lunar dust)

img_lunar = Image.fromarray(lunar_grey, mode="RGB")
img_lunar_2048 = img_lunar.resize((2048, 2048), Image.Resampling.BILINEAR)
# Slight unsharp mask to crisp up crater rims
img_lunar_crisp = img_lunar_2048.filter(ImageFilter.UnsharpMask(radius=1.5, percent=120, threshold=2))
img_lunar_crisp.save(os.path.join(PUBLIC_DIR, "lroc_surface.jpg"), quality=94)
img_lunar_crisp.save(os.path.join(PUBLIC_DIR, "lunar_realistic_lroc.jpg"), quality=94)
print("Saved lroc_surface.jpg and lunar_realistic_lroc.jpg (2048x2048)")

# 5. Scientific Elevation Heatmap (2048x2048)
print("Generating scientific Elevation Heatmap texture...")
def get_elevation_color(norm_val):
    if norm_val < 0.25:
        t = norm_val / 0.25
        r = int(10 + t * (0 - 10))
        g = int(25 + t * (180 - 25))
        b = int(70 + t * (255 - 70))
    elif norm_val < 0.55:
        t = (norm_val - 0.25) / 0.30
        r = int(0 + t * 240)
        g = int(180 + t * (230 - 180))
        b = int(255 + t * (50 - 255))
    elif norm_val < 0.80:
        t = (norm_val - 0.55) / 0.25
        r = int(240 + t * 15)
        g = int(230 + t * (120 - 230))
        b = int(50 + t * (10 - 50))
    else:
        t = (norm_val - 0.80) / 0.20
        r = 255
        g = int(120 + t * (60 - 120))
        b = int(10 + t * (30 - 10))
    return r, g, b

img_dem_norm = ((dem_clean - min_elev) / (max_elev - min_elev) * 65535.0).astype(np.uint16)
img_dem_pil = Image.fromarray(img_dem_norm)
img_dem_2048 = np.array(img_dem_pil.resize((2048, 2048), Image.Resampling.BILINEAR), dtype=np.float32) / 65535.0
arr_lroc_2048 = np.array(img_lunar_crisp.convert("L"), dtype=np.float32) / 255.0

heatmap_rgb = np.zeros((2048, 2048, 3), dtype=np.uint8)
for i in range(2048):
    for j in range(2048):
        h = img_dem_2048[i, j]
        cr, cg, cb = get_elevation_color(h)
        l_val = arr_lroc_2048[i, j]
        blend = 0.70
        heatmap_rgb[i, j] = [
            min(255, int(cr * blend + (l_val * 255) * (1 - blend))),
            min(255, int(cg * blend + (l_val * 255) * (1 - blend))),
            min(255, int(cb * blend + (l_val * 255) * (1 - blend))),
        ]

img_heatmap = Image.fromarray(heatmap_rgb, mode="RGB")
img_heatmap.save(os.path.join(PUBLIC_DIR, "elevation_colormap.jpg"), quality=92)
print("Saved elevation_colormap.jpg (2048x2048)")

# 6. Sites and Candidates JSON with accurate geographic 3D coordinates
sites_csv = os.path.join(ROOT, "data", "processed", "site04_phase3", "conditional_ceiling_12000m", "sites.csv")
footprints_csv = os.path.join(ROOT, "data", "processed", "site04_phase3", "footprints.csv")
ranking_csv = os.path.join(ROOT, "data", "processed", "site04_phase3", "conditional_ceiling_12000m", "ranking.csv")

sites_map = {}
with open(sites_csv, "r", encoding="utf-8") as f:
    headers = f.readline().strip().split(",")
    for line in f:
        parts = line.strip().split(",")
        if len(parts) >= 8:
            sid = parts[0]
            sites_map[sid] = {
                "site_id": sid,
                "latitude_deg": float(parts[1]),
                "longitude_deg": float(parts[2]),
                "height_m": float(parts[3]),
                "slope_deg": float(parts[4]),
                "aspect_deg": float(parts[5]),
                "tri_value": float(parts[6]),
                "tri_method": parts[7]
            }

with open(footprints_csv, "r", encoding="utf-8") as f:
    headers = f.readline().strip().split(",")
    for line in f:
        parts = line.strip().split(",")
        if len(parts) >= 12:
            sid = parts[0]
            if sid in sites_map:
                sites_map[sid]["row"] = int(parts[1])
                sites_map[sid]["column"] = int(parts[2])
                sites_map[sid]["x_m"] = float(parts[3])
                sites_map[sid]["y_m"] = float(parts[4])
                sites_map[sid]["slope_max_deg"] = float(parts[9])
                sites_map[sid]["tri_mean_m"] = float(parts[10])

friendly_names = {
    "SITE04_R1641_C86": "C86",
    "SITE04_R2851_C966": "C966",
    "SITE04_R2646_C386": "C386",
    "SITE04_R1296_C3136": "C3136",
    "SITE04_R946_C91": "C91",
    "SITE04_R1426_C321": "C321",
    "SITE04_R3161_C611": "C611",
    "SITE04_R2596_C951": "C951"
}

with open(ranking_csv, "r", encoding="utf-8") as f:
    headers = f.readline().strip().split(",")
    for line in f:
        parts = line.strip().split(",")
        if len(parts) >= 12:
            sid = parts[0]
            if sid in sites_map and "ranking_sample" not in sites_map[sid]:
                sites_map[sid]["ranking_sample"] = {
                    "landing_time_utc": parts[1],
                    "sun_ratio_pct": float(parts[3]),
                    "earth_ratio_pct": float(parts[4]),
                    "both_ratio_pct": float(parts[5]),
                    "max_dark_hours": float(parts[6]),
                    "max_comm_gap_hours": float(parts[7]),
                    "mcda_score": float(parts[10]) if parts[10] else None
                }

# Scene coordinate scale:
# DEM bounds: left=-9000, bottom=-15000, right=7000, top=1000
# Scene width: 40 units across 16000m -> scale_xy = 40.0 / 16000.0 = 0.0025 units/m
SCENE_WIDTH = 40.0
x_min, y_min, x_max, y_max = bounds
scale_xy = SCENE_WIDTH / (x_max - x_min)
x_center = (x_min + x_max) / 2.0  # -1000.0
y_center = (y_min + y_max) / 2.0  # -7000.0

candidates_list = []
for sid, sdata in sites_map.items():
    sdata["displayName"] = friendly_names.get(sid, sid)
    sdata["scene_x"] = round((sdata["x_m"] - x_center) * scale_xy, 3)
    sdata["scene_z"] = round(-(sdata["y_m"] - y_center) * scale_xy, 3)
    # Base height in 1.0x scale (units = meters * 0.0025)
    sdata["scene_y_base"] = round(sdata["height_m"] * scale_xy, 3)
    # Default height at 1.5x exaggeration
    sdata["scene_y"] = round(sdata["height_m"] * scale_xy * 1.5, 3)
    candidates_list.append(sdata)

candidates_list.sort(key=lambda x: 0 if x["displayName"] == "C86" else 1)

with open(os.path.join(PUBLIC_DIR, "candidates.json"), "w", encoding="utf-8") as f:
    json.dump(candidates_list, f, indent=2)
print(f"Saved candidates.json ({len(candidates_list)} candidates)")

# Copy everything to dist/data for immediate preview server sync
for fname in os.listdir(PUBLIC_DIR):
    src_file = os.path.join(PUBLIC_DIR, fname)
    if os.path.isfile(src_file):
        shutil.copyfile(src_file, os.path.join(DIST_DIR, fname))

print("All frontend assets synchronized to public/data and dist/data successfully!")
