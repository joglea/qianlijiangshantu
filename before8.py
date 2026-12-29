import importlib,subprocess,threading,http.server,functools
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
class Server(http.server.ThreadingHTTPServer):
    def handle_error(self,*args):
        import sys
        if not isinstance(sys.exc_info()[1],ConnectionError):super().handle_error(*args)
with Server(('127.0.0.1',0),functools.partial(Quiet,directory='checks/base7/site')) as s:
    threading.Thread(target=s.serve_forever,daemon=True).start()
    try:subprocess.run(['node','pass8-test.mjs','before',f'http://127.0.0.1:{s.server_port}/'],check=True)
    finally:s.shutdown()
