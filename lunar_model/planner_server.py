"""Local asynchronous planner HTTP API, bound to loopback by default."""

import argparse
import json
import logging
import sys
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from .planning import PlanningService, serialize


class PlannerServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, service):
        super().__init__(address, Handler)
        self.service, self.jobs = service, {}
        self.lock = threading.Lock()
        self.pool = ThreadPoolExecutor(max_workers=1)

    def submit(self, request):
        with self.lock:
            if any(j['status'] in ('queued', 'running') for j in self.jobs.values()):
                return None
            # Bound retained results; clients can export a completed result.
            while len(self.jobs) >= 8:
                del self.jobs[next(iter(self.jobs))]
            key = uuid.uuid4().hex
            self.jobs[key] = dict(job_id=key, status='queued', message='Đang chờ tính toán')
        self.pool.submit(self.run_job, key, request)
        return key

    def run_job(self, key, request):
        def update(**fields):
            with self.lock:
                self.jobs[key].update(fields)
        update(status='running')
        try:
            result = self.service.plan(request, lambda msg: update(message=msg))
            update(status='completed', result=result, message='Đã tính xong')
        except (ValueError, OSError, KeyError, TypeError, OverflowError) as error:
            update(status='failed', error=str(error), message='Không đủ dữ liệu hoặc yêu cầu không tính được')
        except Exception:
            logging.exception('Planner job failed')
            update(status='failed', error='Lỗi tính toán nội bộ; xem log máy chủ, không có kết quả thay thế.')


class Handler(BaseHTTPRequestHandler):
    server: PlannerServer

    def send_json(self, code, data):
        body = json.dumps(data, default=serialize, ensure_ascii=False, allow_nan=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        path = urlparse(self.path).path
        if path == '/api/planner/config':
            return self.send_json(200, self.server.service.config())
        if path.startswith('/api/planner/jobs/'):
            key = path.rsplit('/', 1)[-1]
            with self.server.lock:
                job = dict(self.server.jobs[key]) if key in self.server.jobs else None
            return self.send_json(200 if job else 404, job or {'error': 'Không tìm thấy job hoặc kết quả đã hết hạn'})
        self.send_json(404, {'error': 'Không có endpoint này'})

    def do_POST(self):
        if self.path != '/api/planner/jobs':
            return self.send_json(404, {'error': 'Không có endpoint này'})
        # Browser requests must be JSON; no wildcard CORS is exposed.
        if self.headers.get('Content-Type', '').split(';')[0] != 'application/json':
            return self.send_json(415, {'error': 'Cần Content-Type application/json'})
        try:
            size = int(self.headers.get('Content-Length', '0'))
            if not 0 < size <= 8192:
                return self.send_json(413, {'error': 'Body phải từ 1 đến 8192 byte'})
            self.connection.settimeout(10)
            data = json.loads(self.rfile.read(size))
            request = self.server.service.parse(data)
        except (ValueError, TypeError, OverflowError, OSError) as error:
            return self.send_json(422, {'error': str(error)})
        key = self.server.submit(request)
        if key is None:
            return self.send_json(409, {'error': 'Đang có một tác vụ tính; chờ hoàn tất rồi thử lại'})
        self.send_json(202, {'job_id': key, 'status': 'queued'})


def main():
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, 'reconfigure'):
            stream.reconfigure(encoding='utf-8')
    parser = argparse.ArgumentParser(description='NASA date/hour planner — conditional research model')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--offline', action='store_true', help='Chỉ dùng artifacts/cache, không gọi JPL mới')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    server = PlannerServer(('127.0.0.1', args.port), PlanningService(root, offline=args.offline))
    print(f'Planner API: http://127.0.0.1:{args.port}/api/planner/config', flush=True)
    print('Research/conditional; không phải chứng nhận hạ cánh. Ctrl+C để dừng.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
        server.pool.shutdown(wait=True)


if __name__ == '__main__':
    main()
