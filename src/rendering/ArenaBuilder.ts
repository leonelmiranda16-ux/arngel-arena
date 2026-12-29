import * as THREE from 'three';
import type { ArenaDefinition, ArenaPillarRuntime, CraterRuntime } from '../types/schema';
import { createArenaTextures, type ArenaTextureSet } from './ProceduralTextures';

export interface PillarVisual {
  group: THREE.Group;
  intactGroup: THREE.Group;
  rubbleGroup: THREE.Group;
  crackBand: THREE.Mesh;
  bodyMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
}

export interface FloorSlabVisual {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  damage: number;
}

export interface BuiltArena {
  group: THREE.Group;
  textures: ArenaTextureSet;
  pillarMeshes: Map<number, PillarVisual>;
  floorSlabs: FloorSlabVisual[];
  deformableFloor: THREE.Mesh;
  lastCraterCount: number;
  skyUniforms?: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunColor: { value: THREE.Color };
  };
  weatherPoints?: THREE.Points;
  weatherVelocities?: Float32Array;
  rainLines?: THREE.LineSegments;
  rainVelocities?: Float32Array;
  dispose: () => void;
}

/**
 * Construye cualquiera de las 9 arenas 3D definidas por JSON con perímetros
 * naturales, terreno extendido, pilares destructibles y partículas ambientales.
 */
