"""JPL Horizons Quantity 4, Moon topocentric, airless UTC, cache request/response."""

import csv
import hashlib
import io
import json
import math
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import urlopen

from .schemas import validate_rows
from .timebase import parse_utc, interval_starts

ENDPOINT = "https://ssd.jpl.nasa.gov/api/horizons.api"
MANUAL = "https://ssd.jpl.nasa.gov/horizons/manual.html"


class HorizonsError(ValueError):
    """Lỗi mạng, dữ liệu hoặc cấu hình Horizons; tuyệt đối không thay bằng dữ liệu giả."""


def request_parameters(site: dict, target: int, start: datetime, stop: datetime,
                       step_hours: float, observer_height_m: float, radius_m: float) -> dict:
    """GEODETIC = east longitude deg, latitude deg, height above reference sphere km.

    Moon trong Horizons dùng MOON_ME/DE421, cầu 1737.4 km (kiểm tra lại header).
    Trên cầu, vĩ độ planetocentric bằng planetodetic.
    """
    parse_utc(start.isoformat())
    parse_utc(stop.isoformat())
    lon,lat,z = (site[k] for k in ("longitude_deg","latitude_deg","height_m"))
    if (target not in (10,399) or not all(math.isfinite(v) for v in
            (lon,lat,z,step_hours,observer_height_m,radius_m)) or not -180<=lon<180
            or not -90<lat<90 or observer_height_m<0 or stop<=start
            or abs(radius_m-1_737_400)>0.01 or step_hours<=0
            or abs(step_hours*60-round(step_hours*60))>1e-9
            or round(step_hours*60)<1 or start.second or start.microsecond or stop.second or stop.microsecond):
        raise HorizonsError("Tọa độ, bán kính, UTC hoặc bước lấy mẫu Horizons không hợp lệ")
    raw = dict(COMMAND=str(target),OBJ_DATA="YES",MAKE_EPHEM="YES",EPHEM_TYPE="OBSERVER",
               CENTER="coord@301",COORD_TYPE="GEODETIC",
               SITE_COORD=f"{lon:.12f},{lat:.12f},{(z+observer_height_m)/1000:.12f}",
               START_TIME=start.strftime("%Y-%m-%d %H:%M"),STOP_TIME=stop.strftime("%Y-%m-%d %H:%M"),
               STEP_SIZE=f"{round(step_hours*60)} min",QUANTITIES="4",APPARENT="AIRLESS",
               TIME_TYPE="UT",TIME_ZONE="+00:00",CAL_FORMAT="CAL",CAL_TYPE="GREGORIAN",
               TIME_DIGITS="SECONDS",ANG_FORMAT="DEG",CSV_FORMAT="YES",EXTRA_PREC="YES",
               ELEV_CUT="-90",SKIP_DAYLT="NO")
    return {"format":"json",**{k:f"'{v}'" for k,v in raw.items()}}


