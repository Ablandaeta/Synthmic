import * as THREE from 'three';

/** Entorno para los reflejos: una taberna oscura con una ventana cálida y otra fría. */
export const createEnvironment = (renderer: THREE.WebGLRenderer) => {
  const scene = new THREE.Scene();
  const panel = (color: string, power: number, w: number, h: number, pos: [number, number, number]) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    p.position.set(...pos);
    p.lookAt(0, 0, 0);
    scene.add(p);
  };
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(30, 32, 16),
    new THREE.MeshBasicMaterial({ color: '#8d8375', side: THREE.BackSide }),
  );
  scene.add(shell);
  panel('#ffeccf', 9, 9, 6, [-10, 10, 8]);
  panel('#cdd6e6', 2.4, 7, 9, [14, 6, 4]);
  panel('#ffdcb4', 3, 16, 3, [0, 12, -8]);
  panel('#4a3021', 1, 40, 40, [0, -8, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
  return target;
};

export const createLights = () => {
  const group = new THREE.Group();
  const key = new THREE.DirectionalLight('#fff1de', 3.4);
  key.position.set(-7.5, 13, 10);
  key.castShadow = true;
  key.shadow.mapSize.set(3072, 3072);
  Object.assign(key.shadow.camera, { left: -15, right: 15, top: 12, bottom: -10, near: 2, far: 40 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#9fb4d8', 0.55);
  rim.position.set(9, 6, -7);
  // Relleno frontal suave: en una escultura los huecos se pintan, no se pierden en negro.
  const fill = new THREE.DirectionalLight('#ffe2c2', 0.75);
  fill.position.set(5, 5, 14);
  const candles = [[-8.75, 3.1, -3.2], [9.0, 2.5, -3.6]].map(([x, y, z]) => {
    const light = new THREE.PointLight('#ffa552', 26, 22, 1.7);
    light.position.set(x, y, z);
    return light;
  });
  group.add(key, rim, fill, ...candles);
  return { group, key, candles };
};
