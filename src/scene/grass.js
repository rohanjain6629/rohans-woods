import * as THREE from 'three';
import { config } from '../config.js';
import { createRng, lerp, smoothstep, valueNoise } from '../utils/random.js';
import { aspenWeight } from './zones.js';
import { scatterAlongTrail, scatterInMeadow } from './trees/scatter.js';
import { buildChunked } from './chunks.js';
import { windUniforms } from './foliage.js';

const TAU = Math.PI * 2;

// The grass: dense tufts of thin, curved, tapering blades, dark at the root and
// bright at the tip, in color patches across the ground, with gusts of wind
// rolling across the whole field (not each tuft wobbling on its own). Lit like
// the ground, so it takes the time of day and the sun's shadows.

// A tuft one unit tall: `blades` curved strips fanning out of a small patch
function buildTuftGeometry(rng, { blades, segments, radius, width, lean }) {
  const positions = [];
  const colors = [];
  const indices = [];
  for (let b = 0; b < blades; b++) {
    const angle = rng() * TAU;
    const r = Math.sqrt(rng()) * radius;
    const cx = Math.cos(angle) * r;
    const cz = Math.sin(angle) * r;
    const height = lerp(0.55, 1, rng());
    const w = width * lerp(0.7, 1.3, rng());
    const facing = rng() * TAU; // which way the blade's flat side faces
    const bendDir = angle + (rng() - 0.5) * 1.2; // which way it arcs over
    const bend = lean * lerp(0.4, 1.2, rng());
    const shade = lerp(0.82, 1.12, rng());
    const first = positions.length / 3;
    for (let s = 0; s <= segments; s++) {
      const t = s / segments;
      const half = (w / 2) * (1 - t * 0.92); // tapering to a point
      const arc = bend * t * t * height;
      const x = cx + Math.cos(bendDir) * arc;
      const z = cz + Math.sin(bendDir) * arc;
      const y = height * (t - 0.18 * bend * t * t); // an arcing blade droops a little
      const sx = Math.cos(facing) * half;
      const sz = Math.sin(facing) * half;
      positions.push(x - sx, y, z - sz, x + sx, y, z + sz);
      // Root to tip: the shader turns this into the dark-to-bright ramp
      const c = t * shade;
      colors.push(c, shade, 0, c, shade, 0);
      if (s < segments) {
        const v = first + s * 2;
        indices.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); // r: height along the blade, g: shade
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(positions.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(indices);
  return g;
}

// Lambert, so it's lit like the ground; the root/tip colors come from uniforms
// and the instance color carries each tuft's patch tint
function createGrassMaterial(root, tip) {
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const uniforms = {
    uRoot: { value: root },
    uTip: { value: tip },
    uSheen: { value: config.grass.sheen },
    uGust: { value: config.grass.gust },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uTime: windUniforms.uTime, uWind: windUniforms.uWind });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec3 color;
        uniform float uTime;
        uniform float uWind;
        uniform float uGust;
        varying float vAlong;
        varying float vShade;
        varying float vWave;`,
      )
      .replace(
        '#include <project_vertex>',
        /* glsl */ `
        vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mvPosition = instanceMatrix * mvPosition;
          // Wind in world space: broad gusts roll across the field in bands,
          // with a quick flutter on top. The tip moves most, the root not at all.
          vec3 root = instanceMatrix[3].xyz;
          vec2 dir = normalize(vec2(0.85, 0.5));
          float band = sin(dot(root.xz, dir) * 0.11 - uTime * 1.25) * 0.5 + 0.5;
          float band2 = sin(dot(root.xz, vec2(-0.4, 0.9)) * 0.07 - uTime * 0.8) * 0.5 + 0.5;
          float gust = band * band * (0.6 + 0.4 * band2);
          float flutter = sin(uTime * 5.3 + root.x * 1.9 + root.z * 1.3 + position.x * 13.0) * 0.12;
          float k = pow(max(position.y, 0.0), 1.5) * length(instanceMatrix[1].xyz);
          float push = uWind * (0.35 + uGust * gust);
          mvPosition.xz += dir * k * (push + flutter * uWind);
          mvPosition.y -= k * push * push * 0.6; // bending over shortens it
          vWave = gust;
        #else
          vWave = 0.0;
        #endif
        vAlong = color.r / max(color.g, 0.001);
        vShade = color.g;
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform vec3 uRoot;
        uniform vec3 uTip;
        uniform float uSheen;
        varying float vAlong;
        varying float vShade;
        varying float vWave;`,
      )
      .replace(
        // Every blade is lit as if it faced the sky, from either side (a back
        // face would otherwise flip its normal into the ground and go black)
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);',
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        // Dark at the root, bright at the tip; the patch tint from the instance color
        vec3 blade = mix(uRoot, uTip, smoothstep(0.0, 1.0, vAlong)) * vShade;
        #ifdef USE_INSTANCING_COLOR
          blade *= vColor;
        #endif
        // A bright sheen sweeps across with the gusts, as the blades bow
        blade *= 1.0 + uSheen * vWave * vAlong;
        diffuseColor.rgb = blade;`,
      );
  };
  // The instance colors (patch tints) are read through vColor
  material.vertexColors = false;
  return material;
}

