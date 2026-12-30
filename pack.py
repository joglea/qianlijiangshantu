from pathlib import Path
import sys
import zipfile, hashlib, tempfile, subprocess, json, http.server, threading, functools
base=Path(__file__).resolve().parent
archive=base/'千里江山图-第二十六版-静态网页.zip'
# Keep the preview available during inspection. Build a clean asset set
# separately so intermediate Vite bundles never enter a release archive.
with tempfile.TemporaryDirectory(dir=base/'checks') as tmp:
    site=base/'dist'
    if '--fresh' in sys.argv:
        site=Path(tmp)/'site'
        subprocess.run(['node','--input-type=module','-e',
                        "import {build} from 'vite'; await build({build:{outDir:process.argv[1]}})",
                        str(site)],check=True,cwd=base)
        for item in (site/'assets').glob('*'):
            if item.is_file():
                assert item.read_bytes()==(base/'dist'/'assets'/item.name).read_bytes(),item
    with zipfile.ZipFile(archive,'w') as z:
        for f in sorted(site.rglob('*')):
            if f.is_file():
                z.write(f,f.relative_to(site),compress_type=zipfile.ZIP_STORED if f.suffix=='.gsp' else zipfile.ZIP_DEFLATED)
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
