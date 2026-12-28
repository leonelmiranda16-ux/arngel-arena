import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

/**
 * Motor Gráfico 2.0 — Pase cinematográfico compuesto.
 *
 * Un único pase de pantalla completa que combina:
 *  - Desenfoque radial de velocidad ("speed rush") para arranques y remates.
 *  - Aberración cromática radial dinámica (más fuerte con la velocidad).
 *  - Viñeta suave que se profundiza en cámara lenta / KO.
 *  - Grano de película animado (sutil).
 *  - Tinte de cámara lenta (azulado despierde de Matrix) configurable.
 *
 * Se inserta entre el bloom y el OutputPass del EffectComposer. Todos los
 * uniformes son dinámicos y los maneja SceneManager cada fotograma.
 */

export const CinematicShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uTime: { value: 0 },
    uAberration: { value: 0.0015 },
    uRadial: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.46) },
    uVignette: { value: 0.26 },
    uGrain: { value: 0.045 },
    uTint: { value: new THREE.Color(0.62, 0.78, 1.0) },
    uTintStrength: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uAberration;
    uniform float uRadial;
    uniform vec2 uCenter;
    uniform float uVignette;
    uniform float uGrain;
    uniform vec3 uTint;
    uniform float uTintStrength;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - uCenter;
      float dist = length(dir);

      vec4 col;
      if (uRadial > 0.004) {
        // Desenfoque radial de velocidad: muestrear hacia el centro
        vec4 acc = vec4(0.0);
        float total = 0.0;
        for (int i = 0; i < 6; i++) {
          float t = float(i) / 5.0;
          float scale = 1.0 - uRadial * dist * t * 0.42;
          vec2 suv = uCenter + dir * scale;
          float w = 1.0 - t * 0.62;
          acc += texture2D(tDiffuse, suv) * w;
          total += w;
        }
        col = acc / total;
      } else {
        col = texture2D(tDiffuse, uv);
      }

      // Aberración cromática radial (rojo y azul separados)
      if (uAberration > 0.0001) {
        vec2 off = (dist > 0.0001 ? dir / dist : vec2(0.0)) * uAberration * dist;
        col.r = mix(col.r, texture2D(tDiffuse, uv + off).r, 0.85);
        col.b = mix(col.b, texture2D(tDiffuse, uv - off).b, 0.85);
      }

      // Viñeta cinematográfica
      float vig = 1.0 - uVignette * smoothstep(0.32, 0.92, dist);
      col.rgb *= vig;

      // Grano de película animado
      float g = (hash(uv * vec2(1717.0, 911.0) + fract(uTime * 7.13)) - 0.5) * uGrain;
      col.rgb += g;

      // Tinte de cámara lenta
      col.rgb = mix(col.rgb, col.rgb * uTint, uTintStrength);

      gl_FragColor = col;
    }
  `,
};

export type CinematicPass = ShaderPass;

/** Crea el pase cinematográfico listo para añadir al EffectComposer. */
export function createCinematicPass(): CinematicPass {
  const pass = new ShaderPass(CinematicShader);
  pass.material.blending = THREE.NoBlending;
  return pass;
}
