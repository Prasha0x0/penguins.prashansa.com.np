import * as THREE from "three";
import { shore } from "./shore";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { penguin, type Species } from "./bird";
import {
  species,
  groundPosition,
  separatePosition,
  fitEnds,
  type SceneData,
} from "./plot";
import { frameAt, cameraAt, shotAt, mix } from "./timeline";

type Bird = SceneData["lab"]["birds"][number];
const ink = new THREE.Color(0x202a32),
  cream = new THREE.Color(0xe7e7dd);

// Bill length increases along x. Bill depth increases along negative z.
function location(row: Bird) {
  return new THREE.Vector3(
    (row.bill_length_mm - 43) * 2,
    0,
    (17 - row.bill_depth_mm) * 6,
  );
}

// Rounded sections share one indexed surface from breast to crown.
function distantBird(kind: Species, simple = false) {
  const parts: THREE.BufferGeometry[] = [];
  function solid(
    sections: number[][],
    paint: (y: number, z: number) => THREE.Color,
    sides = simple ? 6 : 12,
  ) {
    const xyz: number[] = [],
      colors: number[] = [],
      index: number[] = [];
    if (simple && sections.length > 8)
      sections = sections.filter((_, i) => [0, 2, 3, 5, 7, 9, 11].includes(i));
    sections.forEach(([y, w, depth, center], i) => {
      for (let j = 0; j < sides; j++) {
        const theta = (j * 2 * Math.PI) / sides;
        const z = center + depth * Math.cos(theta);
        xyz.push(w * Math.sin(theta), y, z);
        paint(y, z).toArray(colors, colors.length);
        if (i) {
          const a = (i - 1) * sides + j,
            b = (i - 1) * sides + ((j + 1) % sides);
          index.push(a, b, a + sides, b, b + sides, a + sides);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    parts.push(g);
    return g;
  }
  solid(
    [
      [0.09, 0.04, 0.06, -0.15],
      [0.17, 0.2, 0.29, -0.13],
      [0.45, 0.35, 0.45, -0.12],
      [0.82, 0.4, 0.42, 0],
      [1.09, 0.36, 0.36, 0.06],
      [1.31, 0.3, 0.29, 0.1],
      [1.39, 0.25, 0.26, 0.13],
      [1.51, 0.23, 0.24, 0.15],
      [1.65, 0.24, 0.24, 0.17],
      [1.76, 0.23, 0.23, 0.17],
      [1.86, 0.17, 0.18, 0.15],
      [1.94, 0.02, 0.03, 0.14],
    ],
    (y, z) =>
      (y < 1.35 && z > 0.035) ||
      (kind === "Chinstrap" && y > 1.5 && y < 1.76 && z > 0.03) ||
      (kind === "Gentoo" && y > 1.8 && Math.abs(z - 0.15) < 0.11)
        ? cream
        : ink,
  );
  const bill = new THREE.Color(kind === "Gentoo" ? 0xd77f34 : 0x332f30);
  solid(
    [
      [0, 0.075, 0.06, 0],
      [0.16, 0.062, 0.044, 0],
      [0.31, 0.004, 0.007, 0],
    ],
    () => bill,
    8,
  )
    .rotateX(Math.PI / 2)
    .translate(0, 1.69, 0.35);
  for (const side of [-1, 1]) {
    solid(
      [
        [0, 0.01, 0.014, 0],
        [0.4, 0.058, 0.11, 0.03],
        [0.82, 0.065, 0.13, 0.06],
        [1, 0.02, 0.05, 0.08],
      ],
      () => ink,
      simple ? 4 : 8,
    )
      .rotateX(0.38)
      .rotateZ(side * 0.18)
      .translate(side * 0.48, 0.32, -0.37);
    solid(
      [
        [0, 0.12, 0.17, 0.05],
        [0.09, 0.1, 0.16, 0.04],
        [0.18, 0.044, 0.055, 0],
      ],
      () => bill,
      simple ? 4 : 8,
    ).translate(side * 0.14, 0, 0);
  }
  const result = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return result;
}

const hash = (n: number) => {
  const s = Math.sin(n * 37.419) * 43758.54;
  return s - Math.floor(s);
};
const fieldNoise = `
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.545);}
  float noise(vec2 p){vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
  float fb(vec2 p){return .54*noise(p)+.27*noise(p*2.03)+.13*noise(p*4.1)+.06*noise(p*8.3);}
`;
function coast() {
  // Angular landscape in camera space. The two headlands bracket a channel
  // of open water, and separate faces on the far ridge catch the low sun.
  const sky = new THREE.ShaderMaterial({
    depthWrite: false,
    depthTest: true,
    uniforms: {
      aspect: { value: 1 },
      lens: { value: 0.36 },
      horizon: { value: 0.5 },
      survey: { value: false },
    },
    vertexShader:
      "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}",
    fragmentShader: `varying vec2 st;uniform float aspect,lens,horizon;uniform bool survey;${fieldNoise}
    void main(){
      vec2 a=(st-vec2(.5,1.-horizon))*vec2(aspect,1.)*lens*2.;
      vec2 solar=vec2(.045,.042); float dist=length(a-solar);
      float haze=exp(-max(a.y,0.)*13.); float glow=exp(-dist*3.4);
      vec3 sky=mix(vec3(.028,.087,.160),vec3(.53,.54,.58),haze);
      sky+=vec3(.40,.12,-.07)*glow+vec3(.20,.12,.045)*exp(-dist*15.);
      if(survey){
        sky=mix(sky,vec3(1.,.90,.66),1.-smoothstep(.012,.0132,dist));
        sky=mix(vec3(.14,.25,.32)+vec3(.18,.09,.03)*glow,sky,smoothstep(-.008,.008,a.y));
        gl_FragColor=vec4(sky,1.);
        return;
      }
      float clouds=fb(a*vec2(6.,67.)+vec2(5.,7.));
      sky+=vec3(.18,.135,.11)*(clouds-.50)*smoothstep(.32,.85,clouds)*exp(-a.y*1.8);
      sky=mix(sky,vec3(1.,.90,.66),1.-smoothstep(.012,.0132,dist));
      float x=a.x;
      float fold=fb(vec2(x*14.+8.,.83));
      float ridge=.004+(.010+.115*fold*fold)*smoothstep(.012,.22,abs(x-.045));
      if(a.y < ridge){
        float crease=fb(vec2(x*110.+a.y*150.,a.y*91.));
        float facet=smoothstep(.37,.58,crease+.15*sin(x*47.));
        sky=mix(vec3(.35,.39,.47),vec3(.78,.73,.74),facet);
        sky=mix(sky,vec3(.78,.59,.46),glow*.33);
      }
      float spur=.002+.014*fb(vec2(x*24.,6.3));
      if(a.y<spur) sky=mix(vec3(.22,.29,.34),vec3(.61,.52,.47),glow);
      if(a.y<-.002){
        float chop=fb(vec2(x*33.,1./max(.002,-a.y)*.4));
        sky=mix(vec3(.085,.16,.22),vec3(.38,.46,.50),chop);
        sky+=vec3(.38,.20,.07)*exp(-abs(x-.045)*14.)*smoothstep(.4,.7,chop);
      }
      gl_FragColor=sRGBTransferEOTF(vec4(sky+(hash(gl_FragCoord.xy)-.5)/255.,1.));
      #include <colorspace_fragment>
    }`,
  });
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sky);
  backdrop.frustumCulled = false;
  backdrop.renderOrder = 100;
  return backdrop;
}
function snowfall() {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.95,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 land;\n" +
      shader.vertexShader.replace(
        "#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nland=(modelMatrix*vec4(transformed,1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 land;\n" +
      fieldNoise +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      vec2 p=land.xz; float broad=fb(p*.16); float drift=fb(p*vec2(.45,2.9)+broad*4.);
      float crest=smoothstep(.50,.80,drift); float fleck=noise(p*85.);
      float wind=sin(p.y*8.2+p.x*2.8+8.*broad+2.*drift);
      float ripple=smoothstep(.38,.93,wind)*smoothstep(.36,.73,drift);
      diffuseColor.rgb=mix(vec3(.38,.51,.64),vec3(.83,.85,.84),.14+.43*broad+.24*crest+.075*fleck+.11*ripple);
    `,
      );
  };
  const geo = new THREE.PlaneGeometry(134, 108, 70, 60).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute("position");
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i);
    // Keep the measured colony's ground level. The rough edge meets the sea.
    pos.setXYZ(
      i,
      x + 0.6 * Math.sin(z * 1.3),
      -0.011,
      z + 1.7 * Math.sin(0.29 * x) + 0.72 * Math.sin(x * 0.85),
    );
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, material);
}
export function colonyFrame(data: SceneData) {
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(40, 1, 0.09, 280);
  scene.fog = new THREE.FogExp2(0xb9bfd0, 0.024);
  const sky = coast(),
    ground = snowfall();
  const skylight = new THREE.HemisphereLight(0xd5e7ff, 0xc9dbdf, 1.34);
  scene.add(sky, ground, skylight);
  const sun = new THREE.DirectionalLight(0xffcb94, 2.5);
  sun.castShadow = true;
  sun.shadow.autoUpdate = false;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -23,
    right: 23,
    top: 14,
    bottom: -14,
    near: 0.1,
    far: 105,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.013;
  sun.shadow.bias = -0.00015;
  scene.add(sun.target);
  ground.receiveShadow = true;
  const fill = new THREE.DirectionalLight(0xffe8d4, 0.75);
  scene.add(sun, fill);
  for (const light of [sun, fill, skylight]) light.layers.enableAll();
  const rows = data.lab.birds;
  const figures = new THREE.Group();
  scene.add(figures);
  const heroIds = new Set([...shotAt(2).ids, ...shotAt(0.5).ids]);
  const heroes = rows
    .filter((row) => heroIds.has(row.id))
    .map((row) => {
      const bird = penguin(row.species, row);
      bird.position.copy(location(row));
      bird.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.layers.set(1);
        }
      });
      figures.add(bird);
      return { row, bird };
    });
  const distantMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.9,
  });
  const lowDistantMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const models = species.map((kind) => {
    const members = rows.filter((row) => row.species === kind);
    const mesh = new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(
      distantBird(kind),
      distantMaterial,
      members.length,
    );
    mesh.castShadow = true;
    figures.add(mesh);
    return {
      mesh,
      members,
      detailed: mesh.geometry,
      simple: distantBird(kind, true),
    };
  });
  const pigments = [0x266d90, 0xb1632a, 0x227362];
  const neutral = new THREE.Color(0x334f62);
  const paths = species.map((_, i) => {
    const geo = new THREE.PlaneGeometry(1, 1, 54, 1).rotateX(-Math.PI / 2);
    const points = geo.getAttribute("position");
    const original = points.clone();
    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec2 trackUV;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\ntrackUV=uv;",
        );
      shader.fragmentShader =
        "varying vec2 trackUV;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        float rim=smoothstep(.77,1.,trackUV.y);
        vec2 printUV=vec2(fract(trackUV.x*35.)-.5,trackUV.y-.5+.14*sin(trackUV.x*110.));
        float stepMark=1.-smoothstep(.10,.36,length(printUV*vec2(1.75,1.9)));
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.28*stepMark),vec3(.62,.71,.74),rim*.55);
      `,
        );
    };
    const colors = new THREE.Float32BufferAttribute(
      new Float32Array(points.count * 3),
      3,
    );
    geo.setAttribute("color", colors);
    const mesh = new THREE.Mesh(geo, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { points, original, colors, color: new THREE.Color(pigments[i]) };
  });
  // Soft contact and long cast shadows use the same bases as the birds.
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        "varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}",
      fragmentShader: `varying vec2 st;void main(){vec2 q=st*2.-1.;
        float soft=exp(-2.6*dot(q,q))*(1.-smoothstep(.75,1.,length(q)));
        float toe=exp(-24.*dot(q-vec2(0.,-.74),q-vec2(0.,-.74)));
        gl_FragColor=vec4(.12,.21,.30,.38*soft+.44*toe);}`,
    }),
    rows.length,
  );
  scene.add(shadows);
  const field = shore();
  field.mesh.visible = false;
  scene.add(field.mesh);
  const sea = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x253f50 }),
  );
  sea.position.y = -0.2;
  sea.visible = false;
  scene.add(sea);
  const glyphs = species.map((_, i) => {
    const geometry =
      i === 0
        ? new THREE.CircleGeometry(1, 14)
        : i === 1
          ? new THREE.CircleGeometry(1.2, 3)
          : new THREE.PlaneGeometry(1.7, 1.7);
    geometry.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: pigments[i],
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.InstancedMesh(
      geometry,
      mat,
      models[i].members.length,
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    mesh.visible = false;
    scene.add(mesh);
    return mesh;
  });
  const obj = new THREE.Object3D();
  const viewingVolume = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  const birdBounds = new THREE.Sphere();
  // The landscape and its depth can be reused for a fixed camera. Foreground
  // specimens still pass the depth test against every distant bird on the ice.
  const plate = new THREE.WebGLRenderTarget(1, 1);
  plate.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
  const copy = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: {
        land: { value: plate.texture },
        depthMap: { value: plate.depthTexture },
      },
      depthFunc: THREE.AlwaysDepth,
      vertexShader:
        "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: `varying vec2 st;uniform sampler2D land,depthMap;
      void main(){
        gl_FragDepth=texture2D(depthMap,st).r;
        gl_FragColor=texture2D(land,st);
        #include <colorspace_fragment>
      }`,
    }),
  );
  copy.layers.set(1);
  copy.frustumCulled = false;
  copy.renderOrder = -200;
  scene.add(copy);
  const heroMeshes: THREE.Mesh[] = [];
  for (const { bird } of heroes)
    bird.traverse((node) => {
      if (node instanceof THREE.Mesh) heroMeshes.push(node);
    });
  let lowHeroMeshes: THREE.Mesh[] | undefined;
  let plateCurrent = false;
  let previousQuality: boolean | undefined;
  let previousStill: string | undefined;
  const size = new THREE.Vector2();
  function render(
    renderer: THREE.WebGLRenderer,
    low: boolean,
    frame: ReturnType<typeof frameAt>,
  ) {
    if (low !== previousQuality) {
      previousQuality = low;
      previousSplit = -1;
      plateCurrent = false;
      previousStill = undefined;
      sun.castShadow = !low;
      sun.shadow.needsUpdate = !low;
      for (const model of models) {
        model.mesh.material = low ? lowDistantMaterial : distantMaterial;
        model.mesh.geometry = low ? model.simple : model.detailed;
      }
      if (low && !lowHeroMeshes) {
        lowHeroMeshes = heroes.flatMap(({ bird }) => bird.addLowDetailMeshes());
        for (const mesh of lowHeroMeshes) mesh.layers.set(1);
      }
      for (const mesh of heroMeshes) mesh.visible = !low;
    }
    const settled = low && frame.rise === 0;
    const breath = settled ? Math.round(frame.breath * 8) / 8 : frame.breath;
    let still: string | undefined;
    if (settled) still = "colony:" + breath;
    if (low && frame.rise === 1 && (frame.split === 0 || frame.split === 1))
      still = "survey:" + frame.split;
    // At low resolution, keep the presented frame between visible pose changes.
    if (still !== undefined && still === previousStill) return;
    previousStill = still;
    for (const mesh of heroMeshes)
      mesh.receiveShadow = !low && frame.rise === 0;
    positionCamera(frame);
    updatePaths(frame.split, frame.rise);
    const flight = frame.rise > 0;
    // At survey distance the birds are plotted at their measured coordinates.
    const useMarks = low && frame.rise > 0.28;
    const useDistantHeroes = low && flight;
    if (lowHeroMeshes) for (const mesh of lowHeroMeshes) mesh.visible = low && !useDistantHeroes;
    shadows.visible = !low || !flight;
    if (low && !useMarks) {
      camera.updateMatrixWorld();
      viewingVolume.setFromProjectionMatrix(
        viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
    }
    poseBirds(frame, useDistantHeroes, useMarks, low, breath);
    camera.layers.enableAll();
    if (frame.rise > 0) {
      renderFlight(renderer, low, frame);
      return;
    }
    ground.visible = sky.visible = true;
    sky.material.uniforms.survey.value = false;
    field.mesh.visible = sea.visible = false;
    ground.receiveShadow = true;
    (scene.fog as THREE.FogExp2).density = 0.024;

    copy.visible = false;
    if (low) {
      renderer.getDrawingBufferSize(size);
      if (plate.width !== size.x || plate.height !== size.y) {
        plate.setSize(size.x, size.y);
        plateCurrent = false;
      }
      if (!plateCurrent) {
        // The close birds move independently over the cached snow and soft shadows.
        camera.layers.disable(1);
        renderer.setRenderTarget(plate);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        plateCurrent = true;
      }
      camera.layers.set(1);
      copy.visible = true;
    }
    renderer.render(scene, camera);
  }
  let lastShot: ReturnType<typeof shotAt> | undefined;
  let endpoints: ReturnType<typeof fitEnds>[] = [];
  let previousSplit = -1;
  const tint = new THREE.Color();
  let theme = false;
  function positionCamera(frame: ReturnType<typeof frameAt>) {
    const aspect = camera.aspect;
    const view = cameraAt(frame, aspect);
    camera.fov = 2 * THREE.MathUtils.radToDeg(Math.atan(view.lens));
    camera.position.fromArray(view.eye);
    camera.lookAt(view.target[0], view.target[1], view.target[2]);
    camera.setViewOffset(
      1000,
      1000,
      0,
      (0.5 - view.horizon) * 1000,
      1000,
      1000,
    );
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    sky.material.uniforms.aspect.value = aspect;
    sky.material.uniforms.lens.value = view.lens;
    sky.material.uniforms.horizon.value =
      view.horizon - Math.tan(view.pitch) / (2 * view.lens);
  }
  function updatePaths(split: number, rise: number) {
    paths.forEach(({ points, original, colors, color }, i) => {
      const { pooled, grouped } = endpoints[i];
      const x0 = mix(pooled[0][0], grouped[0][0], split),
        x1 = mix(pooled[1][0], grouped[1][0], split);
      const z0 = mix(pooled[0][1], grouped[0][1], split),
        z1 = mix(pooled[1][1], grouped[1][1], split);
      const width = mix(0.14, 1.02, rise);
      for (let j = 0; j < points.count; j++) {
        const f = original.getX(j) + 0.5,
          side = original.getZ(j);
        points.setXYZ(
          j,
          mix(x0, x1, f),
          0.022,
          mix(z0, z1, f) + side * width * (0.91 + 0.09 * Math.sin(103 * f)),
        );
        tint
          .copy(neutral)
          .lerp(color, split)
          .multiplyScalar(side > 0 ? 0.65 : 1.3);
        colors.setXYZ(j, tint.r, tint.g, tint.b);
      }
      colors.needsUpdate = points.needsUpdate = true;
    });
  }
  type RowLayout = {
    row: Bird;
    x: number;
    z: number;
    tx: number;
    tz: number;
    phase: number;
    heading: number;
    massScale: number;
  };
  let layout: RowLayout[][] = [];
  let heroById = new Map<number, (typeof heroes)[number]>();
  function poseBirds(
    frame: ReturnType<typeof frameAt>,
    useDistantHeroes: boolean,
    useMarks: boolean,
    low: boolean,
    breath: number,
  ) {
    const shot = shotAt(camera.aspect);
    const distance = easeForHeight(frame.rise);
    const sizeFactor = mix(1, 0.96, distance);
    const markerSize = 0.77 * mix(1, 0.68, distance);
    const { split, t, walking } = frame;
    // Opening birds keep their contact shadows while heads turn independently.
    if (frame.rise === 0 && previousSplit === 0) {
      for (const { row, bird } of heroById.values()) {
        bird.setHeadYaw(
          (row.species === "Chinstrap" ? -0.15 : 0.12) +
            0.17 * breath * (1 - frame.rise) * Math.cos(row.id),
        );
      }
      return;
    }
    let shadowIndex = 0;
    const shadowAngle = -shot.yaw - 0.62;
    layout.forEach((members, i) => {
      const markers = glyphs[i],
        mesh = models[i].mesh;
      mesh.visible = !useMarks;
      markers.visible = useMarks || split > 0;
      if (useMarks) markers.material.color.copy(neutral).lerp(paths[i].color, split);
      else markers.material.color.copy(paths[i].color);
      markers.material.opacity = useMarks ? 1 : 0.76 * split;
      let instance = 0;
      members.forEach(({ row, x, z, tx, tz, phase, heading, massScale }, j) => {
        const sx = mix(x, tx, split),
          sz = mix(z, tz, split);
        const size = massScale * sizeFactor;
        const sway = Math.sin(phase + t * 6) * walking;
        const hero = heroById.get(row.id);
        if (hero && !useDistantHeroes) {
          hero.bird.position.set(sx, 0.065 * Math.abs(sway), sz);
          hero.bird.scale.setScalar(size);
          hero.bird.rotation.z = 0.045 * sway;
          hero.bird.setHeadYaw(
            (row.species === "Chinstrap" ? -0.15 : 0.12) +
              0.17 * breath * (1 - frame.rise) * Math.cos(row.id),
          );
        } else if (!useMarks) {
          birdBounds.center.set(sx, size, sz);
          birdBounds.radius = 1.35 * size;
          if (!low || viewingVolume.intersectsSphere(birdBounds)) {
            obj.position.set(sx, 0.065 * Math.abs(sway), sz);
            obj.rotation.set(
              0.035 * hash(row.id),
              heading + 0.45 * walking * Math.sin(phase),
              0.09 * sway,
            );
            obj.scale.setScalar(size);
            obj.updateMatrix();
            mesh.setMatrixAt(instance++, obj.matrix);
          }
        }
        if (shadows.visible) {
          const len = 3.35 * size;
          obj.position.set(
            sx + Math.sin(shadowAngle) * len * 0.37,
            0.004,
            sz + Math.cos(shadowAngle) * len * 0.37,
          );
          obj.rotation.set(0, shadowAngle, 0);
          obj.scale.set(1.05 * size, 1, len);
          obj.updateMatrix();
          shadows.setMatrixAt(shadowIndex++, obj.matrix);
        }
        if (markers.visible) {
          obj.position.set(sx, 0.039, sz);
          obj.rotation.set(0, 0, 0);
          obj.scale.setScalar(markerSize);
          obj.updateMatrix();
          markers.setMatrixAt(j, obj.matrix);
        }
      });
      mesh.count = instance;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      if (markers.visible) markers.instanceMatrix.needsUpdate = true;
    });
    shadows.frustumCulled = false;
    if (shadows.visible) shadows.instanceMatrix.needsUpdate = true;
    previousSplit = split;
  }
  function easeForHeight(r: number) {
    return Math.min(1, r * 2);
  }
  function renderFlight(
    renderer: THREE.WebGLRenderer,
    low: boolean,
    frame: ReturnType<typeof frameAt>,
  ) {
    copy.visible = false;
    ground.visible = false;
    sea.visible = field.mesh.visible = true;
    sky.visible = frame.rise < 0.58;
    sky.material.uniforms.survey.value = low;
    (scene.fog as THREE.FogExp2).density = 0.024 * (1 - frame.rise) ** 4;
    renderer.render(scene, camera);

    // A seek from mid-flight to the beginning restores every instance.
    previousSplit = -1;
  }
  function resize(aspect: number) {
    plateCurrent = false;
    previousStill = undefined;
    const shot = shotAt(aspect);
    const yaw = shot.yaw;
    if (lastShot !== shot) {
      const mask = new Set(shot.ids);
      for (const { row, bird } of heroes) {
        bird.visible = mask.has(row.id);
        const profile = [1.06, -1.13, -0.7][shot.ids.indexOf(row.id)] ?? 0;
        bird.rotation.set(
          row.species === "Gentoo" ? 0.095 : 0.035,
          -yaw + profile,
          0,
          "YXZ",
        );
        bird.setHeadYaw(row.species === "Chinstrap" ? -0.15 : 0.12);
      }
      const shadowAngle = -yaw - 0.62;
      sun.target.position.set(
        shot.eye[0] + Math.sin(yaw) * 12,
        0,
        shot.eye[1] - Math.cos(yaw) * 12,
      );
      sun.position
        .copy(sun.target.position)
        .add(
          new THREE.Vector3(
            -Math.sin(shadowAngle) * 45,
            12,
            -Math.cos(shadowAngle) * 45,
          ),
        );
      sun.shadow.needsUpdate = true;
      fill.position.set(Math.sin(yaw + 1.0), 1, Math.cos(yaw + 1.0));
      lastShot = shot;
    }
    heroById = new Map(
      heroes
        .filter(({ row }) => shot.ids.includes(row.id))
        .map((h) => [h.row.id, h]),
    );
    layout = models.map(({ members }, i) =>
      members.map((row) => {
        const [x, z] = groundPosition(row.bill_length_mm, row.bill_depth_mm);
        const [tx, tz] = separatePosition(
          row.bill_length_mm,
          row.bill_depth_mm,
          i,
          data.lab.means[row.species],
          aspect < 0.84,
        );
        return {
          row,
          x,
          z,
          tx,
          tz,
          phase: hash(row.id) * 6.28,
          heading: 6.28 * hash(row.id + 32),
          massScale: Math.cbrt(row.body_mass_g / 4000),
        };
      }),
    );
    camera.aspect = aspect;
    endpoints = species.map((_, i) => fitEnds(data, i, aspect < 0.84));
    previousSplit = -1;
    positionCamera(frameAt(0));
  }
  return {
    render,
    resize,
    setTheme(dark: boolean) {
      if (dark === theme) return;
      theme = dark;
      plateCurrent = false;
      previousStill = undefined;
      skylight.intensity = dark ? 1.28 : 1.34;
    },
    dispose() {
      plate.dispose();
      for (const { mesh } of models) mesh.material = distantMaterial;
      lowDistantMaterial.dispose();
      field.texture.dispose();

      const geos = new Set<THREE.BufferGeometry>(),
        mats = new Set<THREE.Material>();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          geos.add(node.geometry);
          for (const m of ([] as THREE.Material[]).concat(node.material))
            mats.add(m);
          if (node instanceof THREE.InstancedMesh) node.dispose();
        }
      });
      sun.shadow.dispose();
      for (const model of models) {
        geos.add(model.simple);
        geos.add(model.detailed);
      }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
