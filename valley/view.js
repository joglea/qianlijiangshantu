import * as T from "three";
import { smooth, mix, S, height } from "./survey.js";
import paper from "./silk.frag?raw";
export const flyLens = 1 / (2 * Math.tan((51 * Math.PI) / 360));
export function orbitDistance(s) {
  const k = s.fixedLens ? 1 / flyLens : (1 - smooth(50, 696, s.span)) / 1.5;
  return s.span / Math.max(1e-5, mix(k, 1 / flyLens, s.dolly || 0));
}
export function createView(canvas, scroll = false) {
  const r = new T.WebGLRenderer({
    canvas,
    antialias: false,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  r.outputColorSpace = T.LinearSRGBColorSpace;
  const scene = new T.Scene();
  scene.background = new T.Color(0);
  const ortho = new T.OrthographicCamera(
    -1,
    1,
    1,
    -1,
    0.1,
    scroll ? 42000 : 12000,
  );
  const cam = new T.PerspectiveCamera(44, 1, 0.14, 10600);
  const buffer = new T.WebGLRenderTarget(1, 1, {
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const u = {
    image: { value: buffer.texture },
    zmap: { value: buffer.depthTexture },
    pixel: { value: new T.Vector2() },
    lens: { value: new T.Vector4() },
    t: { value: 0 },
    air: { value: 1 },
    ink: { value: 1 },
  };
  const post = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      vertexShader:
        "varying vec2 st; void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: paper,
      defines: scroll ? { FULL_SCROLL: 1 } : {},
      uniforms: u,
      depthTest: false,
      depthWrite: false,
    }),
  );
  post.frustumCulled = false;
  const flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let camera = ortho;
  const look = new T.Vector3();
  const resize = () => {
    const ratio = Math.min(
      Math.max(1, devicePixelRatio),
      r.capabilities.maxTextureSize / Math.max(innerWidth, innerHeight),
    );
    const w = Math.round(innerWidth * ratio),
      h = Math.round(innerHeight * ratio);
    r.setSize(w, h, false);
    buffer.setSize(w, h);
    u.pixel.value.set(1 / w, 1 / h);
  };
  resize();
  addEventListener("resize", resize);
  function project(s) {
    const { target, yaw, tilt, span, eye } = s;
    const f = Math.cos(tilt);
    look.set(Math.sin(yaw) * f, Math.sin(tilt), Math.cos(yaw) * f);
    let d = eye ? 1 : orbitDistance(s);
    const aspect = innerWidth / innerHeight;
    if (!eye && span / d < 0.0001) {
      d = scroll ? 20500 : 4600;
      camera = ortho;
      const b = 0.5 * span;
      Object.assign(ortho, {
        left: -b * aspect,
        right: b * aspect,
        top: b,
        bottom: -b,
      });
    } else {
      camera = cam;
      if (!eye) d = Math.max(d, s.clearance ?? 0);
      cam.fov = eye
        ? s.fov || 51
        : (2 * Math.atan(span / (2 * d)) * 180) / Math.PI;
      cam.aspect = aspect;
      cam.far = d + 8500;
      cam.near = Math.max(0.12, d - 4900);
    }
    camera.updateProjectionMatrix();
    if (eye) camera.position.copy(eye);
    else camera.position.copy(target).addScaledVector(look, d);
    camera.lookAt(eye ? eye.clone().sub(look) : target);
    camera.updateMatrixWorld(true);
    // Fade to the same atmospheric datum across the dolly and flight boundary.
    const fly = eye || s.fixedLens ? 1 : s.dolly || 0;
    const airRef = camera.position.y * 0.69;
    u.lens.value.set(
      camera.near,
      camera.far,
      mix(d, airRef, fly),
      camera === ortho ? 1 : 0,
    );
    u.ink.value = mix(0.38 + 0.62 * smooth(24, 440, span), 0.62, fly);
    u.air.value = s.air === false ? 0 : 1;
    return camera;
  }
  function draw(s, clock) {
    project(s);
    u.t.value = clock;
    r.setRenderTarget(buffer);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.render(post, flat);
  }
  return {
    r,
    scene,
    project,
    draw,
    get camera() {
      return camera;
    },
  };
}
export function opening() {
  return {
    target: new T.Vector3(innerWidth < 700 ? 894 : 795, height(348, 0), 0),
    yaw: 0,
    tilt: Math.asin(S),
    span: 696,
  };
}
