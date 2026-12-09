// 3D model viewer. Any element with class "viewer" and a data-model="path/to/file.glb"
// becomes an orbitable viewer. Optional attributes:
//   data-angle="35"   camera height angle in degrees (default 28)
//   data-spin="false" turn off the slow spin
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const loader = new GLTFLoader();
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function setupViewer(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 1000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = true;
  controls.enableZoom = false; // turned on after the visitor clicks, so the page still scrolls
  controls.autoRotate = !reduceMotion && el.dataset.spin !== 'false';
  controls.autoRotateSpeed = 0.8;

  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 6;
  scene.add(sun);

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.12 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  let home = null;
  let visible = false;
  let idleTimer = null;
  const status = el.querySelector('.viewer-status');

  function resize() {
    const w = el.clientWidth, h = el.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function frame(model) {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    model.position.sub(new THREE.Vector3(center.x, box.min.y, center.z));
    const radius = size.length() / 2;
    const angle = THREE.MathUtils.degToRad(Number(el.dataset.angle ?? 28));
    const vfov = THREE.MathUtils.degToRad(camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * camera.aspect);
    const dist = radius / Math.sin(Math.min(vfov, hfov) / 2) * 1.05;
    const target = new THREE.Vector3(0, size.y / 2, 0);
    const pos = new THREE.Vector3(Math.cos(angle) * 0.75, Math.sin(angle), Math.cos(angle) * 0.75)
      .normalize().multiplyScalar(dist).add(target);
    camera.near = dist / 100;
    camera.far = dist * 100;
    camera.position.copy(pos);
    controls.target.copy(target);
    controls.minDistance = radius * 0.4;
    controls.maxDistance = dist * 3;
    controls.update();
    home = { pos: pos.clone(), target: target.clone() };

    ground.scale.setScalar(radius * 8);
    sun.position.set(radius * 2, radius * 4, radius * 1.5);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -radius * 2;
    cam.right = cam.top = radius * 2;
    cam.far = radius * 12;
    cam.updateProjectionMatrix();
  }

  loader.load(
    el.dataset.model,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
      });
      scene.add(model);
      resize();
      frame(model);
      if (status) status.remove();
      el.classList.add('loaded');
      render();
    },
    undefined,
    () => { if (status) status.textContent = 'Model failed to load'; }
  );

  function render() {
    controls.update();
    renderer.render(scene, camera);
  }

  function loop(on) {
    renderer.setAnimationLoop(on ? render : null);
  }

  // Only animate while on screen.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    loop(visible);
  }).observe(el);

  new ResizeObserver(() => { resize(); render(); }).observe(el);

  // Stop spinning while someone is inspecting, resume after a while.
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    clearTimeout(idleTimer);
  });
  controls.addEventListener('end', () => {
    if (reduceMotion || el.dataset.spin === 'false') return;
    idleTimer = setTimeout(() => { controls.autoRotate = true; }, 6000);
  });

  renderer.domElement.addEventListener('pointerdown', () => {
    controls.enableZoom = true;
    el.classList.add('active');
  });
  el.addEventListener('pointerleave', () => {
    controls.enableZoom = false;
    el.classList.remove('active');
  });

  function reset() {
    if (!home) return;
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    controls.update();
  }
  renderer.domElement.addEventListener('dblclick', reset);
  el.querySelector('[data-action="reset"]')?.addEventListener('click', reset);
  el.querySelector('[data-action="full"]')?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else el.requestFullscreen?.();
  });
}

document.querySelectorAll('.viewer[data-model]').forEach(setupViewer);