export function buildArenaScene(arena: ArenaDefinition, maxAniso: number): BuiltArena {
  const group = new THREE.Group();
  const textures = createArenaTextures(
    arena.theme === 'tournament'
      ? 'desert'
      : arena.theme === 'night_city' || arena.theme === 'frozen_abyss'
        ? 'futuristic'
        : arena.theme === 'collapsing_planet'
          ? 'inferno'
          : arena.theme === 'sky_citadel'
            ? 'colosseum'
            : arena.theme === 'dojo_temple'
              ? 'forest'
              : arena.theme,
    arena.groundColor,
    arena.accentColor,
    maxAniso
  );

  // Domo celestial con gradiente atmosférico y disco solar/lunar sutil
  const { mesh: skyDome, uniforms: skyUniforms } = buildSkyDome(arena);
  group.add(skyDome);

  // Base hundida exterior para que los cráteres reales puedan deprimir el suelo sin atravesar un disco plano
  const outerGround = new THREE.Mesh(
    new THREE.CircleGeometry(140, 48),
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(
        arena.theme === 'inferno'
          ? '#3a0f08'
          : arena.theme === 'sky_citadel'
            ? '#cbd5e1'
            : arena.theme === 'frozen_abyss'
              ? '#102a43'
              : arena.groundColor
      ).multiplyScalar(0.55),
      roughness: arena.theme === 'frozen_abyss' ? 0.35 : 0.94,
      metalness: arena.theme === 'futuristic' || arena.theme === 'frozen_abyss' ? 0.45 : 0.05,
    })
  );
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = -1.26;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // Superficie principal deformable con malla subdividida recortada en círculo
  const skirtMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(arena.groundColor).multiplyScalar(0.68),
    roughness: 0.88,
    metalness: arena.theme === 'futuristic' ? 0.52 : 0.08,
    side: THREE.DoubleSide,
  });
  const skirt = new THREE.Mesh(
    new THREE.CylinderGeometry(arena.radius + 0.55, arena.radius + 1.9, 1.32, 48, 1, true),
    skirtMat
  );
  skirt.position.y = -0.64;
  group.add(skirt);

  const floorGeo = new THREE.PlaneGeometry(arena.radius * 2.1, arena.radius * 2.1, 40, 40);
  floorGeo.rotateX(-Math.PI / 2);
  const fPos = floorGeo.getAttribute('position') as THREE.BufferAttribute;
  const maxFloorR = arena.radius + 0.55;
  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vz = fPos.getZ(i);
    const d = Math.hypot(vx, vz);
    if (d > maxFloorR) {
      fPos.setX(i, (vx / d) * maxFloorR);
      fPos.setZ(i, (vz / d) * maxFloorR);
    }
  }
  fPos.needsUpdate = true;
  floorGeo.computeVertexNormals();

  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.groundMap,
    bumpMap: textures.bumpMap,
    bumpScale: arena.theme === 'futuristic' ? 0.05 : 0.14,
    roughness: arena.theme === 'futuristic' ? 0.32 : arena.theme === 'inferno' ? 0.65 : 0.86,
    metalness: arena.theme === 'futuristic' ? 0.68 : 0.08,
  });
  const deformableFloor = new THREE.Mesh(floorGeo, floorMat);
  deformableFloor.position.y = 0;
  deformableFloor.receiveShadow = true;
  group.add(deformableFloor);

  // Anillo decorativo central (offset + polygonOffset para evitar Z-fighting)
  const ringMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(arena.accentColor),
    emissive: new THREE.Color(arena.accentColor),
    emissiveIntensity: arena.theme === 'futuristic' || arena.theme === 'inferno' ? 0.75 : 0.18,
    roughness: 0.4,
    metalness: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const centerRing = new THREE.Mesh(new THREE.RingGeometry(4.6, 5.05, 48), ringMat);
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.y = 0.025;
  group.add(centerRing);

  const outerRing = new THREE.Mesh(
    new THREE.RingGeometry(arena.radius - 0.55, arena.radius - 0.1, 64),
    ringMat
  );
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.025;
  group.add(outerRing);

  // Anillo visual de peligro ambiental (lava / vacío)
  if (arena.hazard.type !== 'none' && arena.hazard.innerRadius) {
    const hazardColor = arena.hazard.type === 'lava_edge' ? '#ef4444' : '#38bdf8';
    const hazardMat = new THREE.MeshBasicMaterial({
      color: hazardColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const hRing = new THREE.Mesh(
      new THREE.RingGeometry(arena.hazard.innerRadius, arena.radius + 0.6, 64),
      hazardMat
    );
    hRing.rotation.x = -Math.PI / 2;
    hRing.position.y = 0.03;
    group.add(hRing);
  }

  // Elementos perimetrales específicos de cada escenario
  addThemePerimeter(group, arena);

  // Pilares destructibles de varias fases (intacto -> agrietado -> escombros)
  const pillarMeshes = new Map<number, PillarVisual>();
  const ringR = arena.radius * 0.72;
  for (let i = 0; i < arena.pillarCount; i++) {
    const angle = (i / arena.pillarCount) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(angle) * ringR;
    const z = Math.sin(angle) * ringR;
    const pVisual = buildMultiPartPillar(arena);
    pVisual.group.position.set(x, 0, z);
    group.add(pVisual.group);
    pillarMeshes.set(i, pVisual);
  }

  // Losas 3D destructibles en dos anillos concéntricos que se agrietan, levantan e inclinan con cráteres
  const floorSlabs = buildFloorSlabs(arena, textures);
  for (const slab of floorSlabs) {
    group.add(slab.mesh);
  }

  // Sistema de clima / partículas ambientales (incluye lluvia torrencial)
  const { points, velocities, rainLines, rainVelocities } = buildWeatherParticles(arena);
  if (points) group.add(points);
  if (rainLines) group.add(rainLines);

  return {
    group,
    textures,
    pillarMeshes,
    floorSlabs,
    deformableFloor,
    lastCraterCount: 0,
    skyUniforms,
    weatherPoints: points,
    weatherVelocities: velocities,
    rainLines,
    rainVelocities,
    dispose: () => {
      textures.groundMap.dispose();
      textures.bumpMap.dispose();
      textures.contactShadow.dispose();
      textures.crimsonSplatter.dispose();
      textures.groundCrack.dispose();
      textures.auraFlame.dispose();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints || (obj as THREE.LineSegments).isLineSegments) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mm) => mm.dispose());
          else m.material.dispose();
        }
      });
    },
  };
}

