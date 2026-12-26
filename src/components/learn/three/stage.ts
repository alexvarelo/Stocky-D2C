import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { TrackId } from "@/content/learn";
import { ICONS } from "./icons";
import { clamp01, lerp, type IconAnimation } from "./kit";

/*
 * One WebGL renderer draws every course icon and copies the result to each 2D canvas on the page.
 * Browsers only allow a few WebGL contexts, and this way five cards cost one.
 */

const FOV = 26;
const MAX_PIXEL_RATIO = 2;

interface PreparedScene {
  scene: THREE.Scene;
  icon: IconAnimation;
  root: THREE.Group;
  part: (_name: string) => THREE.Object3D;
  camera: THREE.PerspectiveCamera;
  wall: THREE.ShadowMaterial;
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
  prepared: PreparedScene;
  yaw: number;
  pitch: number;
  time: number;
  dirty: boolean;
}

let renderer: THREE.WebGLRenderer | null = null;
let environment: THREE.Texture | null = null;
const prepared = new Map<TrackId, Promise<PreparedScene>>();
const views = new Set<LiveView>();
let frameId = 0;
let lastTime = 0;

/** A photo studio: large soft lights in a pale room, for long clean highlights on the vinyl. */
function studio(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(
    new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: "#8d90a0", side: THREE.BackSide })),
  );
  const softbox = (x: number, y: number, z: number, w: number, h: number, power: number) => {
    const light = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }),
    );
    light.position.set(x, y, z);
    light.lookAt(0, 0, 0);
    scene.add(light);
  };
  softbox(-4, 6, 4, 5, 3.5, 9);
  softbox(6, 2, 3, 1.6, 6, 4);
  softbox(-7, -1, 1, 2, 5, 2.5);
  softbox(0, -7, 2, 8, 4, 1.2);
  return scene;
}

/** Throws when the browser has no WebGL; the caller then shows the plain icon. */
function getRenderer(): THREE.WebGLRenderer {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: "low-power" });
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;
  const pmrem = new THREE.PMREMGenerator(renderer);
  environment = pmrem.fromScene(studio(), 0.02).texture;
  pmrem.dispose();
  return renderer;
}

/** Soft vinyl. The dark creases come baked in the vertex colours of the model. */
function vinyl(original: THREE.MeshStandardMaterial): THREE.Material {
  if (original.name === "glass") {
    return new THREE.MeshPhysicalMaterial({
      color: "#dfe6ff",
      roughness: 0.04,
      transparent: true,
      opacity: 0.32,
      iridescence: 1,
      iridescenceIOR: 1.5,
      iridescenceThicknessRange: [180, 520],
      clearcoat: 1,
      clearcoatRoughness: 0.03,
      depthWrite: false,
    });
  }
  return new THREE.MeshPhysicalMaterial({
    color: original.color,
    vertexColors: true,
    roughness: 0.42,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22,
  });
}

async function build(trackId: TrackId): Promise<PreparedScene> {
  const icon = ICONS[trackId];
  const { scene: root } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(icon.model);
  const parts = new Map<string, THREE.Object3D>();
  root.traverse((o) => {
    parts.set(o.name, o);
    if (!(o instanceof THREE.Mesh)) return;
    o.material = vinyl(o.material);
    const isGlass = o.material.transparent;
    o.castShadow = !isGlass;
    o.receiveShadow = !isGlass;
  });

  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 1.15;
  const key = new THREE.DirectionalLight("#ffffff", 2.1);
  key.position.set(-2.4, 4, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.radius = 22;
  key.shadow.blurSamples = 25;
  key.shadow.normalBias = 0.03;
  key.shadow.bias = -0.0006;
  Object.assign(key.shadow.camera, { left: -3.4, right: 3.4, top: 3.4, bottom: -3.4, near: 1, far: 16 });

  // The icon floats in front of a wall that only shows its shadow.
  const wall = new THREE.ShadowMaterial({ opacity: 0.2 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), wall);
  plane.position.z = -1.45;
  plane.receiveShadow = true;
  scene.add(key, plane, root);

  const part = (name: string) => {
    const found = parts.get(name);
    if (!found) throw new Error(`The ${trackId} icon has no part called ${name}`);
    return found;
  };
  return { scene, icon, root, part, camera: new THREE.PerspectiveCamera(FOV, 1, 0.1, 60), wall };
}

function prepare(trackId: TrackId): Promise<PreparedScene> {
  let ready = prepared.get(trackId);
  if (!ready) {
    ready = build(trackId);
    prepared.set(trackId, ready);
    ready.catch(() => prepared.delete(trackId)); // So the next visit tries again.
  }
  return ready;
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

  const { scene, icon, root, part, camera, wall } = view.prepared;
  const time = view.still ? icon.still : view.time;
  icon.animate(part, time);
  // It hangs in the air: a slow drift on top of the resting angle.
  const drift = view.still ? 0 : 1;
  root.position.y = Math.sin(time * 1.3) * 0.045 * drift;
  root.rotation.set(icon.tilt[0] + view.pitch, icon.tilt[1] + view.yaw + Math.sin(time * 0.6) * 0.09 * drift, 0);
  wall.opacity = view.dark ? 0.5 : 0.17;

  // Move back until the whole icon fits, whatever the shape of the canvas.
  const aspect = width / height;
  const half = Math.tan((FOV * Math.PI) / 360);
  camera.aspect = aspect;
  camera.position.z = Math.max(icon.frame[1] / 2 / half, icon.frame[0] / 2 / half / aspect) + 1;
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
  // The first timestamp can also be slightly older than the start.
  const delta = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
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
export async function mountScene(initial: SceneView) {
  getRenderer();
  const view: LiveView = { ...initial, prepared: await prepare(initial.trackId), yaw: initial.turn.yaw, pitch: initial.turn.pitch, time: 0, dirty: true };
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
