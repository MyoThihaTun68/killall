import * as THREE from 'three';
import { ShaderMode } from '../types';
import { ProceduralTextureSet } from './textures';

export interface RimUniforms {
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uRimPower: { value: number };
}

export interface CharacterMaterialLibrary {
  rimUniforms: RimUniforms;
  flameUniforms: { uTime: { value: number }; uBoost: { value: number } };
  outlineMeshes: THREE.Mesh[];
  managedPairs: {
    mesh: THREE.Mesh;
    cel: THREE.Material;
    pbr: THREE.Material;
    metallic: THREE.Material;
  }[];
  outlineMaterial: THREE.ShaderMaterial;
  steel: MaterialTriple;
  steelDark: MaterialTriple;
  cuirass: MaterialTriple;
  cloth: MaterialTriple;
  clothAccent: MaterialTriple;
  bone: MaterialTriple;
  wood: MaterialTriple;
  blade: MaterialTriple;
  purpleGrip: MaterialTriple;
  visorVoid: THREE.MeshBasicMaterial;
  soulEmissive: THREE.MeshStandardMaterial;
  soulOrbCore: THREE.MeshBasicMaterial;
  soulFlame: THREE.ShaderMaterial;
  setShaderMode: (mode: ShaderMode) => void;
  setOutlinesVisible: (visible: boolean) => void;
  dispose: () => void;
}

export interface MaterialTriple {
  cel: THREE.Material;
  pbr: THREE.Material;
  metallic: THREE.Material;
}

