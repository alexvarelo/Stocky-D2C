import * as THREE from "three";
import { feature } from "topojson-client";
import landTopology from "world-atlas/land-110m.json";
import { COLORS, neutral, shadows, solid, type SceneBuilder } from "../kit";

const RADIUS = 1.5;
const DOTS = 9000;

/** Financial centres: latitude, longitude. */
const CITIES = {
  newYork: [40.7, -74],
  london: [51.5, -0.1],
  frankfurt: [50.1, 8.7],
  tokyo: [35.7, 139.7],
  hongKong: [22.3, 114.2],
  mumbai: [19, 72.8],
  sydney: [-33.9, 151.2],
  saoPaulo: [-23.5, -46.6],
} satisfies Record<string, [number, number]>;

const ROUTES: [keyof typeof CITIES, keyof typeof CITIES][] = [
  ["newYork", "london"],
  ["frankfurt", "mumbai"],
  ["london", "hongKong"],
  ["hongKong", "tokyo"],
  ["mumbai", "sydney"],
  ["saoPaulo", "newYork"],
  ["saoPaulo", "frankfurt"],
  ["tokyo", "sydney"],
];

function onSphere([lat, lon]: readonly number[], radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/** Paints the continents on a small map and returns a "is this land?" lookup. */
function landLookup() {
  const [w, h] = [720, 360];
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const topology = landTopology as unknown as Parameters<typeof feature>[0];
  const land = feature(topology, topology.objects.land) as unknown as {
    features: { geometry: { type: string; coordinates: number[][][] | number[][][][] } }[];
  };
  ctx.beginPath();
  for (const { geometry } of land.features) {
    const polygons = (geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates) as number[][][][];
    for (const ring of polygons.flat()) {
      ring.forEach(([lon, lat], i) => ctx[i ? "lineTo" : "moveTo"](((lon + 180) / 360) * w, ((90 - lat) / 180) * h));
      ctx.closePath();
    }
  }
  ctx.fill("evenodd");
  const { data } = ctx.getImageData(0, 0, w, h);
  return (lat: number, lon: number) => {
    const x = Math.min(w - 1, Math.floor(((lon + 180) / 360) * w));
    const y = Math.min(h - 1, Math.floor(((90 - lat) / 180) * h));
    return data[(y * w + x) * 4 + 3] > 128;
  };
}

/** Macro and market context: one world economy, with money and news moving between its centres. */
export const buildGlobe: SceneBuilder = () => {
  const root = new THREE.Group();
  const spin = new THREE.Group();
  root.add(spin);

  const ocean = neutral("#eceefa", "#1d2030", { roughness: 0.85, clearcoat: 0.12, clearcoatRoughness: 0.6 });
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(RADIUS, 64, 48), ocean.material));

  const isLand = landLookup();
  const spots: THREE.Vector3[] = [];
  for (let i = 0; i < DOTS; i++) {
    const lat = (Math.asin(1 - (2 * (i + 0.5)) / DOTS) * 180) / Math.PI;
    const lon = mod360(i * 137.50776405) - 180;
    if (lat > -60 && isLand(lat, lon)) spots.push(onSphere([lat, lon], RADIUS + 0.008));
  }
  const land = neutral("#7f86ea", "#8f95f5", { roughness: 0.5, clearcoat: 0 });
  const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0205, 8), land.material, spots.length);
  const placer = new THREE.Object3D();
  spots.forEach((p, i) => {
    placer.position.copy(p);
    placer.lookAt(p.clone().multiplyScalar(2));
    placer.updateMatrix();
    dots.setMatrixAt(i, placer.matrix);
  });
  spin.add(dots);

  const towerMaterial = solid(COLORS.brand, { emissive: COLORS.brand, emissiveIntensity: 0.3 });
  const towerGeometry = new THREE.CylinderGeometry(0.036, 0.036, 1, 16).translate(0, 0.5, 0);
  const towers = Object.values(CITIES).map((city) => {
    const tower = shadows(new THREE.Mesh(towerGeometry, towerMaterial));
    const p = onSphere(city, RADIUS);
    tower.position.copy(p);
    tower.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p.clone().normalize());
    spin.add(tower);
    return tower;
  });

  const lineMaterial = solid(COLORS.teal, { transparent: true, opacity: 0.45 });
  const pulseMaterial = solid(COLORS.teal, { emissive: COLORS.teal, emissiveIntensity: 0.9 });
  const pulseGeometry = new THREE.SphereGeometry(0.046, 16, 12);
  const routes = ROUTES.map(([from, to], i) => {
    const a = onSphere(CITIES[from], RADIUS);
    const b = onSphere(CITIES[to], RADIUS);
    const lift = RADIUS + a.distanceTo(b) * 0.36;
    const mid = (t: number) => a.clone().lerp(b, t).normalize().multiplyScalar(lift);
    const curve = new THREE.CubicBezierCurve3(a, mid(0.28), mid(0.72), b);
    const pulse = new THREE.Mesh(pulseGeometry, pulseMaterial);
    spin.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 48, 0.009, 6), lineMaterial), pulse);
    return { curve, pulse, delay: i * 0.41, seconds: 2.4 + a.distanceTo(b) * 0.5 };
  });

  return {
    root,
    yaw: 0,
    pitch: 0.3,
    frame: [3.7, 3.6],
    centerY: 0,
    still: 1.2,
    update({ time, dark }) {
      ocean.apply(dark);
      land.apply(dark);
      spin.rotation.y = -1.25 + time * 0.12;
      towers.forEach((tower, i) => {
        tower.scale.y = 0.2 + 0.13 * Math.sin(time * 1.1 + i * 1.7);
      });
      routes.forEach(({ curve, pulse, delay, seconds }) => {
        const t = (((time + delay * seconds) / seconds) % 1.25) / 1.0;
        pulse.visible = t <= 1;
        if (t <= 1) {
          curve.getPoint(t, pulse.position);
          pulse.scale.setScalar(Math.sin(t * Math.PI) * 0.7 + 0.45);
        }
      });
    },
  };
};

function mod360(x: number) {
  return ((x % 360) + 360) % 360;
}
