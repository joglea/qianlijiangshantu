import "./style.css";
import { start, reportFailure } from "../valley/controller.js";
import { buildTerrain } from "./terrain.js";
import { populate } from "./village.js";
import { left, right } from "./relief.js";
import { clamp, height, S } from "../valley/survey.js";
import { opening } from "../valley/view.js";
import * as T from "three";
const $ = (id) => document.getElementById(id);
const titles = [
  "水村初见",
  "松岸泊舟",
  "溪山叠瀑",
  "长桥卧波",
  "群岭回溪",
  "烟渚行舟",
  "青峦林麓",
  "云起千峰",
  "远帆归浦",
  "平湖渔隐",
  "沙汀落雁",
  "曲桥归岫",
];
const part = (x) =>
  clamp(11 - Math.floor((x + 6000) / ((0.435 * 39974) / 12)), 0, 11);
function centered(x, span = 696) {
  return {
    ...opening(),
    target: new T.Vector3(clamp(x, left, right), height(348, 0), 0),
    span,
  };
}
function panel(i) {
  const x = ((39974 * (11.5 - i)) / 12) * 0.435 - 6000;
  return centered(clamp(x, left + 440, right - 440));
}
function route(land, hamlet, { pose, spot }) {
  const destinations = [];
  const add = (name, key, p, g = "sights") =>
    destinations.push([name, key, p, g]);
  add("云起千峰", "home", opening());
  add("山谷背面", "rear", pose(875, 135, -80, 180, 23, 696));
  add("高空俯览", "sky", pose(812, 65, 0, -17, 73, 1492));
  add(
    "一览全卷",
    "all",
    centered(
      (left + right) / 2,
      (((right - left) * innerHeight) / innerWidth) * 1.03,
    ),
  );
  for (const [name, key, dy, yaw, tilt, span] of [
    ["高崖双瀑", "V-0801", 0, 4, 15, 98],
    ["飞瀑曲桥", "Q-0801", -2, 14, 17, 103],
    ["山腰小屋", "H-0806", 9, -22, 20, 65],
    ["江上长桥", "Q-0401", 13, -6, 23, 274],
    ["水村人家", "H-0110", 7, 16, 29, 86],
    ["曲桥归岫", "Q-1201", 5, -22, 23, 121],
    ["江上桅舟", "B-0201", 8, 28, 15, 65],
    ["溪口磨坊", "L-0801", 8, -12, 19, 72],
  ])
    if (hamlet.spots[key]) add(name, key, spot(key, dy, yaw, tilt, span));
  titles.forEach((name, i) => add(name, "part" + (i + 1), panel(i), "panels"));
  for (const m of land.model.peaks) {
    const {
      crest: [x, y, z],
    } = land.peaks.get(m.id).userData;
    const span = clamp(Math.max(m.box[3] * 0.85, m.box[2] * 0.55), 56, 236);
    add(
      m.name,
      m.id,
      { ...pose(x, y - 0.16 * span, z, 0, 25, span), mountain: m.id },
      "peaks",
    );
  }
  for (const o of land.objects) {
    if (hamlet.spots[o.id] && !destinations.some((d) => d[1] === o.id)) {
      add(
        o.name,
        o.id,
        spot(
          o.id,
          o.type === "H" ? o.h * 0.4 : 4,
          9,
          21,
          clamp(o.w * 1.9, 42, 303),
        ),
        "object",
      );
    }
  }
  const stops = titles.map((_, i) => panel(i));
  const stamps = stops.map((_, i) => (i * 30) / (stops.length - 1));
  return { destinations, stops, stamps };
}
function attach(destinations, visit, get, select, land) {
  let group = "sights";
  function list() {
    const query = $("find").value.trim().toLowerCase();
    const entries = destinations.filter(([name, id, , kind]) =>
      query ? (name + id).toLowerCase().includes(query) : kind === group,
    );
    $("destinations").replaceChildren();
    for (const [i, [name, id, p, kind]] of entries.entries()) {
      const b = document.createElement("button");
      b.dataset.id = id;
      const tag = document.createElement("small");
      tag.textContent = ["peaks", "object"].includes(kind)
        ? id
        : String(i + 1).padStart(2, "0");
      b.append(tag, name);
      b.onclick = () => visit(id);
      $("destinations").append(b);
    }
    if (!entries.length) $("destinations").textContent = "未找到对应地标";
    for (const b of $("kinds").children)
      b.setAttribute("aria-pressed", b.dataset.group === group && !query);
    $("destinations").scrollTop = 0;
  }
  for (const b of $("kinds").children)
    b.onclick = () => {
      group = b.dataset.group;
      $("find").value = "";
      list();
    };
  $("find").oninput = list;
  $("find").onkeydown = (e) => {
    if (e.key === "Enter") $("destinations").querySelector("button")?.click();
  };
  list();
  for (let i = 0; i < 10; i++) {
    const { left: x, w } = land.model.pages[i],
      tile = land.pages[i].image.cloneNode();
    tile.style.left = ((x - 1880) / 37414) * 100 + "%";
    tile.style.width = (w / 37414) * 100 + "%";
    tile.style.clipPath =
      "inset(0 " +
      (i === 9 ? 0 : (65 / w) * 100) +
      "% 0 " +
      (66 / w) * 100 +
      "%)";
    tile.alt = "";
    $("pages").append(tile);
  }
  function pan(x) {
    const p = centered(x);
    select(p, titles[part(p.target.x)]);
  }
  $("panScroll").oninput = (e) =>
    pan(left + ((right - left) * +e.target.value) / 10000);
  $("backPart").onclick = () =>
    pan((get().eye || get().target).x - (0.8 * 696 * innerWidth) / innerHeight);
  $("nextPart").onclick = () =>
    pan((get().eye || get().target).x + (0.8 * 696 * innerWidth) / innerHeight);
}
function reference(s) {
  return centered((s.eye || s.target).x, Math.max(696, s.span));
}
function split(s) {
  const scale = innerHeight / s.span;
  Object.assign($("pages").style, {
    width: (right - left) * scale + "px",
    height: 696 * scale + "px",
    left: innerWidth / 2 - (s.target.x - left) * scale + "px",
    top: innerHeight / 2 - 348 * scale + "px",
  });
}
function follow(s, time, run) {
  const x = (s.eye || s.target).x;
  const t = clamp((x - left) / (right - left));
  const area = clamp(
    (s.span * innerWidth) / innerHeight / (right - left),
    0.012,
    1,
  );
  $("panScroll").value = String(Math.round(10000 * t));
  $("eyeBox").style.left = clamp(t - area / 2, 0, 1 - area) * 100 + "%";
  $("eyeBox").style.width = area * 100 + "%";
  $("chapter").textContent = titles[part(x)];
  if (run) $("where").textContent = titles[part(x)];
}
start({
  buildTerrain,
  populate,
  route,
  scroll: { left, right, reference, split, attach, follow },
}).catch(reportFailure);
