"""Preview the static build with the same error page and WASM type as Netlify."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"


class Preview(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE), **kwargs)

    def guess_type(self, path):
        if path.endswith(".wasm"):
            return "application/wasm"
        return super().guess_type(path)

    def list_directory(self, path):
        self.send_error(404)

    def send_error(self, code, message=None, explain=None):
        if code != 404 or not (SITE / "404.html").is_file():
            return super().send_error(code, message, explain)
        data = (SITE / "404.html").read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "3000"))
    with ThreadingHTTPServer(("127.0.0.1", port), Preview) as server:
        print(f"PlayingMonkey is running at http://127.0.0.1:{port}", flush=True)
        server.serve_forever()