function buildSkyDome(arena: ArenaDefinition): {
  mesh: THREE.Mesh;
  uniforms: {
    topColor: { value: THREE.Color };
    horizonColor: { value: THREE.Color };
    sunColor: { value: THREE.Color };
  };
} {
  const topCol = new THREE.Color(arena.skyColor).multiplyScalar(0.58);
  const horizonCol = new THREE.Color(arena.fogColor).lerp(new THREE.Color(arena.accentColor), 0.16);
  const sunCol = new THREE.Color(arena.keyLightColor).lerp(new THREE.Color('#fff7e0'), 0.35);
  const geo = new THREE.SphereGeometry(165, 28, 18);
  const uniforms = {
    topColor: { value: topCol },
    horizonColor: { value: horizonCol },
    sunColor: { value: sunCol },
    sunDir: { value: new THREE.Vector3(0.42, 0.36, -0.83).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 sunColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(vWorldPos.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, topColor, pow(h, 0.62));
        float sunAmt = max(dot(normalize(vWorldPos), sunDir), 0.0);
        col += sunColor * (pow(sunAmt, 38.0) * 0.65 + pow(sunAmt, 6.0) * 0.16);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return { mesh: new THREE.Mesh(geo, mat), uniforms };
}

function buildFloorSlabs(arena: ArenaDefinition, textures: ArenaTextureSet): FloorSlabVisual[] {
  const slabs: FloorSlabVisual[] = [];
  const rings: Array<{ radius: number; count: number; w: number; d: number }> = [
    { radius: arena.radius * 0.34, count: 10, w: 3.1, d: 2.9 },
    { radius: arena.radius * 0.68, count: 16, w: 3.3, d: 3.1 },
  ];
  const slabBaseColor = new THREE.Color(arena.groundColor).multiplyScalar(0.92);
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + (ring.count === 10 ? 0 : 0.14);
      const x = Math.cos(a) * ring.radius;
      const z = Math.sin(a) * ring.radius;
      const geo = new THREE.BoxGeometry(ring.w, 0.34, ring.d);
      const mat = new THREE.MeshStandardMaterial({
        color: slabBaseColor.clone(),
        bumpMap: textures.bumpMap,
        bumpScale: 0.08,
        roughness: arena.theme === 'futuristic' ? 0.36 : 0.86,
        metalness: arena.theme === 'futuristic' ? 0.62 : 0.08,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const baseY = -0.172;
      mesh.position.set(x, baseY, z);
      mesh.rotation.y = -a;
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      slabs.push({ mesh, baseX: x, baseY, baseZ: z, damage: 0 });
    }
  }
  return slabs;
}

function buildMultiPartPillar(arena: ArenaDefinition): PillarVisual {
  const g = new THREE.Group();
  const intactGroup = new THREE.Group();
  const rubbleGroup = new THREE.Group();
  rubbleGroup.visible = false;

  const baseColor =
    arena.theme === 'inferno'
      ? '#2f2124'
      : arena.theme === 'futuristic'
      ? '#334155'
      : arena.theme === 'forest'
      ? '#4b5548'
      : arena.theme === 'desert'
      ? '#b38654'
      : arena.theme === 'ruined_city'
      ? '#66676b'
      : '#c2ab8e';

  const bodyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor),
    roughness: arena.theme === 'futuristic' ? 0.35 : 0.85,
    metalness: arena.theme === 'futuristic' ? 0.72 : 0.08,
    transparent: true,
    opacity: 1,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(arena.accentColor),
    emissive: new THREE.Color(arena.accentColor),
    emissiveIntensity: arena.theme === 'inferno' || arena.theme === 'futuristic' ? 0.9 : 0.2,
    roughness: 0.35,
    metalness: 0.65,
    transparent: true,
    opacity: 1,
  });
  const crackMat = new THREE.MeshBasicMaterial({
    color: '#ff6b22',
    transparent: true,
    opacity: 0,
  });

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.55, 2.05), bodyMat);
  plinth.position.y = 0.275;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const shaftSegs = arena.theme === 'futuristic' ? 6 : 12;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.86, 3.6, shaftSegs), bodyMat);
  shaft.position.y = 2.35;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  const crackBand = new THREE.Mesh(new THREE.CylinderGeometry(0.89, 0.89, 0.42, shaftSegs), crackMat);
  crackBand.position.y = 2.15;

  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.24, shaftSegs), trimMat);
  band.position.y = 2.5;

  const capital = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.48, 1.92), bodyMat);
  capital.position.y = 4.35;
  capital.castShadow = true;

  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), trimMat);
  beacon.position.y = 4.92;

  intactGroup.add(shaft, crackBand, band, capital, beacon);

  // Montón persistente de escombros cuando el pilar cae
  const chunkOffsets: Array<[number, number, number, number, number]> = [
    [-0.55, 0.26, 0.38, 0.62, 0.45],
    [0.48, 0.2, -0.45, 0.54, 0.38],
    [0.12, 0.32, 0.55, 0.72, 0.52],
    [-0.38, 0.22, -0.58, 0.5, 0.4],
    [0.65, 0.16, 0.18, 0.42, 0.3],
    [-0.1, 0.48, 0.05, 0.68, 0.46],
    [-0.85, 0.14, 0.05, 0.38, 0.28],
    [0.15, 0.18, -0.92, 0.46, 0.32],
  ];
  for (let i = 0; i < chunkOffsets.length; i++) {
    const [cx, cy, cz, sx, sy] = chunkOffsets[i];
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(sx * 0.55, 0), bodyMat);
    chunk.position.set(cx, cy, cz);
    chunk.scale.set(1.15, sy / sx, 0.92);
    chunk.rotation.set(i * 0.8, i * 1.3, i * 0.5);
    chunk.castShadow = true;
    chunk.receiveShadow = true;
    rubbleGroup.add(chunk);
  }

  g.add(plinth, intactGroup, rubbleGroup);
  return { group: g, intactGroup, rubbleGroup, crackBand, bodyMat, trimMat };
}

