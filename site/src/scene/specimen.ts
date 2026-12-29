import * as THREE from "three";
import { penguin, type Measurements, type Species } from "./bird";

export function mountSpecimen(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(1.5, devicePixelRatio));
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe6f2ff, 0xc6c3af, 1.7));
  const sun = new THREE.DirectionalLight(0xffe3bb, 2.7);
  sun.position.set(-3, 4, 3);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xcce7ff, 1.15);
  rim.position.set(3, 2, -3);
  scene.add(rim);
  const camera = new THREE.OrthographicCamera(-2, 2, 1.4, -1.4, 0.1, 30);
  camera.position.set(0, 1.4, 7);
  camera.lookAt(0, 1.04, 0);
  let paired = false;
  const poses: Array<
    { kind: Species; bird: ReturnType<typeof penguin> } | undefined
  > = [];
  const shadowMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader:
      "varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 st;void main(){vec2 q=2.*st-1.;gl_FragColor=vec4(.08,.15,.19,.3*exp(-3.*dot(q,q))*(1.-smoothstep(.75,1.,length(q))));}",
  });
  const floor = new THREE.PlaneGeometry(1.6, 1.2).rotateX(-Math.PI / 2);
  const shadows = [
    new THREE.Mesh(floor, shadowMaterial),
    new THREE.Mesh(floor, shadowMaterial),
  ];
  scene.add(...shadows);
  let animation = 0,
    lastRow: number | undefined,
    turn = 0;
  function draw() {
    const w = canvas.clientWidth || canvas.width,
      h = canvas.clientHeight || canvas.height;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const half = Math.max(1.26, ((paired ? 1.8 : 0.9) * h) / w);
    Object.assign(camera, {
      left: (-half * w) / h,
      right: (half * w) / h,
      top: half,
      bottom: -half,
    });
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  function place(
    slot: number,
    kind: Species,
    m: Measurements,
    x: number,
    yaw: number,
  ) {
    let pose = poses[slot];
    if (!pose || pose.kind !== kind) {
      if (pose) {
        scene.remove(pose.bird);
        pose.bird.dispose();
      }
      pose = { kind, bird: penguin(kind, m) };
      poses[slot] = pose;
      scene.add(pose.bird);
    }
    pose.bird.visible = true;
    pose.bird.setMeasurements(m);
    pose.bird.position.x = x;
    pose.bird.rotation.y = yaw;
    shadows[slot].position.set(x, 0, 0.04);
    shadows[slot].scale.setScalar(pose.bird.scale.x);
  }
  function respectMotion() {
    return !document.documentElement.hasAttribute("data-still");
  }
  function settle() {
    cancelAnimationFrame(animation);
    turn = 1;
    poses[0]?.bird.setHeadYaw(paired ? 0.19 : 0);
    draw();
  }
  function motionChange() {
    if (!respectMotion()) settle();
  }
  document.addEventListener("site:still", motionChange);
  return {
    update(
      kind: Species,
      m: Measurements,
      reference?: Measurements & { species: string; id: number },
    ) {
      paired = !!reference;
      place(0, kind, m, paired ? -0.91 : 0, paired ? 0.89 : -1.07);
      if (reference) {
        place(1, reference.species as Species, reference, 0.91, -1.14);
        poses[1]!.bird.setHeadYaw(-0.06);
      } else if (poses[1]) poses[1].bird.visible = false;
      shadows[1].visible = paired;
      if (reference && lastRow !== reference.id && respectMotion()) {
        cancelAnimationFrame(animation);
        const start = performance.now();
        turn = 0;
        const animate = (now: number) => {
          turn = Math.min(1, (now - start) / 520);
          poses[0]?.bird.setHeadYaw(
            -0.08 + 0.27 * turn * turn * (3 - 2 * turn),
          );
          draw();
          if (turn < 1) animation = requestAnimationFrame(animate);
        };
        animation = requestAnimationFrame(animate);
      } else if (!reference || !respectMotion()) settle();
      lastRow = reference?.id;
      draw();
    },
    dispose() {
      observer.disconnect();
      cancelAnimationFrame(animation);
      document.removeEventListener("site:still", motionChange);
      poses.forEach((p) => p?.bird.dispose());
      floor.dispose();
      shadowMaterial.dispose();
      renderer.dispose();
    },
  };
}