def parse_response(payload: dict, params: dict) -> list[dict]:
    """Kiểm tra signature, observer/frame/radii/corrections và lưới đầy đủ trước dùng."""
    if not isinstance(payload,dict) or payload.get("error"):
        raise HorizonsError(f"API: {str(payload.get('error') if isinstance(payload,dict) else payload)[:600]}")
    signature = payload.get("signature",{})
    if not isinstance(signature,dict) or signature.get("source") != "NASA/JPL Horizons API" or signature.get("version") not in ("1.2","1.3"):
        raise HorizonsError("Signature/version API không được hỗ trợ (cần kiểm tra parser)")
    body = payload.get("result","")
    if not isinstance(body,str) or body.count("$$SOE")!=1 or body.count("$$EOE")!=1:
        raise HorizonsError(f"Phản hồi không có bảng ephemeris: {str(body)[:500]}")
    header,table = body.split("$$SOE")
    table = table.split("$$EOE")[0]
    target = params["COMMAND"].strip("'")
    target_line = re.search(r"Target body name\s*:\s*(.+)",header)
    center_line = re.search(r"Center body name\s*:\s*(.+)",header)
    pole_line = re.search(r"Center pole/equ\s*:\s*(.+)",header)
    if (not target_line or f"({target})" not in target_line[1] or not center_line or "(301)" not in center_line[1]
            or not pole_line or not any(label in pole_line[1] for label in ("MOON_ME","MEAN_ME (high precision)")) or "IAU_MOON" in pole_line[1]
            or "Atmos refraction: NO (AIRLESS)" not in header
            or "Date__(UT)__HR:MN" not in header):
        raise HorizonsError("Header không xác nhận Moon 301 / MOON_ME / target / AIRLESS / UTC")
    radii = re.search(r"Center radii\s*:\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)",header)
    if not radii or any(abs(float(v)-1737.4)>1e-6 for v in radii.groups()):
        raise HorizonsError("Bán kính tham chiếu Horizons không khớp DEM")
    coords = re.search(r"Center geodetic\s*:\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+)",header)
    expected = [float(v) for v in params["SITE_COORD"].strip("'").split(",")]
    if (not coords or abs((float(coords[1])-expected[0]+180)%360-180)>1e-6
            or abs(float(coords[2])-expected[1])>1e-6 or abs(float(coords[3])-expected[2])>1e-5):
        raise HorizonsError("Horizons diễn giải tọa độ/cao độ khác yêu cầu")
    label = next((line for line in reversed(header.splitlines()) if "Date__(UT)__HR:MN" in line), "")
    names = [v.strip() for v in next(csv.reader([label]))]
    try:
        az_index = next(names.index(v) for v in ("Azi_(a-app)","Azimuth_(a-app)") if v in names)
        el_index = next(names.index(v) for v in ("Elev_(a-app)","Elevation_(a-app)") if v in names)
    except (ValueError,StopIteration) as exc:
        raise HorizonsError("Thiếu nhãn Quantity 4 airless AZ/EL") from exc
    rows = []
    try:
        for fields in csv.reader(io.StringIO(table.strip())):
            if not fields or not fields[0].strip():
                continue
            stamp = datetime.strptime(fields[0].strip(),"%Y-%b-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            az, el = float(fields[az_index]),float(fields[el_index])
            if not math.isfinite(az) or not math.isfinite(el) or not 0<=az<360 or not -90<=el<=90:
                raise ValueError("AZ/EL ngoài miền")
            rows.append(dict(time_utc=stamp,az_deg=az,el_deg=el))
    except (ValueError,IndexError) as exc:
        raise HorizonsError(f"Dòng dữ liệu AZ/EL không hợp lệ: {exc}") from exc
    start = datetime.strptime(params["START_TIME"].strip("'"),"%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
    stop = datetime.strptime(params["STOP_TIME"].strip("'"),"%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc)
    step = float(params["STEP_SIZE"].strip("'").split()[0])/60
    expected_times = interval_starts(start,(stop-start).total_seconds()/3600,step)
    if expected_times[-1]+timedelta(hours=step)==stop:
        expected_times.append(stop)
    if [row["time_utc"] for row in rows] != expected_times:
        raise HorizonsError("Ephemeris thiếu/trùng/sai thứ tự timestamp UTC")
    return rows


def query(params: dict, cache: Path, offline: bool = False, timeout_s: float = 45,
          transport: object = None) -> tuple[list[dict],dict]:
    """Cache theo SHA-256 request; response lỗi được lưu riêng, không làm cache hợp lệ."""
    cache.mkdir(parents=True,exist_ok=True)
    key = hashlib.sha256(json.dumps(params,sort_keys=True).encode()).hexdigest()
    path = cache/f"{key}.json"
    if path.exists():
        try:
            saved = json.loads(path.read_text(encoding="utf-8"))
            if saved["request"]!=params:
                raise HorizonsError("Khóa cache không khớp request")
            return parse_response(saved["response"],params),dict(cache_key=key,from_cache=True,path=str(path.resolve()))
        except (KeyError,json.JSONDecodeError,TypeError) as exc:
            raise HorizonsError(f"Cache không hợp lệ: {path}") from exc
    if offline:
        raise HorizonsError(f"Offline: thiếu cache {key}")
    url = ENDPOINT+"?"+urlencode(params)
    payload = None
    try:
        if transport is None:
            with urlopen(url,timeout=timeout_s) as response:
                payload = json.loads(response.read().decode("utf-8"))
        else:
            payload = transport(url,timeout_s)
        rows = parse_response(payload,params)
    except (URLError,OSError,ValueError,TypeError) as exc:
        (cache/f"{key}.error.json").write_text(json.dumps(dict(request=params,error=str(exc),response=payload),indent=2),encoding="utf-8")
        raise HorizonsError(f"Horizons thất bại: {exc}") from exc
    saved = dict(request=params,response=payload,retrieved_at_utc=datetime.now(timezone.utc).isoformat(),url=url)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(saved,indent=2),encoding="utf-8")
    temporary.replace(path)
    return rows,dict(cache_key=key,from_cache=False,path=str(path.resolve()))


def fetch_ephemeris(sites: list[dict],start: datetime,stop: datetime,step_hours: float,
                    observer_height_m: float,radius_m: float,cache: Path,offline: bool=False) -> tuple[list[dict],list[dict]]:
    """Ghép Sun/Earth theo cùng timestamp và cùng observer, không nội suy mẫu thiếu."""
    output, provenance = [], []
    for site in sites:
        bodies = []
        for target in (10,399):
            params = request_parameters(site,target,start,stop,step_hours,observer_height_m,radius_m)
            rows,meta = query(params,cache,offline)
            bodies.append(rows)
            provenance.append(dict(site_id=site["site_id"],target=target,**meta))
        sun,earth = bodies
        if [r["time_utc"] for r in sun] != [r["time_utc"] for r in earth]:
            raise HorizonsError("Lưới Sun/Earth không đồng bộ")
        output.extend(dict(site_id=site["site_id"],time_utc=s["time_utc"],sun_az_deg=s["az_deg"],
                           sun_el_deg=s["el_deg"],earth_az_deg=e["az_deg"],earth_el_deg=e["el_deg"])
                      for s,e in zip(sun,earth))
    return validate_rows("ephemeris",output),provenance