function addThemePerimeter(group: THREE.Group, arena: ArenaDefinition): void {
  const dummy = new THREE.Object3D();

  if (arena.theme === 'colosseum') {
    const wallMat = new THREE.MeshStandardMaterial({ color: '#9c8468', roughness: 0.88, metalness: 0.05 });
    const archCount = 24;
    const colGeo = new THREE.BoxGeometry(1.8, 11, 2.6);
    const cols = new THREE.InstancedMesh(colGeo, wallMat, archCount);
    cols.castShadow = true;
    cols.receiveShadow = true;
    for (let i = 0; i < archCount; i++) {
      const a = (i / archCount) * Math.PI * 2;
      const r = arena.radius + 4.5;
      dummy.position.set(Math.cos(a) * r, 5.2, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 0.92 + (i % 3) * 0.06, 1);
      dummy.updateMatrix();
      cols.setMatrixAt(i, dummy.matrix);
    }
    cols.computeBoundingSphere();
    group.add(cols);

    // Cornisa circular superior
    const cornice = new THREE.Mesh(
      new THREE.TorusGeometry(arena.radius + 4.5, 1.35, 10, 48),
      wallMat
    );
    cornice.rotation.x = Math.PI / 2;
    cornice.position.y = 10.6;
    group.add(cornice);

    // Braseros con llamas
    const flameMat = new THREE.MeshBasicMaterial({ color: '#ff8a24' });
    const standMat = new THREE.MeshStandardMaterial({ color: '#2b241d', metalness: 0.75, roughness: 0.35 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = arena.radius + 1.4;
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 1.6, 8), standMat);
      stand.position.set(Math.cos(a) * r, 0.8, Math.sin(a) * r);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.9, 6), flameMat);
      flame.position.set(Math.cos(a) * r, 1.95, Math.sin(a) * r);
      group.add(stand, flame);
    }
  } else if (arena.theme === 'ruined_city') {
    const bldgMat = new THREE.MeshStandardMaterial({ color: '#474a52', roughness: 0.86, metalness: 0.22 });
    const count = 26;
    const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildings = new THREE.InstancedMesh(bldgGeo, bldgMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.sin(i * 5) * 0.08;
      const r = arena.radius + 12 + (i % 4) * 7;
      const h = 10 + (i * 13) % 24;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 0.5, Math.sin(a) * r);
      dummy.rotation.set(Math.sin(i) * 0.05, -a + 0.2, Math.cos(i) * 0.06);
      dummy.scale.set(5 + (i % 3) * 2.5, h, 5 + ((i + 1) % 3) * 2);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);
    }
    buildings.computeBoundingSphere();
    group.add(buildings);
  } else if (arena.theme === 'forest') {
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.92, metalness: 0.02 });
    const foliageMat = new THREE.MeshStandardMaterial({ color: '#1e4632', roughness: 0.85, metalness: 0.02 });
    const count = 36;
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.35, 0.6, 1, 8), trunkMat, count);
    const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(2.6, 6.8, 8), foliageMat, count);
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.05;
      const r = arena.radius + 4 + (i % 4) * 4.5;
      const h = 6 + (i % 5) * 1.4;
      dummy.position.set(Math.cos(a) * r, h * 0.5, Math.sin(a) * r);
      dummy.rotation.set(0, i * 0.7, 0);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, h + 1.2, Math.sin(a) * r);
      dummy.scale.setScalar(0.9 + (i % 3) * 0.22);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
      tint.setHSL(0.38 + (i % 5) * 0.015, 0.42, 0.22 + (i % 3) * 0.04);
      crowns.setColorAt(i, tint);
    }
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    group.add(trunks, crowns);
  } else if (arena.theme === 'desert') {
    const rockMat = new THREE.MeshStandardMaterial({ color: '#9d6c40', roughness: 0.9, metalness: 0.04 });
    const count = 24;
    const mesas = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.2, 6.2, 1, 7), rockMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 14 + (i % 3) * 10;
      const h = 6 + (i * 7) % 16;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 0.5, Math.sin(a) * r);
      dummy.rotation.set(0, i * 1.1, 0);
      dummy.scale.set(1 + (i % 3) * 0.35, h, 0.8 + (i % 2) * 0.4);
      dummy.updateMatrix();
      mesas.setMatrixAt(i, dummy.matrix);
    }
    mesas.computeBoundingSphere();
    group.add(mesas);
  } else if (arena.theme === 'inferno') {
    const spireMat = new THREE.MeshStandardMaterial({ color: '#1e1316', roughness: 0.78, metalness: 0.25 });
    const lavaMat = new THREE.MeshBasicMaterial({ color: '#ff4500' });
    const lavaSea = new THREE.Mesh(new THREE.RingGeometry(arena.radius + 1.1, 130, 48), lavaMat);
    lavaSea.rotation.x = -Math.PI / 2;
    lavaSea.position.y = -0.3;
    group.add(lavaSea);

    const count = 22;
    const spires = new THREE.InstancedMesh(new THREE.ConeGeometry(2.4, 1, 6), spireMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 7 + (i % 4) * 5;
      const h = 11 + (i * 9) % 18;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 1, Math.sin(a) * r);
      dummy.rotation.set(Math.sin(i) * 0.12, i, Math.cos(i) * 0.12);
      dummy.scale.set(1.2, h, 1.2);
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);
    }
    spires.computeBoundingSphere();
    group.add(spires);
  } else if (arena.theme === 'tournament') {
    // Torneo de las Artes: borde despejado con graderío bajo y banderines orientales
    const curbMat = new THREE.MeshStandardMaterial({ color: '#e6d8c3', roughness: 0.8 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.72 });
    const curb = new THREE.Mesh(new THREE.TorusGeometry(arena.radius + 0.55, 0.42, 8, 48), curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.08;
    group.add(curb);

    // Muros bajos exteriores de público sin tapar la cámara
    const wallCount = 16;
    const banners = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 4.6, 1.5), trimMat, wallCount);
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.12, 6.2, 6), curbMat, wallCount);
    for (let i = 0; i < wallCount; i++) {
      const a = (i / wallCount) * Math.PI * 2;
      const r = arena.radius + 6.5;
      dummy.position.set(Math.cos(a) * r, 3.0, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(i, dummy.matrix);
      dummy.position.set(Math.cos(a) * r, 4.2, Math.sin(a) * r);
      dummy.updateMatrix();
      banners.setMatrixAt(i, dummy.matrix);
    }
    poles.computeBoundingSphere();
    banners.computeBoundingSphere();
    group.add(poles, banners);

    const lowStand = new THREE.Mesh(new THREE.CylinderGeometry(arena.radius + 14, arena.radius + 8, 2.2, 32, 1, true), new THREE.MeshStandardMaterial({ color: '#8c7a62', side: THREE.DoubleSide, roughness: 0.9 }));
    lowStand.position.y = 0.7;
    group.add(lowStand);
  } else if (arena.theme === 'night_city') {
    // Ciudad Nocturna: rascacielos oscuros con ventanas de neón cian y violeta
    const bldgMat = new THREE.MeshStandardMaterial({ color: '#141926', roughness: 0.55, metalness: 0.45 });
    const neonCyan = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
    const neonPink = new THREE.MeshBasicMaterial({ color: '#c084fc' });
    const count = 28;
    const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), bldgMat, count);
    const stripsA = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.25, 1.05), neonCyan, count);
    const stripsB = new THREE.InstancedMesh(new THREE.BoxGeometry(1.05, 0.22, 1.05), neonPink, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 12 + (i % 4) * 6;
      const h = 14 + ((i * 11) % 24);
      const sx = 4.6 + (i % 3) * 2.2;
      const sz = 4.6 + ((i + 1) % 3) * 2.0;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 0.5, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(sx, h, sz);
      dummy.updateMatrix();
      buildings.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, h * 0.72, Math.sin(a) * r);
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      stripsA.setMatrixAt(i, dummy.matrix);

      dummy.position.set(Math.cos(a) * r, h * 0.42, Math.sin(a) * r);
      dummy.scale.set(sx, 1, sz);
      dummy.updateMatrix();
      stripsB.setMatrixAt(i, dummy.matrix);
    }
    buildings.computeBoundingSphere();
    stripsA.computeBoundingSphere();
    stripsB.computeBoundingSphere();
    group.add(buildings, stripsA, stripsB);
  } else if (arena.theme === 'collapsing_planet') {
    // Planeta Colapsando: bloques flotantes, magma resplandeciente y grietas incandescentes
    const magmaMat = new THREE.MeshBasicMaterial({ color: '#ff3b0a' });
    const magmaSea = new THREE.Mesh(new THREE.RingGeometry(arena.radius + 0.9, 132, 48), magmaMat);
    magmaSea.rotation.x = -Math.PI / 2;
    magmaSea.position.y = -0.28;
    group.add(magmaSea);

    const shardMat = new THREE.MeshStandardMaterial({ color: '#241819', roughness: 0.85, metalness: 0.15, emissive: '#7c2d12', emissiveIntensity: 0.35 });
    const count = 30;
    const chunks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(2.2, 0), shardMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 5 + (i % 5) * 5.2;
      const y = 1.5 + (i % 6) * 2.8;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(i * 0.7, i * 1.1, i * 0.4);
      dummy.scale.set(0.8 + (i % 3) * 0.55, 0.7 + ((i + 1) % 3) * 0.45, 0.8 + (i % 2) * 0.4);
      dummy.updateMatrix();
      chunks.setMatrixAt(i, dummy.matrix);
    }
    chunks.computeBoundingSphere();
    group.add(chunks);
  } else if (arena.theme === 'sky_citadel') {
    // Ciudadela Celeste: aro de mármol y bronce, obeliscos dorados y nubes flotantes
    const marbleMat = new THREE.MeshStandardMaterial({ color: '#f1ece1', roughness: 0.55, metalness: 0.12 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.28, metalness: 0.85, emissive: '#ca8a04', emissiveIntensity: 0.22 });
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.96, transparent: true, opacity: 0.72 });

    const rim = new THREE.Mesh(new THREE.TorusGeometry(arena.radius + 0.7, 0.5, 10, 64), goldMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.08;
    group.add(rim);

    const colCount = 12;
    const cols = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.65, 0.85, 11.5, 10), marbleMat, colCount);
    const caps = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.95, 0), goldMat, colCount);
    for (let i = 0; i < colCount; i++) {
      const a = (i / colCount) * Math.PI * 2;
      const r = arena.radius + 5.2;
      dummy.position.set(Math.cos(a) * r, 5.2, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 0.9 + (i % 2) * 0.25, 1);
      dummy.updateMatrix();
      cols.setMatrixAt(i, dummy.matrix);
      dummy.position.set(Math.cos(a) * r, 11.9 + (i % 2) * 1.4, Math.sin(a) * r);
      dummy.scale.set(0.85, 1.4, 0.85);
      dummy.updateMatrix();
      caps.setMatrixAt(i, dummy.matrix);
    }
    cols.computeBoundingSphere();
    caps.computeBoundingSphere();
    group.add(cols, caps);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(arena.radius + 5.2, 0.22, 8, 64), goldMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 14.2;
    group.add(halo);

    const clouds = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(3.8, 1), cloudMat, 22);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const r = arena.radius + 14 + (i % 4) * 7;
      dummy.position.set(Math.cos(a) * r, -3.6 - (i % 3) * 1.8, Math.sin(a) * r);
      dummy.rotation.set(0, i * 0.6, 0);
      dummy.scale.set(2.4 + (i % 3) * 0.8, 0.45, 1.8 + (i % 2) * 0.6);
      dummy.updateMatrix();
      clouds.setMatrixAt(i, dummy.matrix);
    }
    clouds.computeBoundingSphere();
    group.add(clouds);
  } else if (arena.theme === 'frozen_abyss') {
    // Abismo Glacial: lago helado exterior, agujas de hielo translúcido y banda aurora
    const iceSea = new THREE.Mesh(
      new THREE.RingGeometry(arena.radius + 0.8, 130, 48),
      new THREE.MeshStandardMaterial({ color: '#0c2d48', roughness: 0.14, metalness: 0.55 })
    );
    iceSea.rotation.x = -Math.PI / 2;
    iceSea.position.y = -0.35;
    group.add(iceSea);

    const spireMat = new THREE.MeshStandardMaterial({ color: '#bae6fd', roughness: 0.16, metalness: 0.25, emissive: '#0284c7', emissiveIntensity: 0.28 });
    const count = 26;
    const spires = new THREE.InstancedMesh(new THREE.ConeGeometry(2.2, 1, 6), spireMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 6.5 + (i % 4) * 5.2;
      const h = 9 + ((i * 7) % 16);
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 0.8, Math.sin(a) * r);
      dummy.rotation.set(Math.sin(i) * 0.18, i * 0.8, Math.cos(i) * 0.18);
      dummy.scale.set(0.9 + (i % 3) * 0.35, h, 0.9 + (i % 2) * 0.3);
      dummy.updateMatrix();
      spires.setMatrixAt(i, dummy.matrix);
    }
    spires.computeBoundingSphere();
    group.add(spires);

    const auroraA = new THREE.Mesh(
      new THREE.TorusGeometry(arena.radius + 20, 0.9, 6, 64),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.28 })
    );
    auroraA.rotation.set(Math.PI / 2.25, 0.2, 0.1);
    auroraA.position.y = 22;
    group.add(auroraA);
  } else if (arena.theme === 'dojo_temple') {
    // Templo del Vacío: bordillo de piedra, cuatro arcos torii carmesí y muralla baja
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#57534e', roughness: 0.86, metalness: 0.08 });
    const crimsonMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.55, metalness: 0.12 });
    const darkRoofMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.72, metalness: 0.2 });

    const border = new THREE.Mesh(new THREE.TorusGeometry(arena.radius + 0.55, 0.38, 8, 48), stoneMat);
    border.rotation.x = Math.PI / 2;
    border.position.y = 0.08;
    group.add(border);

    // 4 puertas torii orientadas hacia el centro
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const gate = new THREE.Group();
      const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.2, 8), crimsonMat);
      postL.position.set(-2.6, 4.1, 0);
      const postR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 8.2, 8), crimsonMat);
      postR.position.set(2.6, 4.1, 0);
      const beamTop = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.65, 0.7), crimsonMat);
      beamTop.position.set(0, 8.1, 0);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.32, 1.05), darkRoofMat);
      cap.position.set(0, 8.55, 0);
      const beamMid = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.42, 0.42), crimsonMat);
      beamMid.position.set(0, 6.4, 0);
      gate.add(postL, postR, beamTop, cap, beamMid);
      const r = arena.radius + 4.8;
      gate.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      gate.rotation.y = -a + Math.PI / 2;
      group.add(gate);
    }
  } else {
    // Escenario futurista: torres de energía y anillos orbitales flotantes
    const pylonMat = new THREE.MeshStandardMaterial({ color: '#273449', metalness: 0.82, roughness: 0.25 });
    const neonMat = new THREE.MeshBasicMaterial({ color: arena.accentColor });
    const count = 12;
    const pylons = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 10, 1.1), pylonMat, count);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const r = arena.radius + 2.8;
      dummy.position.set(Math.cos(a) * r, 4.6, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, 0.85 + (i % 2) * 0.3, 1);
      dummy.updateMatrix();
      pylons.setMatrixAt(i, dummy.matrix);
    }
    pylons.computeBoundingSphere();
    group.add(pylons);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(arena.radius + 2.8, 0.18, 8, 64), neonMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 9.2;
    group.add(halo);
  }
}

