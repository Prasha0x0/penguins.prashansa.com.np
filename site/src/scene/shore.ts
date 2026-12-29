import * as THREE from "three";

// Bake the wind grooves and continuous ice edge into one texture.
function noise(x: number, y: number) {
  const a = Math.floor(x),
    b = Math.floor(y);
  const hash = (i: number, j: number) => {
    let n = Math.imul(i, 374761393) + Math.imul(j, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const fx = smooth(x - a),
    fy = smooth(y - b);
  const lo = hash(a, b) * (1 - fx) + hash(a + 1, b) * fx,
    hi = hash(a, b + 1) * (1 - fx) + hash(a + 1, b + 1) * fx;
  return lo * (1 - fy) + hi * fy;
}
const clamp = (t: number) => Math.max(0, Math.min(1, t));
export function shore() {
  const size = 768,
    extent = 168,
    pixels = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i / (size - 1) - 0.5) * extent,
        z = (0.5 - j / (size - 1)) * extent;
      const broad = noise(x * 0.084, z * 0.078),
        drift = noise(x * 0.3 + broad, z * 0.73 + 2 * broad);
      const grit = noise(x * 5, z * 5);
      const border =
        Math.hypot((x - 1) / 43, (z + 1) / 40) +
        0.09 * (noise(x * 0.15, z * 0.17) - 0.5) +
        0.11 * (broad - 0.5);
      const wind = Math.sin(x * 0.72 + z * 2.45 + broad * 7 + drift);
      const shade =
        0.86 + 0.07 * broad + 0.055 * drift + 0.018 * wind + 0.014 * grit;
      let r = 214 * shade,
        g = 222 * shade,
        b = 226 * shade;
      if (border > 0.71) {
        // Fracture lines in the outer shelf leave the survey area clear.
        const seam = Math.abs(
          Math.sin(x * 0.09 - z * 0.14 + 2.8 * broad + 0.26 * drift),
        );
        const fissure = clamp((0.035 - seam) * 32) * clamp((border - 0.71) * 6);
        r -= 45 * fissure;
        g -= 35 * fissure;
        b -= 26 * fissure;
      }
      if (border > 0.972) {
        const edge = clamp((border - 0.972) * 34);
        r -= edge * 73;
        g -= edge * 38;
        b -= edge * 24;
      }
      if (border > 0.994) {
        const water = clamp((border - 0.994) / 0.016);
        const blend = water * water * (3 - 2 * water);
        const shelf = clamp(1 - (border - 1) * 7);
        const wave = noise(x * 0.9, z * 4);
        r += blend * (30 + 20 * wave + shelf * 13 - r);
        g += blend * (56 + 20 * wave + shelf * 31 - g);
        b += blend * (73 + 22 * wave + shelf * 35 - b);
      }
      const k = 4 * (j * size + i);
      pixels[k] = r;
      pixels[k + 1] = g;
      pixels[k + 2] = b;
      pixels[k + 3] = 255;
    }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  const material = new THREE.MeshBasicMaterial({ map: texture, fog: true });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(extent, extent).rotateX(-Math.PI / 2),
    material,
  );
  mesh.position.y = -0.016;
  return { mesh, texture };
}
