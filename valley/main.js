import { buildTerrain } from "./terrain.js";
import { populate } from "./village.js";
import { start, reportFailure } from "./controller.js";
function route(land, hamlet, { pose, opening, spot }) {
  function summit(id, yaw, tilt, span) {
    const p = land.peaks.get(id).geometry.attributes.position;
    return pose(p.getX(0), p.getY(0) - span * 0.2, p.getZ(0), yaw, tilt, span);
  }
  const destinations = [
    ["群山主峰", "M-0801", summit("M-0801", 11, 26, 232)],
    ["左侧石峰", "M-0802", summit("M-0802", -32, 34, 155)],
    ["近景蓝峰", "M-0803", summit("M-0803", 34, 22, 174)],
    ["水畔小山", "M-0906", summit("M-0906", 6, 21, 106)],
    ["山腰小屋", "H-0806", spot("H-0806", 11, -31, 16, 64)],
    ["高崖双瀑", "V-0801", spot("V-0801", 0, 5, 15, 94)],
    ["飞瀑曲桥", "Q-0801", spot("Q-0801", -3, 13, 16, 87)],
    ["磨坊水轮", "L-0801", spot("L-0801", 7, -8, 24, 64)],
    ["山谷背面", "rear", pose(825, 138, -139, 180, 23, 556)],
    ["高空俯览", "sky", pose(790, 95, 0, -20, 72, 1150)],
  ];
  const stops = [
    opening(),
    pose(950, 215, -239, -22, 24, 420),
    destinations[0][2],
    pose(937, 171, 80, 18, 36, 333),
    destinations[5][2],
    destinations[6][2],
    pose(735, 131, 234, 55, 41, 577),
    destinations[8][2],
    pose(820, 167, -95, 281, 39, 716),
    { ...opening(), yaw: 2 * Math.PI },
  ];
  const stamps = [0, 3, 6, 10, 13, 16, 20, 24, 27, 30];
  return { destinations, stops, stamps };
}
start({ buildTerrain, populate, route }).catch(reportFailure);
