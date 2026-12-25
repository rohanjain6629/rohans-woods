import * as THREE from 'three';
import { config } from '../config.js';

// The water: a stylized, painterly surface for the lake and the river.
// A Lambert material patched in the shader (so it keeps the scene's fog, its
// shadows and the wrapped sunlight), driven by per-vertex flow data:
//
//   aFlow.x  s, metres downstream from the river's source
//   aFlow.y  t, signed metres across the river
//   aFlow.z  w, 1 in the river's channel, 0 out on the lake
//   aFlow.w  d, distance to the shore (negative over the water)
//
// Two noise layers scroll downstream (a broad simplex swell and stretched
// cellular current lines); crests and grazing angles pick up warm light and
// the sky; foam lines the banks and trails each stepping stone in a V wake.

export const MAX_STONES = 8;

const GLSL_NOISE = /* glsl */ `
  vec3 wPermute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  // 2D simplex noise (Ashima / Ian McEwan, MIT)
  float wSnoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = wPermute(wPermute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }
  vec2 wHash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return fract(sin(p) * 43758.5453);
  }
  // Cellular noise: distance to the nearest cell edge (0 on an edge)
  float wCellEdge(vec2 p, float t) {
    vec2 n = floor(p);
    vec2 f = fract(p);
    float d1 = 8.0;
    float d2 = 8.0;
    for (int j = -1; j <= 1; j++) {
      for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = wHash2(n + g);
        o = 0.5 + 0.5 * sin(t + 6.2831 * o);
        float d = length(g + o - f);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
      }
    }
    return d2 - d1;
  }
`;

