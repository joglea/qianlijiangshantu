"""Pack the offline comparison separately from full-site acceptance."""
from pathlib import Path
import hashlib
import json
import zipfile

base = Path(__file__).resolve().parents[2]
root = base / "checks/v26"
page = root / "验收报告.html"
data = json.loads((root / "visual.json").read_bytes())
assert data["visualOnly"] and data["visualPassed"] and not data["passed"]
assert json.dumps("visualOnly") + ":true" in page.read_text(encoding="utf8")
offline = json.loads((root / "offline.json").read_bytes())
assert offline["passed"] and offline["views"] == 1820
files = set()
for version in ["v25", "v26"]:
    for view in ["solo", "orbit"]:
        files.update((base / "checks" / version / ("after-" + view)).glob("*.jpg"))
for key, views in data["angles"].items():
    files.add(base / "public/register/peaks" / f"M-{key}-source.webp")
    for view in ["front", *views]:
        files.add(root / "after" / f"M-{key}-{view}.jpg")
for label in ["before", "after"]:
    files.update((root / (label + "-motion")).glob("*.jpg"))
    files.update(root.glob(label + "-turn-*.jpg"))
assert len(files) == offline["views"]
report = base / "千里江山图-第二十六版-专项对照.zip"
with zipfile.ZipFile(report, "w") as z:
    z.writestr("index.html", '<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=checks/v26/验收报告.html"><a href="checks/v26/验收报告.html">打开离线对照</a>')
    for path in sorted(files | {page}):
        z.write(path, path.relative_to(base), compress_type=zipfile.ZIP_DEFLATED if path == page else zipfile.ZIP_STORED)
with zipfile.ZipFile(report) as z:
    assert z.testzip() is None and len(z.namelist()) == len(files) + 2

site = base / "千里江山图-第二十六版-静态网页.zip"
dist = base / "dist"
local = {p.relative_to(dist).as_posix(): p for p in dist.rglob("*") if p.is_file()}
with zipfile.ZipFile(site) as z:
    assert set(z.namelist()) == set(local)
    for key, path in local.items():
        assert z.read(key) == path.read_bytes(), key

result = {"siteFiles":len(local), "visualImages":len(files), "fullAcceptance":False, "files": {}}
for archive in (report, site):
    with archive.open("rb") as f:
        result["files"][archive.name] = {
            "bytes":archive.stat().st_size, "sha256":hashlib.file_digest(f,"sha256").hexdigest()
        }
(root / "visual-delivery.json").write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
print(result)
