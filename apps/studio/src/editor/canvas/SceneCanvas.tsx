"use client";
/**
 * Live three.js rendering of a 3D scene element on the editor canvas (the
 * preview and the exported sites use the runtime of core/model/scene3d.ts).
 * Pointer events go through to the element so it stays selectable.
 */
import { isSceneShape, sanitizeUrl, type SFNode } from "@studioflow/core";
import { useEffect, useRef } from "react";
import { assetUrl, useEditor } from "../store";

export function SceneCanvas({ node }: { node: SFNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const projectId = useEditor((s) => s.project?.id ?? "");
  const shape = isSceneShape(node.props.sceneShape) ? node.props.sceneShape : "cube";
  const color = node.props.sceneColor || "#2563eb";
  const model = node.props.sceneModel ? assetUrl(projectId, sanitizeUrl(node.props.sceneModel)) : undefined;
  const spin = Number(node.props.sceneSpin ?? "1") || 0;

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    let stop = () => {};
    let cancelled = false;
    void (async () => {
      const THREE = await import("three");
      if (cancelled) return;
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.domElement.style.cssText = "display:block;width:100%;height:100%";
      host.appendChild(renderer.domElement);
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
      const geometry =
        shape === "sphere" ? new THREE.SphereGeometry(1.1, 64, 32)
        : shape === "torus" ? new THREE.TorusGeometry(0.9, 0.36, 48, 128)
        : shape === "knot" ? new THREE.TorusKnotGeometry(0.75, 0.26, 220, 32)
        : shape === "icosahedron" ? new THREE.IcosahedronGeometry(1.2, 0)
        : new THREE.BoxGeometry(1.4, 1.4, 1.4);
      if (shape === "model" && model) {
        const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
        new GLTFLoader().load(model, (gltf) => {
          const box = new THREE.Box3().setFromObject(gltf.scene);
          gltf.scene.position.sub(box.getCenter(new THREE.Vector3()));
          const wrap = new THREE.Group();
          wrap.add(gltf.scene);
          wrap.scale.setScalar(2.6 / (box.getSize(new THREE.Vector3()).length() || 1));
          pivot.add(wrap);
        }, undefined, () => {});
      } else if (shape !== "model") {
        pivot.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.35, metalness: 0.2, flatShading: shape === "icosahedron" })));
      }
      const resize = () => {
        const w = host.clientWidth || 300, h = host.clientHeight || 300;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(host);
      resize();
      const clock = new THREE.Clock();
      renderer.setAnimationLoop(() => {
        pivot.rotation.y += Math.min(clock.getDelta(), 0.1) * 0.6 * spin;
        renderer.render(scene, camera);
      });
      stop = () => {
        renderer.setAnimationLoop(null);
        ro.disconnect();
        geometry.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();
    return () => {
      cancelled = true;
      stop();
    };
  }, [shape, color, model, spin]);

  return <div ref={ref} aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", borderRadius: "inherit", overflow: "hidden" }} />;
}