// stones: [{ x, z, r }] (up to MAX_STONES); current: the river's downstream direction there [dx, dz]
export function createWaterMaterial({ stones = [], current = [1, 0], lips = [] } = {}) {
  const w = config.water;
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const stoneData = Array.from({ length: MAX_STONES }, (_, i) => {
    const s = stones[i];
    return s ? new THREE.Vector3(s.x, s.z, s.r) : new THREE.Vector3(0, 0, 0);
  });
  const uniforms = {
    uTime: { value: 0 },
    uFlowSpeed: { value: w.flowSpeed },
    uFlowAngle: { value: THREE.MathUtils.degToRad(w.flowAngle) },
    uRippleScale: { value: w.rippleScale },
    uFoam: { value: w.foamIntensity },
    uBase: { value: new THREE.Color(w.baseColor) },
    uHighlight: { value: new THREE.Color(w.highlightColor) },
    uSky: { value: new THREE.Color(w.skyColor) },
    uGlow: { value: w.glow },
    uStones: { value: stoneData },
    uStoneCount: { value: Math.min(stones.length, MAX_STONES) },
    uCurrent: { value: new THREE.Vector2(current[0], current[1]).normalize() },
    // Where the river tips over the falls (metres downstream), far off if none
    uLips: { value: new THREE.Vector3(lips[0] ?? -99, lips[1] ?? -99, lips[2] ?? -99) },
  };
  material.userData.uniforms = uniforms;

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        attribute vec4 aFlow;
        uniform float uTime;
        varying vec4 vFlow;
        varying vec3 vWorld;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        vFlow = aFlow;
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        // A gentle swell, a few centimetres, more in the current
        transformed.y += sin(vWorld.x * 0.35 + uTime * 0.9) * sin(vWorld.z * 0.3 - uTime * 0.7) * (0.02 + 0.03 * aFlow.z);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        /* glsl */ `#include <common>
        uniform float uTime;
        uniform float uFlowSpeed;
        uniform float uFlowAngle;
        uniform float uRippleScale;
        uniform float uFoam;
        uniform vec3 uBase;
        uniform vec3 uHighlight;
        uniform vec3 uSky;
        uniform float uGlow;
        uniform vec3 uStones[${MAX_STONES}];
        uniform int uStoneCount;
        uniform vec2 uCurrent;
        uniform vec3 uLips;
        varying vec4 vFlow;
        varying vec3 vWorld;
        ${GLSL_NOISE}
        vec3 waterColor;`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        {
          float riv = vFlow.z;
          float shore = vFlow.w;
          float sc = uRippleScale;
          // Coordinates that run with the water: along the river (downstream) or drifting across the lake
          float ca = cos(uFlowAngle), sa = sin(uFlowAngle);
          vec2 lake = mat2(ca, -sa, sa, ca) * vWorld.xz;
          vec2 river = vFlow.xy;
          float t = uTime;

          // Layer 1: a broad, slow swell
          vec2 r1 = vec2(river.x * 0.09 - t * uFlowSpeed * 0.16, river.y * 0.22) * sc;
          vec2 l1 = lake * 0.05 * sc + vec2(t * 0.012, t * 0.006);
          float n1 = mix(wSnoise(l1), wSnoise(r1), riv);
          // Layer 2: crisp current lines, stretched along the flow and moving faster
          vec2 r2 = vec2(river.x * 0.28 - t * uFlowSpeed * 0.6, river.y * 0.95) * sc;
          vec2 l2 = lake * 0.16 * sc + vec2(t * 0.035, -t * 0.02);
          float edge = riv > 0.01 ? mix(wCellEdge(l2, t * 0.3), wCellEdge(r2, t * 0.6), riv) : wCellEdge(l2, t * 0.3);
          float lines = 1.0 - smoothstep(0.015, mix(0.06, 0.11, riv), edge);
          // Broken into streaks by a third, slower noise, so it never reads as a net
          float keep = smoothstep(0.0, 0.7, mix(wSnoise(lake * 0.09 * sc + 7.3), wSnoise(vec2(river.x * 0.14 - t * uFlowSpeed * 0.3, river.y * 0.5) * sc + 7.3), riv));
          lines *= keep;

          float crest = smoothstep(0.45, 1.0, n1) * mix(0.4, 0.25, riv) + lines * mix(0.18, 0.3, riv);

          // Body: deeper slate toward the middle, lighter over the shallows
          float deep = smoothstep(-0.5, -7.0, shore);
          vec3 col = mix(uBase * 1.15, uBase * 0.62, deep) * mix(1.0, 0.82, riv); // the river runs darker than the lake
          col = mix(col, uHighlight, clamp(crest, 0.0, 1.0) * 0.55);

          // The sky at grazing angles (a soft Fresnel), on a ripple-tilted surface
          vec3 nrm = normalize((viewMatrix * vec4(n1 * 0.12, 1.0, lines * 0.08, 0.0)).xyz);
          float fres = pow(1.0 - clamp(dot(nrm, normalize(vViewPosition)), 0.0, 1.0), 5.0);
          col = mix(col, uSky, fres * 0.38);

          // Painterly texture: broad drifts of teal in the slate...
          float drift = wSnoise(vWorld.xz * 0.13 + vec2(t * 0.02, 0.0));
          col = mix(col, col * vec3(0.78, 1.1, 1.08), smoothstep(-0.1, 0.7, drift) * 0.7);
          // ...short brush strokes of reflected sky and darker dabs beside them,
          // lying flat on the lake and running with the current in the river...
          vec2 brushL = vec2(vWorld.x * 0.42 + t * 0.07, vWorld.z * 1.9) * sc;
          vec2 brushR = vec2(river.x * 0.75 - t * uFlowSpeed * 1.3, river.y * 2.6) * sc;
          float stroke = smoothstep(0.5, 0.78, mix(wSnoise(brushL), wSnoise(brushR), riv));
          float dab = smoothstep(0.5, 0.8, mix(wSnoise(brushL * 1.35 + vec2(31.0, 7.0)), wSnoise(brushR * 1.35 + vec2(31.0, 7.0)), riv));
          col = mix(col, col * 0.66, dab * mix(0.55, 0.22, riv));
          col = mix(col, uSky, stroke * mix(0.36, 0.14, riv));
          col = mix(col, uSky, riv * 0.16); // a smooth wash of sky instead of busy blobs
          // ...the banks' broken reflections round the lake's edge...
          float mirror = smoothstep(-6.0, -1.8, shore) * (1.0 - riv);
          col *= 1.0 - mirror * (0.2 + 0.18 * wSnoise(vec2(vWorld.x * 1.1, vWorld.z * 0.22 + t * 0.08)));
          // ...and here and there a glint that comes and goes
          vec2 cell = floor(vWorld.xz * 2.6);
          vec2 spark = wHash2(cell);
          float glint = step(0.86, spark.x) * smoothstep(0.93, 1.0, sin(t * 1.7 + spark.y * 40.0));
          glint *= smoothstep(0.3, 0.05, length((fract(vWorld.xz * 2.6) - 0.5) * vec2(0.6, 1.4)));
          col += uHighlight * glint * mix(0.9, 0.3, riv);

          // Foam along the banks, broken up by the moving water
          // (the banks slope under the surface, so the visible waterline sits about 1.5 m inside the shape's edge)
          float band = 1.0 - smoothstep(0.0, 0.45, abs(shore + 1.45));
          float breakup = mix(wSnoise(lake * 0.4 + t * 0.05), wSnoise(vec2(river.x * 0.5 - t * uFlowSpeed * 0.8, river.y * 1.5)), riv);
          float foam = band * smoothstep(0.1, 0.65, breakup + 0.15 * sin(t * 1.3 + vWorld.x * 0.5)) * 0.75;

          // Wakes: a ring round each stepping stone and a V trailing downstream
          vec2 across = vec2(-uCurrent.y, uCurrent.x);
          for (int i = 0; i < ${MAX_STONES}; i++) {
            if (i >= uStoneCount) break;
            vec2 rel = vWorld.xz - uStones[i].xy;
            float r = uStones[i].z;
            float dist = length(rel);
            float ring = smoothstep(r + 0.45, r + 0.08, dist) * smoothstep(r - 0.25, r + 0.02, dist);
            ring *= 0.65 + 0.35 * sin(t * 4.0 - dist * 7.0);
            float along = dot(rel, uCurrent) - r * 0.4;
            float side = abs(dot(rel, across));
            float v = 0.0;
            if (along > 0.0) {
              float arms = smoothstep(0.22, 0.0, abs(side - (r * 0.6 + along * 0.38)));
              float wash = smoothstep(r * 0.9, 0.0, side) * 0.6;
              float fade = exp(-along * 0.32);
              float ripple = 0.55 + 0.45 * sin(along * 5.0 - t * uFlowSpeed * 7.0);
              v = (arms * ripple + wash * (0.5 + 0.5 * wSnoise(vec2(along * 1.5 - t * uFlowSpeed * 2.0, side * 2.0)))) * fade;
            }
            foam += ring * 0.7 + v * 0.45;
          }

          // The falls: the water streaks as it speeds up to each lip, and boils white below it
          if (riv > 0.5) {
            for (int i = 0; i < 3; i++) {
              float below = river.x - uLips[i];
              float boil = smoothstep(0.1, 0.55, below) * (1.0 - smoothstep(0.8, 2.6, below));
              float bubbles = wSnoise(vec2(below * 3.2 - t * 3.0, river.y * 2.6)) * 0.6 + wSnoise(vec2(below * 7.0 - t * 4.5, river.y * 6.0)) * 0.4;
              foam += boil * smoothstep(-0.45, 0.35, bubbles + (0.9 - below) * 0.4);
              float above = -below;
              if (above > 0.0 && above < 1.6) foam += smoothstep(1.6, 0.2, above) * smoothstep(0.25, 0.75, wSnoise(vec2(river.y * 3.6, river.x * 0.7 - t * 2.6))) * 0.7;
            }
          }

          foam = clamp(foam * uFoam, 0.0, 1.0);
          col = mix(col, mix(vec3(0.96, 0.95, 0.9), uHighlight, 0.25), foam);
          waterColor = col;
          diffuseColor.rgb = col;
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        // A little of its own glow, so it reads as lit water rather than paint
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += waterColor * uGlow;',
      );
  };
  return material;
}
