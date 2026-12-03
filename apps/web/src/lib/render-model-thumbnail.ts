import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

// Serialize renders so a long library never exhausts the browser's WebGL contexts.
let queue: Promise<unknown> = Promise.resolve();
const previews = new Map<string, Promise<string>>();
export function renderModelThumbnail(url: string): Promise<string> {
  const cached = previews.get(url);
  if (cached) return cached;
  const result = queue.then(async () => {
    const loader = new GLTFLoader();
    loader.setWithCredentials(true);
    const gltf = await loader.loadAsync(url);
    let renderer: THREE.WebGLRenderer | undefined;
    try {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#eef1f3');
      const bounds = new THREE.Box3().setFromObject(gltf.scene);
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      if (!Number.isFinite(sphere.radius) || sphere.radius <= 0) throw new Error('Empty model');
      gltf.scene.position.sub(sphere.center);
      scene.add(gltf.scene);
      scene.add(new THREE.HemisphereLight(0xffffff, 0x667788, 2.5));
      const key = new THREE.DirectionalLight(0xffffff, 3);
      key.position.set(3, 5, 4);
      scene.add(key);
      const camera = new THREE.PerspectiveCamera(35, 1, sphere.radius / 100, sphere.radius * 100);
      camera.position.copy(
        new THREE.Vector3(1, 0.7, 1).normalize().multiplyScalar(sphere.radius * 3.8),
      );
      camera.lookAt(0, 0, 0);
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(384, 384);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/jpeg', 0.85);
    } finally {
      gltf.scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of Array.isArray(object.material)
          ? object.material
          : [object.material]) {
          for (const value of Object.values(material))
            if (value instanceof THREE.Texture) value.dispose();
          material.dispose();
        }
      });
      renderer?.dispose();
      renderer?.forceContextLoss();
    }
  });
  queue = result.catch(() => undefined);
  previews.set(url, result);
  // Keep only a small in-memory cache; private captures are never persisted in browser storage.
  if (previews.size > 64) previews.delete(previews.keys().next().value!);
  void result.catch(() => previews.delete(url));
  return result;
}
