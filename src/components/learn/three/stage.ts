import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { TrackId } from "@/content/learn";
import { clamp01, lerp, type SceneBuilders, type TrackSceneModel } from "./kit";
import { buildCandles } from "./scenes/candles";
import { buildGlobe } from "./scenes/globe";
import { buildOutcomes } from "./scenes/outcomes";
import { buildShares } from "./scenes/shares";
import { buildWaterfall } from "./scenes/waterfall";

/*
 * One WebGL renderer draws every course scene and copies the result to each 2D canvas on the page.
 * Browsers only allow a few WebGL contexts, and this way five cards cost one.
 */

const BUILDERS: SceneBuilders = {
  "fundamentals-basics": buildShares,
  "fundamental-analysis": buildWaterfall,
  "technical-analysis": buildCandles,
  "macro-market": buildGlobe,
  "risk-psychology": buildOutcomes,
};

const FOV = 26;
const MAX_PIXEL_RATIO = 2;

interface PreparedScene {
  scene: THREE.Scene;
  model: TrackSceneModel;
  camera: THREE.PerspectiveCamera;
  floor: THREE.ShadowMaterial;
}

export interface SceneView {
  canvas: HTMLCanvasElement;
  trackId: TrackId;
  dark: boolean;
  /** Draws one still picture instead of moving. */
  still: boolean;
  visible: boolean;
  /** Where the pointer or a drag wants the scene turned, in radians. */
  turn: { yaw: number; pitch: number };
}

interface LiveView extends SceneView {
  yaw: number;
  pitch: number;
  time: number;
  dirty: boolean;
}

let renderer: THREE.WebGLRenderer | null = null;
let environment: THREE.Texture | null = null;
const prepared = new Map<TrackId, PreparedScene>();
const views = new Set<LiveView>();
let frameId = 0;
let lastTime = 0;

/** Throws when the browser has no WebGL; the caller then shows the plain icon. */
function getRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return renderer;
}

function prepare(trackId: TrackId): PreparedScene {
  const ready = prepared.get(trackId);
  if (ready) return ready;
  const model = BUILDERS[trackId]();
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.55;

  const key = new THREE.DirectionalLight("#ffffff", 2.3);
  key.position.set(-3.2, 6.5, 4.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 5;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -3.6, right: 3.6, top: 4.2, bottom: -3.2, near: 0.5, far: 16 });
  const rim = new THREE.DirectionalLight("#9aa0ff", 0.9);
  rim.position.set(4, 2.5, -4);
  scene.add(key, rim, model.root);

  const floor = new THREE.ShadowMaterial({ opacity: 0.16 });
  if (model.floorY !== undefined) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), floor);
    plane.position.y = model.floorY;
    plane.receiveShadow = true;
    scene.add(plane);
  }

  const result = { scene, model, camera: new THREE.PerspectiveCamera(FOV, 1, 0.1, 60), floor };
  prepared.set(trackId, result);
  return result;
}

function drawView(view: LiveView, gl: THREE.WebGLRenderer) {
  const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
  const width = Math.round(view.canvas.clientWidth * ratio);
  const height = Math.round(view.canvas.clientHeight * ratio);
  if (!width || !height) return;
  if (view.canvas.width !== width || view.canvas.height !== height) {
    view.canvas.width = width;
    view.canvas.height = height;
  }

  const { scene, model, camera, floor } = prepare(view.trackId);
  model.update({ time: view.still ? model.still : view.time, dark: view.dark });
  model.root.rotation.y = model.yaw + view.yaw;
  floor.opacity = view.dark ? 0.5 : 0.16;

  // Move back until the whole scene fits, whatever the shape of the canvas.
  const aspect = width / height;
  const half = Math.tan((FOV * Math.PI) / 360);
  const distance = Math.max(model.frame[1] / 2 / half, model.frame[0] / 2 / half / aspect) + 1;
  const pitch = Math.min(1.2, Math.max(-0.05, model.pitch + view.pitch));
  camera.aspect = aspect;
  camera.position.set(0, model.centerY + Math.sin(pitch) * distance, Math.cos(pitch) * distance);
  camera.lookAt(0, model.centerY, 0);
  camera.updateProjectionMatrix();

  gl.setSize(width, height, false);
  gl.render(scene, camera);
  const ctx = view.canvas.getContext("2d");
  ctx?.clearRect(0, 0, width, height);
  ctx?.drawImage(gl.domElement, 0, 0);
}

function tick(now: number) {
  frameId = requestAnimationFrame(tick);
  // After a pause (hidden tab, scrolled away) continue from where it was instead of jumping.
  const delta = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!renderer) return;
  let moving = false;
  for (const view of views) {
    if (!view.visible) continue;
    if (view.still && !view.dirty) continue;
    moving = true;
    const follow = view.still ? 1 : clamp01(delta * 6);
    view.yaw = lerp(view.yaw, view.turn.yaw, follow);
    view.pitch = lerp(view.pitch, view.turn.pitch, follow);
    view.time += delta;
    view.dirty = false;
    drawView(view, renderer);
  }
  if (!moving) stop();
}

function start() {
  if (frameId) return;
  lastTime = performance.now();
  frameId = requestAnimationFrame(tick);
}

function stop() {
  cancelAnimationFrame(frameId);
  frameId = 0;
}

/** Puts a course scene on a canvas. Returns functions to change and to remove it. */
export function mountScene(initial: SceneView) {
  getRenderer();
  const view: LiveView = { ...initial, yaw: initial.turn.yaw, pitch: initial.turn.pitch, time: 0, dirty: true };
  views.add(view);
  start();
  return {
    update(changes: Partial<Omit<SceneView, "canvas" | "trackId">>) {
      Object.assign(view, changes);
      view.dirty = true;
      start();
    },
    unmount() {
      views.delete(view);
      if (views.size === 0) stop();
    },
  };
}
