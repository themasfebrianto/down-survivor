import * as THREE from 'three';

export interface AtlasFrameMeta {
  frame: { x: number; y: number; w: number; h: number };
  uvRect: [number, number, number, number];
  pivot: [number, number];
}

export interface AtlasJsonData {
  meta: {
    image: string;
    normalMap: string;
    size: { w: number; h: number };
    padding: number;
  };
  frames: Record<string, AtlasFrameMeta>;
  animations: Record<string, string[]>;
}

export interface LoadedAtlas {
  data: AtlasJsonData;
  albedoTexture: THREE.Texture;
  normalTexture: THREE.Texture;
  getFrameUv: (frameName: string) => [number, number, number, number];
  getAnimUv: (animName: string, phase: number) => [number, number, number, number];
}

const FALLBACK_UV: [number, number, number, number] = [0, 0, 0.03125, 0.03125];

export async function loadEntityAtlas(): Promise<LoadedAtlas> {
  const bust = `?v=${Date.now()}`;
  const resp = await fetch(`/atlases/entities.json${bust}`);
  const data = (await resp.json()) as AtlasJsonData;

  const loader = new THREE.TextureLoader();

  const [albedoTexture, normalTexture] = await Promise.all([
    loader.loadAsync(`/atlases/entities_albedo.png${bust}`),
    loader.loadAsync(`/atlases/entities_normal.png${bust}`),
  ]);

  albedoTexture.magFilter = THREE.NearestFilter;
  albedoTexture.minFilter = THREE.NearestFilter;
  albedoTexture.generateMipmaps = false;
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.needsUpdate = true;

  normalTexture.magFilter = THREE.NearestFilter;
  normalTexture.minFilter = THREE.NearestFilter;
  normalTexture.generateMipmaps = false;
  normalTexture.colorSpace = THREE.NoColorSpace;
  normalTexture.needsUpdate = true;

  const getFrameUv = (frameName: string): [number, number, number, number] => {
    return data.frames[frameName]?.uvRect ?? FALLBACK_UV;
  };

  const getAnimUv = (animName: string, phase: number): [number, number, number, number] => {
    const seq = data.animations[animName];
    if (!seq || seq.length === 0) return getFrameUv(animName);
    const idx = Math.abs(Math.floor(phase)) % seq.length;
    return getFrameUv(seq[idx]);
  };

  return {
    data,
    albedoTexture,
    normalTexture,
    getFrameUv,
    getAnimUv,
  };
}