export function createGrass(world, tier) {
  const { palette, meadow, terrain } = world;
  const g = config.grass;
  const density = config.quality[tier].density;
  const rng = createRng(config.seed, 'grass');
  const group = new THREE.Group();

  const tuft = buildTuftGeometry(createRng(config.seed, 'grass-tuft'), g.tuft);
  const forestMaterial = createGrassMaterial(new THREE.Color(palette.grass).multiplyScalar(g.rootDark), new THREE.Color(palette.grassTip).multiplyScalar(g.tipBright));
  const meadowMaterial = createGrassMaterial(
    new THREE.Color(palette.meadowGrass).multiplyScalar(g.rootDark),
    new THREE.Color(palette.meadowGold).multiplyScalar(g.tipBright),
  );

  // Patch tint: broad soft drifts of greener, yellower and darker grass
  const tint = (x, z, dry) => {
    const a = valueNoise(x * 0.05, z * 0.05, 71);
    const b = valueNoise(x * 0.17, z * 0.17, 73);
    const value = lerp(0.78, 1.18, a * 0.7 + b * 0.3);
    const yellow = smoothstep(0.55, 0.9, valueNoise(x * 0.03, z * 0.03, 79)) * dry;
    return new THREE.Color(value * (1 + yellow * 0.35), value * (1 + yellow * 0.12), value * (1 - yellow * 0.45));
  };

  // --- Through the forest: thick beside the trail, thinning off into the trees ---
  const forest = [];
  scatterAlongTrail(world, rng, { count: Math.round(g.forest * density), minDist: 1.15, maxDist: g.reach, falloff: g.falloff, avoidProps: false }, (s) => {
    const aspen = aspenWeight(s.u);
    // Sparse under the pines, a lawn in the aspens
    if (rng() > lerp(g.underPines, 1, aspen)) return;
    if (world.lowSpots.some((c) => Math.hypot(s.x - c.x, s.z - c.z) < c.r)) return; // the camps' trodden ground
    const edge = smoothstep(1.15, 2.6, s.dist); // short tufts straggle onto the trail's edge
    const height = lerp(g.heightMin, g.heightMax, rng()) * lerp(0.35, 1, edge) * lerp(0.85, 1.35, aspen);
    const width = lerp(0.8, 1.25, rng());
    forest.push({ x: s.x, y: s.y - 0.02, z: s.z, sx: width, sy: height, sz: width, ry: rng() * TAU, color: tint(s.x, s.z, 0.6) });
  });
  group.add(buildChunked([{ geometry: tuft, material: forestMaterial }], forest, { size: g.chunk }));

  // --- The meadow: taller and golden, thickest along the trail ---
  const field = [];
  const addMeadow = (s, tall) => {
    const height =
      lerp(g.meadowMin, g.meadowMax, rng()) *
      tall *
      lerp(0.5, 1, smoothstep(1.45, 3.6, s.dist)) *
      // Low along the shore, so the water shows over it
      lerp(config.lake.shoreGrass, 1, smoothstep(2, 16, meadow.lake.signedDist(s.x, s.z))) *
      lerp(1, 0.4, meadow.lake.falls.sightline(s.x, s.z));
    const width = lerp(0.9, 1.35, rng());
    field.push({ x: s.x, y: s.y - 0.02, z: s.z, sx: width, sy: height, sz: width, ry: rng() * TAU, color: tint(s.x, s.z, 1) });
  };
  const reach = config.meadow.radius * 1.25;
  scatterAlongTrail(
    world,
    rng,
    { count: Math.round(g.meadowNear * density), minDist: 1.45, maxDist: 30, falloff: 1.5, where: 'meadow', zFrom: meadow.center.z + reach, zTo: meadow.center.z - reach, avoidProps: false },
    (s) => addMeadow(s, 1),
  );
  scatterInMeadow(world, rng, { count: Math.round(g.meadowFar * density), minDist: 1.6, inset: -6 }, (s) => addMeadow(s, 1.1));
  group.add(buildChunked([{ geometry: tuft, material: meadowMaterial }], field, { size: g.chunk }));

  return { group, materials: [forestMaterial, meadowMaterial], count: forest.length + field.length, terrain };
}
