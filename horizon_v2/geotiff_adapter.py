"""Windowed GeoTIFF → exact stored-value model. No FLINT dependency here.

This verifies byte/coordinate lineage; it does not establish physical DEM error
bounds or turn a numeric CRS into independent body-frame assurance.
"""

import hashlib
import json
import math
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

import numpy as np
import rasterio
from pyproj import CRS
from rasterio.windows import Window


def sha256(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def rational(value):
    """Recover the exact finite IEEE/integer stored value, never decimal-round."""
    if isinstance(value, (int, np.integer)) and not isinstance(value, (bool, np.bool_)):
        return Fraction(int(value))
    if isinstance(value, (float, np.floating)) and math.isfinite(float(value)):
        return Fraction.from_float(float(value))
    raise ValueError('Only finite real stored samples/affine coefficients supported')


@dataclass(frozen=True)
class RasterSource:
    path: Path
    contract: dict
    source_sha256: str

    @classmethod
    def verified(cls, path, contract):
        path = Path(path).resolve()
        required = {'sha256','source_url','reference_frame','vertical_datum','reference_radius_m','height_unit','frame_evidence'}
        if not required <= contract.keys(): raise ValueError('Missing frame/datum/unit/source contract')
        if (contract['reference_frame'] != 'MOON_ME_DE421' or contract['reference_radius_m'] != 1737400
                or contract['height_unit'] != 'm' or contract['vertical_datum'] != 'radial_height_above_1737400m'
                or not contract['source_url'] or not contract['frame_evidence']):
            raise ValueError('Unsupported or unverified source convention')
        identity = sha256(path)
        if identity != contract['sha256']: raise ValueError('Source SHA-256 mismatch')
        return cls(path, dict(contract), identity)

    def load(self, window, *, max_pixels=16384):
        """window=(col_off,row_off,width,height), pixel edges; caller supplies halo.

        Support is from first to last pixel center, NOT the outer raster edge.
        No resampling or fallback over invalid samples is allowed.
        """
        if len(window) != 4 or any(type(v) is not int for v in window):
            raise ValueError('Integer pixel window required')
        col, row, width, height = window
        if min(col, row) < 0 or min(width, height) < 2 or width*height > max_pixels:
            raise ValueError('Window invalid or exceeds declared pixel budget')
        # Detect file replacement/change between verification and window reads.
        before = self.path.stat()
        with rasterio.open(self.path) as src:
            crs = CRS.from_user_input(src.crs) if src.crs else None
            t = src.transform
            if (src.count != 1 or crs is None or not crs.is_projected
                    or crs.ellipsoid.semi_major_metre != 1737400 or crs.ellipsoid.semi_minor_metre != 1737400
                    or any(axis.unit_conversion_factor != 1 for axis in crs.axis_info)
                    or t.b != 0 or t.d != 0 or t.a <= 0 or t.e >= 0):
                raise ValueError('Only unrotated north-up lunar metre grids are supported')
            operation = crs.coordinate_operation
            parameters = {p.name: p.value for p in operation.params} if operation else {}
            if (operation is None or 'Polar Stereographic' not in operation.method_name
                    or parameters.get('Latitude of standard parallel') != -90
                    or parameters.get('Longitude of origin') != 0
                    or parameters.get('False easting') != 0 or parameters.get('False northing') != 0):
                raise ValueError('Arb projection requires canonical south-polar stereographic R=1737400')
            if col+width > src.width or row+height > src.height:
                raise ValueError('Window outside source; no implicit padding')
            if np.dtype(src.dtypes[0]).kind not in 'iuf' or np.dtype(src.dtypes[0]).itemsize > 8:
                raise ValueError('Unsupported stored sample dtype')
            declared_unit = src.units[0]
            if declared_unit not in (None, 'm', 'metre', 'meter', 'meters', 'metres'):
                raise ValueError('Band units conflict with height-unit contract')
            scale, offset = rational(src.scales[0]), rational(src.offsets[0])
            data = src.read(1, window=Window(*window), masked=True)
            mask = np.ma.getmaskarray(data) | ~np.isfinite(data.data)
            values = [[None if mask[r,c] else str(rational(data.data[r,c])*scale+offset)
                       for c in range(width)] for r in range(height)]
            # Compute in rational arithmetic from original affine, NOT the
            # already-rounded window_transform() result.
            dx, dy, c, f = map(rational, (t.a, t.e, t.c, t.f))
            x0 = c+(Fraction(col)+Fraction(1,2))*dx
            y0 = f+(Fraction(row)+Fraction(1,2))*dy
            provenance = dict(source_path=str(self.path), source_sha256=self.source_sha256,
                contract=self.contract, dtype=src.dtypes[0], mask_rule='GDAL mask OR nonfinite',
                source_dimensions=[src.width, src.height], pixel_window=list(window),
                source_affine_exact=[str(rational(v)) for v in (t.a,t.b,t.c,t.d,t.e,t.f)],
                pixel_convention='closed bilinear patches between pixel centers',
                scale_exact=str(scale), offset_exact=str(offset), crs_wkt=src.crs.to_wkt(),
                nodata=repr(src.nodata), invalid_samples=int(mask.sum()), resampling='none',
                stored_value_scope='exact stored-value finite model, not physical truth',
                physical_uncertainty_status='unresolved')
        after = self.path.stat()
        if (before.st_size,before.st_mtime_ns) != (after.st_size,after.st_mtime_ns):
            raise ValueError('Source changed during read')
        # Recheck verified identity, so long-lived sources cannot silently change.
        if sha256(self.path) != self.source_sha256: raise ValueError('Source changed since verification')
        layer = dict(values=values, x0=str(x0), y0=str(y0), dx=str(dx), dy=str(dy), source=self.source_sha256)
        model = json.dumps(layer, sort_keys=True, separators=(',',':')).encode()
        provenance['model_sha256'] = hashlib.sha256(model).hexdigest()
        return layer, provenance
