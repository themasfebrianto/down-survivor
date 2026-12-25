import * as THREE from 'three';

const VERTEX_SHADER = /* glsl */ `
  attribute vec4 aUvRect;
  attribute vec3 aColor;
  attribute float aFlash;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFlash;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv * aUvRect.zw + aUvRect.xy;
    vColor = aColor;
    vFlash = aFlash;

    vec4 worldPosition = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vWorldPos = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uAlbedoMap;
  uniform sampler2D uNormalMap;
  uniform vec3 uLightPos;
  uniform vec3 uLightColor;
  uniform float uLightIntensity;
  uniform float uEmissiveBoost;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vFlash;
  varying vec3 vWorldPos;

  void main() {
    vec4 tex = texture2D(uAlbedoMap, vUv);
    if (tex.a < 0.08) discard;

    vec3 nSample = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
    vec3 normal = normalize(vec3(nSample.x, nSample.y, max(0.32, nSample.z)));

    // Crisp moonlit directional light for stone bevel & sprite relief
    vec3 moonDir = normalize(vec3(-0.32, 0.52, 0.79));
    float moonNdotL = max(dot(normal, moonDir), 0.0);

    vec3 toLight = uLightPos - vWorldPos;
    float dist = length(toLight);
    vec3 lightDir = toLight / max(dist, 0.001);
    float attenuation = 1.0 / (1.0 + 0.014 * dist * dist);

    float ndotl = max(dot(normal, lightDir), 0.0);
    vec3 ambient = vec3(0.58, 0.64, 0.80);
    vec3 moonLight = vec3(0.26, 0.31, 0.44) * moonNdotL;
    vec3 dynamicLight = uLightColor * (ndotl * uLightIntensity * attenuation);

    vec3 lit = tex.rgb * vColor * (ambient + moonLight + dynamicLight + vec3(uEmissiveBoost));
    vec3 finalRgb = mix(lit, vec3(1.0, 1.0, 1.0), clamp(vFlash, 0.0, 1.0));

    gl_FragColor = vec4(finalRgb, tex.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export class InstancedSpriteBatch {
  public readonly mesh: THREE.InstancedMesh;
  public readonly capacity: number;

  private readonly uvArray: Float32Array;
  private readonly colorArray: Float32Array;
  private readonly flashArray: Float32Array;

  private readonly uvAttr: THREE.InstancedBufferAttribute;
  private readonly colorAttr: THREE.InstancedBufferAttribute;
  private readonly flashAttr: THREE.InstancedBufferAttribute;

  private readonly material: THREE.ShaderMaterial;
  private readonly dummy = new THREE.Object3D();

  constructor(
    capacity: number,
    albedoMap: THREE.Texture,
    normalMap: THREE.Texture,
    options?: {
      additive?: boolean;
      emissiveBoost?: number;
      renderOrder?: number;
    }
  ) {
    this.capacity = capacity;

    const geo = new THREE.PlaneGeometry(1, 1);
    this.uvArray = new Float32Array(capacity * 4);
    this.colorArray = new Float32Array(capacity * 3);
    this.flashArray = new Float32Array(capacity);

    this.colorArray.fill(1.0);

    this.uvAttr = new THREE.InstancedBufferAttribute(this.uvArray, 4);
    this.uvAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aUvRect', this.uvAttr);

    this.colorAttr = new THREE.InstancedBufferAttribute(this.colorArray, 3);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aColor', this.colorAttr);

    this.flashAttr = new THREE.InstancedBufferAttribute(this.flashArray, 1);
    this.flashAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aFlash', this.flashAttr);

    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: options?.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: {
        uAlbedoMap: { value: albedoMap },
        uNormalMap: { value: normalMap },
        uLightPos: { value: new THREE.Vector3(0, 2.5, 0) },
        uLightColor: { value: new THREE.Color(0.65, 0.85, 1.0) },
        uLightIntensity: { value: 1.35 },
        uEmissiveBoost: { value: options?.emissiveBoost ?? 0.0 },
      },
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    if (options?.renderOrder !== undefined) {
      this.mesh.renderOrder = options.renderOrder;
    }
  }

  public setDynamicLight(x: number, y: number, z: number, r: number, g: number, b: number, intensity: number): void {
    this.material.uniforms.uLightPos.value.set(x, y, z);
    this.material.uniforms.uLightColor.value.setRGB(r, g, b);
    this.material.uniforms.uLightIntensity.value = intensity;
  }

  public setInstance(
    index: number,
    worldX: number,
    worldY: number,
    worldZ: number,
    scaleX: number,
    scaleY: number,
    rotZ: number,
    tiltX: number,
    uvRect: [number, number, number, number],
    r: number = 1,
    g: number = 1,
    b: number = 1,
    flash: number = 0
  ): void {
    this.dummy.position.set(worldX, worldY, worldZ);
    this.dummy.rotation.set(tiltX, 0, rotZ);
    this.dummy.scale.set(scaleX, scaleY, 1);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(index, this.dummy.matrix);

    const uvOff = index * 4;
    this.uvArray[uvOff] = uvRect[0];
    this.uvArray[uvOff + 1] = uvRect[1];
    this.uvArray[uvOff + 2] = uvRect[2];
    this.uvArray[uvOff + 3] = uvRect[3];

    const cOff = index * 3;
    this.colorArray[cOff] = r;
    this.colorArray[cOff + 1] = g;
    this.colorArray[cOff + 2] = b;

    this.flashArray[index] = flash;
  }

  public commit(activeCount: number): void {
    this.mesh.count = activeCount;
    if (activeCount > 0) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.uvAttr.needsUpdate = true;
      this.colorAttr.needsUpdate = true;
      this.flashAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
