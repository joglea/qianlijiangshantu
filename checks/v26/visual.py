"""Pack an independently usable visual comparison or full acceptance report."""
from pathlib import Path
import hashlib
import json
import zipfile
import argparse

base = Path(__file__).resolve().parents[2]
root = base / "checks/v26"
page = root / "验收报告.html"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--full", action="store_true", help="require the complete site regression report")
full = parser.parse_args().full
data = json.loads((root / ("inspection.json" if full else "visual.json")).read_bytes())
assert data["visualPassed"] and data["passed"] == full and data["visualOnly"] != full
html = page.read_text(encoding="utf8")
# Verify that the HTML embeds this run, including the individual measurements.
embedded, _ = json.JSONDecoder().raw_decode(html.split("const report = ", 1)[1])
assert all(embedded[key] == value for key, value in data.items())
if full:
    assert data["falls"] == 11 and data["seconds"] > 0
    assert data["texture"]["same"] == 128 and data["macro"]["better"] == 127
    assert len(data["reverse"][1]["routes"]) == 6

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
name = "离线验收" if full else "专项对照"
report = base / f"千里江山图-第二十六版-{name}.zip"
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

result = {"siteFiles":len(local), "visualImages":len(files), "fullAcceptance":full, "files": {}}
for archive in (report, site):
    with archive.open("rb") as f:
        result["files"][archive.name] = {
            "bytes":archive.stat().st_size, "sha256":hashlib.file_digest(f,"sha256").hexdigest()
        }
(root / ("report-delivery.json" if full else "visual-delivery.json")).write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
print(result)
