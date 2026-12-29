import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Species = "Adelie" | "Chinstrap" | "Gentoo";
export interface Measurements {
  bill_length_mm: number;
  bill_depth_mm: number;
  flipper_length_mm: number;
  body_mass_g: number;
}

type Ring = [height: number, width: number, depth: number, centre: number];
const plumage: Ring[] = [
  [.14,.035,.08,-.12], [.19,.19,.25,-.11], [.33,.31,.40,-.125],
  [.60,.385,.45,-.085], [.91,.39,.415,0], [1.14,.355,.365,.054],
  [1.34,.285,.292,.105], [1.48,.238,.25,.140], [1.59,.229,.245,.154],
  [1.70,.246,.252,.170], [1.81,.220,.226,.168],
  [1.90,.145,.153,.154], [1.94,.045,.052,.141], [1.944,.001,.001,.14]
];

// Elliptical sections let the chest lean forward while the rump drops back.
function loft(rings: Ring[], sides = 48) {
  const positions: number[] = [], indices: number[] = [];
  for (const [y,w,d,c] of rings) {
    for (let j=0; j<sides; j++) {
      const a = j*2*Math.PI/sides;
      positions.push(Math.sin(a)*w,y,c+Math.cos(a)*d);
    }
  }
  for (let i=0;i<rings.length-1;i++) for(let j=0;j<sides;j++) {
    const a=i*sides+j, b=i*sides+(j+1)%sides;
    indices.push(a,b,a+sides,b,b+sides,a+sides);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function matte(color: number) {
  return new THREE.MeshStandardMaterial({color,roughness:.84});
}

export function penguin(species: Species, mean: Measurements) {
  const bird = new THREE.Group();
  const face = new THREE.Group();
  const neck = new THREE.Vector3(0,1.49,.14);
  face.position.copy(neck);
  bird.add(face);
  const headYaw = {value:0};
  const sphere = new THREE.SphereGeometry(1,16,10);
  const coat = matte(0xffffff);
  coat.onBeforeCompile = (shader) => {
    shader.uniforms.headYaw = headYaw;
    shader.vertexShader = "uniform float headYaw; varying vec3 coatPoint;\n"+shader.vertexShader.replace(
      "#include <begin_vertex>", `#include <begin_vertex>
      coatPoint=position;
      float yaw=headYaw*smoothstep(1.29,1.56,position.y);
      mat2 turn=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw));
      transformed.xz=turn*(transformed.xz-vec2(0.,.14))+vec2(0.,.14);`);
    shader.fragmentShader = "varying vec3 coatPoint;\n"+shader.fragmentShader.replace(
      "#include <color_fragment>", `#include <color_fragment>
        vec3 p=coatPoint;
        float grain=fract(sin(dot(floor(p*vec3(430.,550.,410.)),vec3(12.989,78.23,17.71)))*43758.5);
        float chest=smoothstep(-.016,.016,p.z-(.020+.052*p.y+.055*pow(abs(p.x)*2.,2.)-.14*exp(-4.84*(p.y-.60)*(p.y-.60))));
        float bibTop=1.36-.35*abs(p.x)+.09*(p.z-.30);
        float white=chest*(1.-smoothstep(bibTop-.009,bibTop+.009,p.y));
        ${species==="Chinstrap" ? `
          float face=smoothstep(1.38,1.42,p.y)*(1.-smoothstep(1.75,1.79,p.y+.18*(.30-p.z)))*
                     smoothstep(-.016,.01,p.z-.015);
          float strapY=1.466+.58*max(0.,.36-p.z);
          face*=smoothstep(.012,.023,abs(p.y-strapY));
          white=max(white,face);
        ` : species==="Gentoo" ? `
          vec2 crownMark=vec2((p.z-.12)/.132,(p.y-1.86+.20*(p.z-.12))/.109);
          float bonnet=dot(crownMark,crownMark);
          white=max(white,1.-smoothstep(.90,1.04,bonnet));
        ` : ""}
        float shaft=sin(215.*p.y+17.*sin(25.*p.x+8.*p.z)+12.*p.z);
        float feather=.5+.5*shaft;
        float shoulder=smoothstep(.6,1.8,p.y)*smoothstep(.16,.36,abs(p.x)+.14);
        vec3 mantle=mix(vec3(.009,.016,.023),vec3(.041,.055,.067),shoulder*(.64+.36*feather));
        vec3 breast=mix(vec3(.66,.69,.68),vec3(.87,.87,.81),.4+.42*smoothstep(.2,1.2,p.y)+.10*feather);
        diffuseColor.rgb=mix(mantle,breast,white)*(.96+grain*.06);
      `);
  };
  coat.customProgramCacheKey = () => species;
  const body = new THREE.Mesh(loft(plumage), coat);
  bird.add(body);
  const ink=matte(0x202732), coal=matte(0x100f11), ivory=matte(0xeeeee3);
  const iris=matte(0x5f4a3e);
  const feet=matte(species==="Gentoo"?0xc76d38:0xa67f72);
  function oval(mat: THREE.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const m=new THREE.Mesh(sphere,mat);
    m.position.set(x,y,z); m.scale.set(w,h,d);
    if(y>neck.y) { m.position.sub(neck); face.add(m); } else bird.add(m);
    return m;
  }
  // Bill length and depth use the same ruler as the flipper. The narrow hook
  // and the division between mandibles are sculpted, as are all colour marks.
  const wings: THREE.Mesh[] = [];
  const billPaint=matte(species==="Gentoo"?0xf49a41:0x333135);
  const bill = new THREE.Mesh(loft([
    [0,.090,.47,0], [.29,.081,.50,0],
    [.72,.052,.34,-.03], [.95,.025,.20,.07],
    [1,.004,.06,.23]
  ],32),billPaint);
  bill.rotation.x=Math.PI/2; bill.position.set(0,1.708,.357).sub(neck); face.add(bill);
  const mandible=oval(coal,0,1.672,.37,.064,.016,.1);
  for(const side of [-1,1]) {
    const x=side*.212;
    if(species==="Adelie") oval(ivory,x,1.755,.264,.031,.044,.044);
    oval(iris,side*.225,1.754,.267,.029,.030,.031);
    oval(coal,side*.241,1.754,.272,.019,.021,.022);
    oval(ivory,side*.254,1.765,.274,.006,.006,.006);
    const wing = new THREE.Mesh(loft([
      [0,.009,.018,0], [.14,.040,.084,.035], [.47,.062,.146,.095],
      [.76,.080,.145,.147], [.91,.071,.103,.17], [1,.015,.025,.176]
    ],28),ink);
    wings.push(wing);
    wing.rotation.z=side*.19; wing.rotation.x=.37;
    wing.position.set(side*.52,.29,-.48);
    bird.add(wing);
    oval(feet,side*.175,.12,-.055,.059,.12,.074);
    oval(feet,side*.17,.067,.032,.090,.044,.151);
    for (const toe of [-1,0,1]) {
      const digit=oval(feet,side*.17+toe*.048,.05,.125,.028,.025,.116);
      digit.rotation.y=toe*.32;
    }
  }
  const tail=oval(ink,0,.29,-.34,.17,.088,.31);
  tail.rotation.x=-.40;
  // Only transforms change as the lab sliders move. Pin each wing at its shoulder.
  const wingAxis = new THREE.Vector3();
  function setMeasurements(m: Measurements) {
    const scale=Math.cbrt(m.body_mass_g/4000);
    bird.scale.setScalar(scale);
    const ruler=.0058/scale;
    const length=m.bill_length_mm*ruler, depth=m.bill_depth_mm*ruler;
    bill.scale.set(1,length,depth);
    mandible.scale.set(.064,depth*.155,length*.49);
    mandible.position.set(0,1.708-depth*.34,.37+length*.38).sub(neck);
    wings.forEach((wing,i) => {
      const span=m.flipper_length_mm*ruler;
      wing.scale.y=span;
      wingAxis.set(0,span,0).applyQuaternion(wing.quaternion);
      wing.position.set(i===0?-.31:.31,1.32,-.075).sub(wingAxis);
    });
  }
  function setHeadYaw(angle:number) {
    face.rotation.y=angle;
    headYaw.value=angle;
  }
  function dispose() {
    const geometries=new Set<THREE.BufferGeometry>();
    const materials=new Set<THREE.Material>();
    bird.traverse(mesh=>{
      if(mesh instanceof THREE.Mesh) {
        geometries.add(mesh.geometry);
        materials.add(mesh.material);
      }
    });
    geometries.forEach(g=>g.dispose());
    materials.forEach(m=>m.dispose());
  }
  // The film keeps its measured shapes fixed. Batch the coloured parts on
  // each side of the neck joint so the face can still turn independently.
  function addLowDetailMeshes() {
    const matteParts = new THREE.MeshLambertMaterial({ vertexColors: true });
    const coatLight = new THREE.MeshLambertMaterial({ color: coat.color });
    coatLight.onBeforeCompile = coat.onBeforeCompile;
    coatLight.customProgramCacheKey = () => species;
    const shell = new THREE.Mesh(body.geometry, coatLight);
    const batches = [bird, face].map((parent) => {
      const geometries = parent.children.flatMap((part) => {
        if (!(part instanceof THREE.Mesh) || part === body) return [];
        part.updateMatrix();
        const geometry = part.geometry.clone().applyMatrix4(part.matrix);
        geometry.deleteAttribute("uv");
        const color = part.material.color as THREE.Color;
        const vertexCount = geometry.getAttribute("position").count;
        const colors = new Float32Array(vertexCount * 3);
        for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
        geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
        return [geometry];
      });
      const mesh = new THREE.Mesh(mergeGeometries(geometries)!, matteParts);
      geometries.forEach((geometry) => geometry.dispose());
      parent.add(mesh);
      return mesh;
    });
    bird.add(shell);
    return [shell, ...batches];
  }
  setMeasurements(mean);
  return Object.assign(bird, { setMeasurements, setHeadYaw, dispose, addLowDetailMeshes });
}
