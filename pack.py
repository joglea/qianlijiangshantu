from pathlib import Path
import zipfile, hashlib, tempfile, subprocess, json, http.server, threading, functools
base=Path(__file__).resolve().parent
archive=base/'千里江山图-第十九版-静态网页.zip'
with zipfile.ZipFile(archive,'w') as z:
    for f in sorted((base/'dist').rglob('*')):
        if f.is_file():
            z.write(f,f.relative_to(base/'dist'),compress_type=zipfile.ZIP_STORED if f.suffix=='.gsp' else zipfile.ZIP_DEFLATED)
class Server(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass
    def copyfile(self,source,outputfile):
        # Chromium cancels in-flight thumbnail reads when leaving a gallery.
        try:super().copyfile(source,outputfile)
        except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError):return
with tempfile.TemporaryDirectory(dir=base/'checks') as folder:
    root=Path(folder)/'art'/'landscape'
    with zipfile.ZipFile(archive) as src:
        assert src.testzip() is None
        src.extractall(root)
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Server,directory=folder)) as httpd:
        thread=threading.Thread(target=httpd.serve_forever,daemon=True)
        thread.start()
        path=f'http://127.0.0.1:{httpd.server_port}/art/landscape/'
        try:
            subprocess.run(['node','static.mjs',path],check=True,cwd=base)
        finally:
            httpd.shutdown()
            thread.join()
data={'sha256':hashlib.sha256(archive.read_bytes()).hexdigest(),'size':archive.stat().st_size}
(base/'checks/package.json.txt').write_text(json.dumps(data,indent=2))
print(data)