function enhanceToonWithAnimeRim(
  mat: THREE.MeshToonMaterial,
  rimUniforms: RimUniforms,
  rimScale = 1.0,
): THREE.MeshToonMaterial {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = rimUniforms.uRimColor;
    shader.uniforms.uRimStrength = rimUniforms.uRimStrength;
    shader.uniforms.uRimPower = rimUniforms.uRimPower;
    shader.uniforms.uRimScale = { value: rimScale };

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uRimPower;
      uniform float uRimScale;`,
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      `
      vec3 viewDirNorm = normalize(vViewPosition);
      float fresnel = 1.0 - max(dot(normalize(normal), viewDirNorm), 0.0);
      float rimBand = smoothstep(0.52, 0.86, pow(fresnel, uRimPower));
      float upBias = smoothstep(-0.35, 0.75, normalize(normal).y) * 0.65 + 0.35;
      gl_FragColor.rgb += uRimColor * rimBand * upBias * uRimStrength * uRimScale;
      #include <dithering_fragment>
      `,
    );
  };
  mat.customProgramCacheKey = () => `genshin-toon-rim-${rimScale.toFixed(2)}`;
  return mat;
}

function createOutlineMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color('#130a20') },
      uThickness: { value: 0.0145 },
    },
    vertexShader: `
      uniform float uThickness;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        float dist = max(1.5, -mvPos.z);
        float scaledThickness = uThickness * clamp(dist * 0.24, 0.65, 1.85);
        vec3 extruded = position + normalize(normal) * scaledThickness;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(extruded, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
      }
    `,
    side: THREE.BackSide,
  });
}

function createSoulFlameMaterial(uniforms: { uTime: { value: number }; uBoost: { value: number } }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: uniforms.uTime,
      uBoost: uniforms.uBoost,
      uCoreColor: { value: new THREE.Color('#fdf4ff') },
      uMidColor: { value: new THREE.Color('#d946ef') },
      uOuterColor: { value: new THREE.Color('#6b21a8') },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uBoost;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float heightFactor = pow(vUv.y, 1.35);
        float wave1 = sin(uTime * 5.2 + pos.y * 8.0) * 0.045;
        float wave2 = cos(uTime * 7.6 + pos.y * 12.0 + pos.x * 6.0) * 0.025;
        pos.x += (wave1 + wave2) * heightFactor * (1.0 + uBoost * 0.7);
        pos.z += sin(uTime * 4.4 + pos.y * 7.0) * 0.03 * heightFactor;
        pos.y *= 1.0 + uBoost * 0.45;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uBoost;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 uv = vUv;
        float n = noise(vec2(uv.x * 4.5, uv.y * 5.0 - uTime * 3.8));
        float n2 = noise(vec2(uv.x * 9.0 + 1.7, uv.y * 8.0 - uTime * 5.6));
        float fbm = n * 0.65 + n2 * 0.35;

        float radial = 1.0 - abs(uv.x - 0.5) * 2.0;
        float taper = smoothstep(0.0, 0.16, uv.y) * (1.0 - smoothstep(0.32, 1.0, uv.y + (fbm - 0.5) * 0.35));
        float mask = smoothstep(0.22, 0.75, radial * taper + fbm * 0.25 * taper);

        vec3 col = mix(uOuterColor, uMidColor, smoothstep(0.25, 0.62, mask));
        col = mix(col, uCoreColor, smoothstep(0.68, 0.94, mask * (1.15 - uv.y * 0.5)));

        float hdr = 0.78 + uBoost * 0.45;
        if (mask < 0.08) discard;
        gl_FragColor = vec4(col * hdr, mask * 0.62);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

export function createCharacterMaterialLibrary(textures: ProceduralTextureSet): CharacterMaterialLibrary {
  const rimUniforms: RimUniforms = {
    uRimColor: { value: new THREE.Color('#c084fc') },
    uRimStrength: { value: 0.3 },
    uRimPower: { value: 2.2 },
  };

  const flameUniforms = {
    uTime: { value: 0 },
    uBoost: { value: 0 },
  };

  const outlineMaterial = createOutlineMaterial();
  const outlineMeshes: THREE.Mesh[] = [];
  const managedPairs: CharacterMaterialLibrary['managedPairs'] = [];

  const makeTriple = (opts: {
    color: string;
    map?: THREE.Texture;
    roughnessMap?: THREE.Texture;
    emissive?: string;
    emissiveMap?: THREE.Texture;
    emissiveIntensity?: number;
    pbrRoughness: number;
    pbrMetalness: number;
    metallicRoughness: number;
    metallicMetalness: number;
    rimScale?: number;
    side?: THREE.Side;
  }): MaterialTriple => {
    const cel = enhanceToonWithAnimeRim(
      new THREE.MeshToonMaterial({
        color: opts.color,
        map: opts.map,
        gradientMap: textures.toonGradient,
        emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
        emissiveMap: opts.emissiveMap,
        emissiveIntensity: opts.emissiveIntensity ?? 1.0,
        side: opts.side ?? THREE.FrontSide,
      }),
      rimUniforms,
      opts.rimScale ?? 1.0,
    );

    const pbr = new THREE.MeshStandardMaterial({
      color: opts.color,
      map: opts.map,
      roughnessMap: opts.roughnessMap,
      roughness: opts.pbrRoughness,
      metalness: opts.pbrMetalness,
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
      emissiveMap: opts.emissiveMap,
      emissiveIntensity: opts.emissiveIntensity ?? 1.0,
      side: opts.side ?? THREE.FrontSide,
    });

    const metallic = new THREE.MeshPhysicalMaterial({
      color: opts.color,
      map: opts.map,
      roughnessMap: opts.roughnessMap,
      roughness: opts.metallicRoughness,
      metalness: opts.metallicMetalness,
      clearcoat: opts.metallicMetalness > 0.5 ? 0.45 : 0.05,
      clearcoatRoughness: 0.25,
      sheen: opts.metallicMetalness < 0.2 ? 0.65 : 0.0,
      sheenColor: new THREE.Color('#a855f7'),
      emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color('#000000'),
      emissiveMap: opts.emissiveMap,
      emissiveIntensity: (opts.emissiveIntensity ?? 1.0) * 1.15,
      side: opts.side ?? THREE.FrontSide,
    });

    return { cel, pbr, metallic };
  };

  const steel = makeTriple({
    color: '#9aa2b6',
    map: textures.steelAlbedo,
    roughnessMap: textures.steelRoughness,
    pbrRoughness: 0.36,
    pbrMetalness: 0.78,
    metallicRoughness: 0.22,
    metallicMetalness: 0.92,
    rimScale: 1.15,
  });

  const steelDark = makeTriple({
    color: '#5a6070',
    map: textures.steelAlbedo,
    roughnessMap: textures.steelRoughness,
    pbrRoughness: 0.48,
    pbrMetalness: 0.72,
    metallicRoughness: 0.32,
    metallicMetalness: 0.88,
    rimScale: 0.85,
  });

  const cuirass = makeTriple({
    color: '#9aa2b6',
    map: textures.cuirassAlbedo,
    roughnessMap: textures.steelRoughness,
    emissive: '#e879f9',
    emissiveMap: textures.cuirassEmissive,
    emissiveIntensity: 0.85,
    pbrRoughness: 0.34,
    pbrMetalness: 0.8,
    metallicRoughness: 0.2,
    metallicMetalness: 0.94,
    rimScale: 1.2,
  });

  const cloth = makeTriple({
    color: '#9b6ab0',
    map: textures.clothAlbedo,
    pbrRoughness: 0.88,
    pbrMetalness: 0.04,
    metallicRoughness: 0.82,
    metallicMetalness: 0.06,
    rimScale: 0.95,
    side: THREE.DoubleSide,
  });

  const clothAccent = makeTriple({
    color: '#7d4b94',
    map: textures.clothAlbedo,
    pbrRoughness: 0.84,
    pbrMetalness: 0.05,
    metallicRoughness: 0.76,
    metallicMetalness: 0.08,
    rimScale: 1.0,
    side: THREE.DoubleSide,
  });

  const bone = makeTriple({
    color: '#f2ead8',
    map: textures.boneAlbedo,
    pbrRoughness: 0.68,
    pbrMetalness: 0.06,
    metallicRoughness: 0.56,
    metallicMetalness: 0.12,
    rimScale: 0.9,
  });

  const wood = makeTriple({
    color: '#9e7454',
    map: textures.woodShieldAlbedo,
    pbrRoughness: 0.82,
    pbrMetalness: 0.05,
    metallicRoughness: 0.72,
    metallicMetalness: 0.1,
    rimScale: 0.7,
  });

  const blade = makeTriple({
    color: '#d4d8e2',
    map: textures.bladeAlbedo,
    roughnessMap: textures.steelRoughness,
    pbrRoughness: 0.22,
    pbrMetalness: 0.92,
    metallicRoughness: 0.12,
    metallicMetalness: 0.98,
    rimScale: 1.35,
  });

  const purpleGrip = makeTriple({
    color: '#8e3fd4',
    pbrRoughness: 0.65,
    pbrMetalness: 0.25,
    metallicRoughness: 0.45,
    metallicMetalness: 0.4,
    rimScale: 1.1,
  });

  const visorVoid = new THREE.MeshBasicMaterial({ color: '#090612' });

  const soulEmissive = new THREE.MeshStandardMaterial({
    color: '#f5d0fe',
    emissive: new THREE.Color('#d946ef'),
    emissiveIntensity: 1.0,
    roughness: 0.2,
    metalness: 0.1,
  });

  const soulOrbCore = new THREE.MeshBasicMaterial({
    color: '#fdf4ff',
  });

  const soulFlame = createSoulFlameMaterial(flameUniforms);

  const allTriples = [steel, steelDark, cuirass, cloth, clothAccent, bone, wood, blade, purpleGrip];

  return {
    rimUniforms,
    flameUniforms,
    outlineMeshes,
    managedPairs,
    outlineMaterial,
    steel,
    steelDark,
    cuirass,
    cloth,
    clothAccent,
    bone,
    wood,
    blade,
    purpleGrip,
    visorVoid,
    soulEmissive,
    soulOrbCore,
    soulFlame,
    setShaderMode: (mode: ShaderMode) => {
      for (const entry of managedPairs) {
        entry.mesh.material = entry[mode];
      }
    },
    setOutlinesVisible: (visible: boolean) => {
      for (const om of outlineMeshes) {
        om.visible = visible;
      }
    },
    dispose: () => {
      allTriples.forEach((t) => {
        t.cel.dispose();
        t.pbr.dispose();
        t.metallic.dispose();
      });
      outlineMaterial.dispose();
      visorVoid.dispose();
      soulEmissive.dispose();
      soulOrbCore.dispose();
      soulFlame.dispose();
    },
  };
}

export function createStyledMesh(
  geometry: THREE.BufferGeometry,
  triple: MaterialTriple,
  lib: CharacterMaterialLibrary,
  options?: { outline?: boolean; castShadow?: boolean; receiveShadow?: boolean },
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, triple.cel);
  mesh.castShadow = options?.castShadow ?? true;
  mesh.receiveShadow = options?.receiveShadow ?? true;

  lib.managedPairs.push({
    mesh,
    cel: triple.cel,
    pbr: triple.pbr,
    metallic: triple.metallic,
  });

  if (options?.outline !== false) {
    const outline = new THREE.Mesh(geometry, lib.outlineMaterial);
    outline.castShadow = false;
    outline.receiveShadow = false;
    mesh.add(outline);
    lib.outlineMeshes.push(outline);
  }

  return mesh;
}
