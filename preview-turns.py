"""Capture v9 geometry against the existing gallery without touching a running preview."""
import subprocess,threading,http.server,sys
from pathlib import Path
class Site(http.server.SimpleHTTPRequestHandler):
    def translate_path(self,path):
        route=Path(super().translate_path(path)).relative_to(Path.cwd())
        return str((Path('public') if route.parts and route.parts[0] in ('register','atlas') else Path('dist'))/route)
    def log_message(self,*args):pass
class Server(http.server.ThreadingHTTPServer):
    def handle_error(self,*args):
        if not isinstance(sys.exc_info()[1],ConnectionError):super().handle_error(*args)
with Server(('127.0.0.1',0),Site) as s:
    threading.Thread(target=s.serve_forever,daemon=True).start()
    try:subprocess.run(['node','turn-proof.mjs','after',f'http://127.0.0.1:{s.server_port}/',*sys.argv[1:]],check=True)
    finally:s.shutdown()