function buildWeatherParticles(arena: ArenaDefinition): {
  points?: THREE.Points;
  velocities?: Float32Array;
  rainLines?: THREE.LineSegments;
  rainVelocities?: Float32Array;
} {
  if (arena.weather === 'clear') return {};
  if (arena.weather === 'rain') {
    const count = 240;
    const positions = new Float32Array(count * 6);
    const velocities = new Float32Array(count * 3);
    const spread = arena.radius + 14;
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * spread * 2;
      const y = Math.random() * 20 + 0.5;
      const z = (Math.random() - 0.5) * spread * 2;
      const idx = i * 6;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
      positions[idx + 3] = x + 0.14;
      positions[idx + 4] = y - 1.15;
      positions[idx + 5] = z + 0.08;

      velocities[i * 3] = 1.8;
      velocities[i * 3 + 1] = -22 - Math.random() * 6;
      velocities[i * 3 + 2] = 0.8;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    return { rainLines: new THREE.LineSegments(geo, mat), rainVelocities: velocities };
  }

  const count = 180;
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = Math.random() * (arena.radius + 10);
    const a = Math.random() * Math.PI * 2;
    positions[i * 3] = Math.cos(a) * r;
    positions[i * 3 + 1] = Math.random() * 14 + 0.5;
    positions[i * 3 + 2] = Math.sin(a) * r;

    if (arena.weather === 'embers') {
      velocities[i * 3] = (Math.random() - 0.5) * 0.6;
      velocities[i * 3 + 1] = 1.6 + Math.random() * 1.4;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    } else if (arena.weather === 'fireflies') {
      velocities[i * 3] = (Math.random() - 0.5) * 0.5;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.35;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.5;
    } else if (arena.weather === 'sparks') {
      velocities[i * 3] = (Math.random() - 0.5) * 1.1;
      velocities[i * 3 + 1] = 0.8 + Math.random() * 1.1;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 1.1;
    } else {
      velocities[i * 3] = 0.9 + Math.random() * 0.8;
      velocities[i * 3 + 1] = -0.35 - Math.random() * 0.4;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
  }
  const colorMap: Record<ArenaDefinition['weather'], string> = {
    clear: '#ffffff',
    dust: '#e7c99e',
    embers: '#ff7b29',
    fireflies: '#86efac',
    ash: '#cbd5e1',
    sparks: '#7dd3fc',
    rain: '#bae6fd',
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorMap[arena.weather],
    size: arena.weather === 'fireflies' ? 0.24 : 0.18,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: arena.weather === 'embers' || arena.weather === 'fireflies' || arena.weather === 'sparks' ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  return { points: new THREE.Points(geo, mat), velocities };
}

export function syncArenaPillars(built: BuiltArena, pillars: ArenaPillarRuntime[]): void {
  for (const p of pillars) {
    const pv = built.pillarMeshes.get(p.id);
    if (!pv) continue;
    pv.intactGroup.visible = !p.destroyed;
    pv.rubbleGroup.visible = p.destroyed;
    if (!p.destroyed) {
      const ratio = Math.max(0, Math.min(1, p.hp / Math.max(1, p.maxHp)));
      const damage = 1 - ratio;
      pv.intactGroup.rotation.z = damage > 0.28 ? (p.id % 2 === 0 ? 1 : -1) * (damage - 0.28) * 0.22 : 0;
      (pv.crackBand.material as THREE.MeshBasicMaterial).opacity = damage > 0.25 ? Math.min(0.85, (damage - 0.25) * 1.15) : 0;
    }
  }
}

export function damageFloorSlabs(built: BuiltArena, craters: CraterRuntime[]): void {
  if (craters.length === 0) return;
  for (const slab of built.floorSlabs) {
    let maxInfluence = 0;
    let tiltX = 0;
    let tiltZ = 0;
    for (const c of craters) {
      const dx = slab.baseX - c.x;
      const dz = slab.baseZ - c.z;
      const dist = Math.hypot(dx, dz);
      const range = c.radius * 1.45 + 1.8;
      if (dist < range) {
        const inf = 1 - dist / range;
        if (inf > maxInfluence) maxInfluence = inf;
        const n = Math.max(0.15, dist);
        tiltX += (dz / n) * inf * 0.24;
        tiltZ -= (dx / n) * inf * 0.24;
      }
    }
    if (maxInfluence > slab.damage) {
      slab.damage = maxInfluence;
      // Las losas cercanas al cráter se levantan/inclinan como pavimento destrozado
      slab.mesh.position.y = slab.baseY + (maxInfluence > 0.65 ? -0.18 * maxInfluence : 0.18 * maxInfluence);
      slab.mesh.rotation.x = THREE.MathUtils.clamp(tiltX, -0.3, 0.3);
      slab.mesh.rotation.z = THREE.MathUtils.clamp(tiltZ, -0.3, 0.3);
      const mat = slab.mesh.material as THREE.MeshStandardMaterial;
      mat.color.multiplyScalar(1 - maxInfluence * 0.28);
      mat.roughness = Math.min(0.98, mat.roughness + maxInfluence * 0.14);
    }
  }
}

/** Deforma físicamente los vértices del suelo para reflejar cráteres reales. */
export function deformFloorMesh(built: BuiltArena, craters: CraterRuntime[]): void {
  if (craters.length === built.lastCraterCount) return;
  built.lastCraterCount = craters.length;
  const posAttr = built.deformableFloor.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    let depression = 0;
    for (const c of craters) {
      const d = Math.hypot(vx - c.x, vz - c.z);
      if (d < c.radius) {
        const t = d / Math.max(0.1, c.radius);
        depression += (1 - t * t) * Math.min(1.1, c.radius * 0.22);
      }
    }
    posAttr.setY(i, -Math.min(1.1, depression));
  }
  posAttr.needsUpdate = true;
  built.deformableFloor.geometry.computeVertexNormals();
}
