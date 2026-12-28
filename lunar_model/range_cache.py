"""Cầu HTTP Range chỉ đọc: cache đoạn, kiểm tra byte/ETag, giới hạn truyền tải."""

from concurrent.futures import ThreadPoolExecutor
import hashlib
from http.client import HTTPException
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
import json
from pathlib import Path
import re
from threading import Lock,Thread,get_ident
from urllib.request import Request,urlopen


class RangeCache:
    """Tải các đoạn nhỏ có kiểm chứng; không có đường fallback tải toàn bộ."""

    def __init__(self,metadata: dict,folder: Path,max_transfer_mib: float = 384,
                 block_bytes: int = 256*1024,offline: bool = False):
        if max_transfer_mib<=0 or block_bytes<=0:
            raise ValueError("Ngân sách/block HTTP phải >0")
        self.metadata,self.block_bytes,self.offline = metadata,block_bytes,offline
        identity = json.dumps({k:metadata[k] for k in ("url","etag","content_length_bytes")},sort_keys=True)
        self.folder = folder/hashlib.sha256(identity.encode()).hexdigest()[:20]
        self.folder.mkdir(parents=True,exist_ok=True)
        self.limit = int(max_transfer_mib*1024**2)
        self.charged = 0
        self.cache_hits = 0
        self.lock = Lock()
        self.last_error = None
        self.reported = 0
        self.pool = ThreadPoolExecutor(max_workers=4)

    def block(self,index: int) -> bytes:
        start = index*self.block_bytes
        end = min(start+self.block_bytes,self.metadata["content_length_bytes"])-1
        size = end-start+1
        path = self.folder/f"{start}-{end}.bin"
        digest_path = path.with_suffix(".sha256")
        if path.exists() and digest_path.exists():
            data = path.read_bytes()
            if len(data)!=size or hashlib.sha256(data).hexdigest()!=digest_path.read_text():
                raise ValueError(f"Cache Range hỏng: {path.name}")
            with self.lock:
                self.cache_hits += 1
            return data
        if self.offline:
            raise ValueError(f"Offline: thiếu Range {start}-{end}")
        error = None
        for attempt in range(3):
            with self.lock:
                # Charge requested bytes before transfer, including each retry.
                if self.charged+size>self.limit:
                    raise ValueError("Vượt ngân sách HTTP Range; không tải thêm")
                self.charged += size
            try:
                request = Request(self.metadata["url"],headers={"Range":f"bytes={start}-{end}"})
                with urlopen(request,timeout=45) as response:
                    if (response.status!=206 or response.headers.get("Content-Range")!=
                            f"bytes {start}-{end}/{self.metadata['content_length_bytes']}"):
                        raise ValueError("Server không trả đúng 206/Content-Range")
                    if response.headers.get("ETag")!=self.metadata["etag"]:
                        raise ValueError("ETag nguồn đã thay đổi; dừng ghép các phiên bản")
                    data = response.read(size+1)
                if len(data)!=size:
                    raise ValueError(f"Range thiếu byte: {len(data)}/{size}")
                temporary = path.with_suffix(f".{get_ident()}.tmp")
                temporary.write_bytes(data)
                temporary.replace(path)
                digest_path.write_text(hashlib.sha256(data).hexdigest())
                with self.lock:
                    if self.charged-self.reported>=20*1024**2:
                        print(f"HTTP Range: đã yêu cầu {self.charged/1024**2:.1f} MiB / ngân sách {self.limit/1024**2:g} MiB",flush=True)
                        self.reported = self.charged
                return data
            except (OSError,ValueError,HTTPException) as exc:
                error = exc
        raise ValueError(f"Không lấy đủ Range {start}-{end}: {error}")

    def read_range(self,start: int,end: int) -> bytes:
        if not 0<=start<=end<self.metadata["content_length_bytes"]:
            raise ValueError("Range nằm ngoài nguồn")
        indices = range(start//self.block_bytes,end//self.block_bytes+1)
        parts = list(self.pool.map(self.block,indices))
        data = b"".join(parts)
        offset = start%self.block_bytes
        return data[offset:offset+end-start+1]

    def __enter__(self):
        owner = self
        class Handler(BaseHTTPRequestHandler):
            def log_message(self,*args):
                pass

            def do_HEAD(self):
                self.send_response(200)
                self.send_header("Content-Length",str(owner.metadata["content_length_bytes"]))
                self.send_header("Accept-Ranges","bytes")
                self.send_header("Content-Type","image/tiff")
                self.end_headers()

            def do_GET(self):
                match = re.fullmatch(r"bytes=(\d+)-(\d+)",self.headers.get("Range",""))
                if not match:
                    self.send_error(400,"Single Range required; full-file download disabled")
                    return
                start,end = map(int,match.groups())
                try:
                    data = owner.read_range(start,end)
                    self.send_response(206)
                    self.send_header("Content-Length",str(len(data)))
                    self.send_header("Content-Range",f"bytes {start}-{end}/{owner.metadata['content_length_bytes']}")
                    self.send_header("Content-Type","image/tiff")
                    self.end_headers()
                    self.wfile.write(data)
                except (BrokenPipeError,ConnectionAbortedError,ConnectionResetError):
                    return  # GDAL closed a timed-out local request; verified blocks remain cached.
                except (ValueError,OSError) as exc:
                    owner.last_error = str(exc)
                    try:
                        self.send_error(502,str(exc))
                    except (BrokenPipeError,ConnectionAbortedError,ConnectionResetError):
                        pass
        self.server = ThreadingHTTPServer(("127.0.0.1",0),Handler)
        self.thread = Thread(target=self.server.serve_forever,daemon=True)
        self.thread.start()
        self.url = f"/vsicurl/http://127.0.0.1:{self.server.server_port}/source.TIF"
        return self

    def __exit__(self,*args):
        self.server.shutdown()
        self.server.server_close()
        self.pool.shutdown(wait=True)

    def stats(self) -> dict:
        return dict(requested_bytes_including_retries=self.charged,cache_block_hits=self.cache_hits,
                    transfer_limit_bytes=self.limit,block_bytes=self.block_bytes,
                    cached_bytes=sum(p.stat().st_size for p in self.folder.glob("*.bin")))
