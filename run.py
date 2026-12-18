"""Serve the dashboard on localhost with byte-range support for video seeking."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
PORT = 8766


class DashboardHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        self.bytes_left = None
        path = urlsplit(self.path).path
        if path == '/':
            self.send_response(302)
            self.send_header('Location', '/dashboard/')
            self.end_headers()
            return None

        range_header = self.headers.get('Range')
        if not range_header or not path.endswith('.mp4'):
            return super().send_head()

        file_path = Path(self.translate_path(self.path))
        if not file_path.is_file():
            return super().send_head()
        size = file_path.stat().st_size
        match = re.fullmatch(r'bytes=(\d*)-(\d*)', range_header)
        if match and any(match.groups()):
            start_text, end_text = match.groups()
            if start_text:
                start = int(start_text)
                end = min(int(end_text), size - 1) if end_text else size - 1
            else:
                start, end = max(0, size - int(end_text)), size - 1
            if 0 <= start <= end < size:
                stream = file_path.open('rb')
                stream.seek(start)
                self.bytes_left = end - start + 1
                self.send_response(206)
                self.send_header('Content-Type', 'video/mp4')
                self.send_header('Accept-Ranges', 'bytes')
                self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
                self.send_header('Content-Length', str(self.bytes_left))
                self.end_headers()
                return stream

        self.send_response(416)
        self.send_header('Content-Range', f'bytes */{size}')
        self.send_header('Content-Length', '0')
        self.end_headers()
        return None

    def copyfile(self, source, outputfile):
        if self.bytes_left is None:
            return super().copyfile(source, outputfile)
        while self.bytes_left:
            data = source.read(min(self.bytes_left, 64 * 1024))
            if not data:
                break
            outputfile.write(data)
            self.bytes_left -= len(data)


if __name__ == '__main__':
    handler = partial(DashboardHandler, directory=str(ROOT))
    with ThreadingHTTPServer(('127.0.0.1', PORT), handler) as server:
        print(f'http://127.0.0.1:{PORT}/dashboard/', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
