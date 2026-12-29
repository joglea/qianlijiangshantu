"""Run comparison with a locally archived, already extracted build of v6."""
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from subprocess import run
from pathlib import Path
class OldBuild(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory='checks/base6/site',**kwargs)
    def log_message(self,*args):pass
class QuietServer(ThreadingHTTPServer):
    def handle_error(self,*args):
        import sys
        if not isinstance(sys.exc_info()[1],ConnectionError):super().handle_error(*args)
if __name__=='__main__':
    assert Path('checks/base6/site/index.html').exists()
    with QuietServer(('127.0.0.1',0),OldBuild) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        try:run(['node','compare-contact.mjs',f'http://127.0.0.1:{server.server_port}/'],check=True)
        finally:server.shutdown()
