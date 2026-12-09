/**
 * 3D scenes (three.js). A scene is an ordinary element carrying
 * `data-sf-3d="<shape>"` (props.sceneShape) plus optional colour, model URL
 * and spin speed. A small runtime, shipped with every output language, gives
 * each such element a WebGL canvas: the generated markup stays plain HTML and
 * the design ⇄ code round trip is unchanged.
 */
import type { Page, Project } from "./schema";

export const THREE_VERSION = "0.187.0";

export const SCENE_SHAPES = ["cube", "sphere", "torus", "knot", "icosahedron", "model"] as const;
export type SceneShape = (typeof SCENE_SHAPES)[number];

export const SCENE_SHAPE_LABELS: Record<SceneShape, string> = {
  cube: "Cube",
  sphere: "Sphère",
  torus: "Anneau (tore)",
  knot: "Nœud",
  icosahedron: "Cristal (icosaèdre)",
  model: "Modèle 3D (.glb)",
};

export const SCENE_SPEEDS = [
  { value: "0", label: "Arrêt" },
  { value: "0.5", label: "Lente" },
  { value: "1", label: "Normale" },
  { value: "2", label: "Rapide" },
] as const;

export function isSceneShape(v: unknown): v is SceneShape {
  return typeof v === "string" && (SCENE_SHAPES as readonly string[]).includes(v);
}

export function pageHasScenes(page: Page): boolean {
  return Object.values(page.nodes).some((n) => isSceneShape(n.props.sceneShape));
}

export function projectHasScenes(project: Pick<Project, "pages">): boolean {
  return project.pages.some((p) => !p.codeOverride && pageHasScenes(p));
}

/** Import map for pages without a bundler (static HTML, Angular's public script, the preview). */
export function threeImportMap(base = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/`): string {
  return JSON.stringify({ imports: { three: `${base}build/three.module.js`, "three/addons/": `${base}examples/jsm/` } });
}

/**
 * Runtime (ES module). Imports "three" by its bare name: bundlers resolve the
 * npm package, unbundled pages use `threeImportMap()`. Watches the DOM so
 * client-side navigation (Vue, Solid, Next…) mounts new scenes and frees old ones.
 */
export const SCENE3D_JS = `// StudioFlow : scènes 3D (three.js). Chaque élément [data-sf-3d] reçoit un canvas WebGL.
// Attributs : data-sf-3d (cube, sphere, torus, knot, icosahedron, model), data-sf-3d-color,
// data-sf-3d-model (fichier .glb / .gltf), data-sf-3d-spin (vitesse de rotation, 0 = arrêt).
// Faites glisser la scène pour la tourner.
import * as THREE from "three";

const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function geometry(shape) {
  switch (shape) {
    case "sphere": return new THREE.SphereGeometry(1.1, 64, 32);
    case "torus": return new THREE.TorusGeometry(0.9, 0.36, 48, 128);
    case "knot": return new THREE.TorusKnotGeometry(0.75, 0.26, 220, 32);
    case "icosahedron": return new THREE.IcosahedronGeometry(1.2, 0);
    default: return new THREE.BoxGeometry(1.4, 1.4, 1.4);
  }
}

async function loadModel(url) {
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const gltf = await new GLTFLoader().loadAsync(url);
  const box = new THREE.Box3().setFromObject(gltf.scene);
  gltf.scene.position.sub(box.getCenter(new THREE.Vector3()));
  const wrap = new THREE.Group();
  wrap.add(gltf.scene);
  wrap.scale.setScalar(2.6 / (box.getSize(new THREE.Vector3()).length() || 1));
  return wrap;
}

function mount(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute("data-sf-3d-canvas", "");
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "display:block;width:100%;height:100%;touch-action:none;cursor:grab";
  el.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camera.position.set(0, 0, 5);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x4b5563, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(3, 4, 5);
  scene.add(sun);
  const pivot = new THREE.Group();
  pivot.rotation.set(0.35, -0.5, 0);
  scene.add(pivot);

  const shape = el.getAttribute("data-sf-3d");
  const model = el.getAttribute("data-sf-3d-model");
  if (shape === "model" && model) {
    loadModel(model).then((o) => pivot.add(o)).catch((e) => console.warn("Modèle 3D illisible :", model, e));
  } else {
    const color = new THREE.Color(el.getAttribute("data-sf-3d-color") || "#2563eb");
    pivot.add(new THREE.Mesh(geometry(shape), new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.2, flatShading: shape === "icosahedron" })));
  }
  const speed = reduced ? 0 : Number(el.getAttribute("data-sf-3d-spin") ?? "1") || 0;

  let dragging = false, lx = 0, ly = 0, vx = 0, vy = 0;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    vy = (e.clientX - lx) * 0.01; vx = (e.clientY - ly) * 0.01;
    pivot.rotation.y += vy; pivot.rotation.x += vx;
    lx = e.clientX; ly = e.clientY;
  });
  const release = () => { dragging = false; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);

  const resize = () => {
    const w = el.clientWidth || 300, h = el.clientHeight || 300;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    if (!canvas.isConnected) { renderer.setAnimationLoop(null); ro.disconnect(); renderer.dispose(); return; }
    const dt = Math.min(clock.getDelta(), 0.1);
    if (!dragging) {
      pivot.rotation.y += dt * 0.6 * speed + vy;
      pivot.rotation.x += vx;
      vx *= 0.92; vy *= 0.92;
    }
    renderer.render(scene, camera);
  });
}

function scan() {
  for (const el of document.querySelectorAll("[data-sf-3d]")) {
    if (![...el.children].some((c) => c.hasAttribute("data-sf-3d-canvas"))) mount(el);
  }
}

if (typeof document !== "undefined") {
  let queued = false;
  const start = () => {
    scan();
    new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; scan(); });
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
}
`;
