import * as THREE from 'three';
import {
  EffectComposer,
  EffectPass,
  RenderPass,
  SelectiveBloomEffect,
} from 'postprocessing';
import {
  BulletKind,
  EnemyType,
  GameEngine,
  MAX_BULLETS,
  MAX_DAMAGE_NUMBERS,
  MAX_ENEMIES,
  MAX_ENEMY_PROJECTILES,
  MAX_GEMS,
  MAX_VFX,
  VfxType,
} from '../core/GameEngine';
import {
  getWeaponGripPoint,
  getWeaponMuzzlePoint,
  WEAPON_PRESENTATION,
} from '../core/weaponPresentation';
import { StatusFlag } from '../core/types';
import { LoadedAtlas } from './AtlasLoader';
import { InstancedSpriteBatch } from './InstancedSpriteBatch';

const CAMERA_TILT_RAD = -0.68; // ~39 deg billboard pitch facing OrthographicCamera
const FLOOR_GRID_HALF = 10; // 21x21 tiles
const FLOOR_TILE_WORLD_SIZE = 3.2;

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.62, 0.84, 1.0];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function hashTile2D(ix: number, iy: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export class ArenaRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly damageCanvas: HTMLCanvasElement;
  private readonly damageContext: CanvasRenderingContext2D | null;
  private readonly projectedPoint = new THREE.Vector3();
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.OrthographicCamera;
  private readonly atlas: LoadedAtlas;

  private readonly floorBatch: InstancedSpriteBatch;
  private readonly decalBatch: InstancedSpriteBatch;
  private readonly auraBatch: InstancedSpriteBatch;
  private readonly shadowBatch: InstancedSpriteBatch;
  private readonly entityBatch: InstancedSpriteBatch;
  private readonly vfxBatch: InstancedSpriteBatch;

  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();
  private readonly ndcVec = new THREE.Vector2();

  private camX = 0;
  private camY = 0;
  private viewHalfHeight = 9.2;
  private animClock = 0;

  constructor(container: HTMLElement, atlas: LoadedAtlas) {
    this.atlas = atlas;

    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setClearColor(0x141926, 1);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const aspect = Math.max(0.1, container.clientWidth / Math.max(1, container.clientHeight));
    this.camera = new THREE.OrthographicCamera(
      -this.viewHalfHeight * aspect,
      this.viewHalfHeight * aspect,
      this.viewHalfHeight,
      -this.viewHalfHeight,
      0.1,
      100
    );
    this.camera.position.set(0, 16, 13);
    this.camera.lookAt(0, 0, 0);

    const floorCapacity = (FLOOR_GRID_HALF * 2 + 1) * (FLOOR_GRID_HALF * 2 + 1);
    this.floorBatch = new InstancedSpriteBatch(
      floorCapacity,
      atlas.albedoTexture,
      atlas.normalTexture,
      { renderOrder: 0 }
    );

    this.decalBatch = new InstancedSpriteBatch(
      floorCapacity * 2,
      atlas.albedoTexture,
      atlas.normalTexture,
      { renderOrder: 1 }
    );

    this.auraBatch = new InstancedSpriteBatch(
      4,
      atlas.albedoTexture,
      atlas.normalTexture,
      { additive: true, emissiveBoost: 0.25, renderOrder: 2 }
    );

    this.shadowBatch = new InstancedSpriteBatch(
      MAX_ENEMIES + 4,
      atlas.albedoTexture,
      atlas.normalTexture,
      { renderOrder: 3 }
    );

    this.entityBatch = new InstancedSpriteBatch(
      MAX_ENEMIES * 2 + MAX_GEMS + 16,
      atlas.albedoTexture,
      atlas.normalTexture,
      { renderOrder: 4 }
    );

    this.vfxBatch = new InstancedSpriteBatch(
      MAX_BULLETS + MAX_ENEMY_PROJECTILES + MAX_VFX + 8,
      atlas.albedoTexture,
      atlas.normalTexture,
      { additive: true, emissiveBoost: 0.45, renderOrder: 5 }
    );

    this.scene.add(this.floorBatch.mesh);
    this.scene.add(this.decalBatch.mesh);
    this.scene.add(this.auraBatch.mesh);
    this.scene.add(this.shadowBatch.mesh);
    this.scene.add(this.entityBatch.mesh);
    this.scene.add(this.vfxBatch.mesh);

    const selectiveBloom = new SelectiveBloomEffect(this.scene, this.camera, {
      intensity: 0.85,
      luminanceThreshold: 0.48,
      luminanceSmoothing: 0.12,
      mipmapBlur: true,
    });
    selectiveBloom.selection.add(this.vfxBatch.mesh);
    selectiveBloom.selection.add(this.auraBatch.mesh);
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new EffectPass(this.camera, selectiveBloom));

    this.damageCanvas = document.createElement('canvas');
    this.damageCanvas.className = 'damage-number-canvas';
    container.appendChild(this.damageCanvas);
    this.damageContext = this.damageCanvas.getContext('2d');
    this.resize(container.clientWidth, container.clientHeight);
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, width);
    const h = Math.max(1, height);
    const aspect = w / h;
    this.camera.left = -this.viewHalfHeight * aspect;
    this.camera.right = this.viewHalfHeight * aspect;
    this.camera.top = this.viewHalfHeight;
    this.camera.bottom = -this.viewHalfHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.damageCanvas.width = Math.max(1, Math.round(w * pixelRatio));
    this.damageCanvas.height = Math.max(1, Math.round(h * pixelRatio));
    this.damageCanvas.style.width = `${w}px`;
    this.damageCanvas.style.height = `${h}px`;
    this.damageContext?.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  }

  public screenToSimWorld(clientX: number, clientY: number, out: { x: number; y: number }): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    this.ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.ndcVec, this.camera);
    if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
      out.x = this.rayHit.x;
      out.y = -this.rayHit.z;
    }
  }

  public render(engine: GameEngine, dt: number): void {
    this.animClock += dt;

    // Smooth camera follow + trauma shake
    this.camX += (engine.playerX - this.camX) * Math.min(1, dt * 10);
    this.camY += (engine.playerY - this.camY) * Math.min(1, dt * 10);

    const shakeMag = engine.cameraTrauma * engine.cameraTrauma * 0.42;
    const shakeX = (Math.random() * 2 - 1) * shakeMag;
    const shakeZ = (Math.random() * 2 - 1) * shakeMag;

    this.camera.position.set(this.camX + shakeX, 16, -this.camY + 13 + shakeZ);
    this.camera.lookAt(this.camX + shakeX, 0, -this.camY + shakeZ);

    // Dynamic point light follows player / muzzle flash / class accent
    const [accR, accG, accB] = parseHexColor(engine.activeClass.accentColor);
    const hasFlash = engine.muzzleFlashTimer > 0 || engine.meleeSwingTimer > 0.1;
    const lightR = hasFlash ? 1.0 : 0.42 + accR * 0.45;
    const lightG = hasFlash ? 0.88 : 0.48 + accG * 0.45;
    const lightB = hasFlash ? 0.55 : 0.58 + accB * 0.45;
    const lightInt = hasFlash ? 1.75 : 1.18;

    this.floorBatch.setDynamicLight(engine.playerX, 2.6, -engine.playerY, lightR, lightG, lightB, lightInt);
    this.decalBatch.setDynamicLight(engine.playerX, 2.6, -engine.playerY, lightR, lightG, lightB, lightInt);
    this.entityBatch.setDynamicLight(engine.playerX, 2.6, -engine.playerY, lightR, lightG, lightB, lightInt);

    // 1. Endless Seamless Floor Grid + Deterministic Environmental Decals
    const floorUv = this.atlas.getFrameUv('floor_tile_0');
    const runeUv = this.atlas.getFrameUv('ground_rune_0');
    const cracksUv = this.atlas.getFrameUv('ground_cracks_0');
    const tuftUv = this.atlas.getFrameUv('ground_tuft_0');

    const centerTileX = Math.round(this.camX / FLOOR_TILE_WORLD_SIZE);
    const centerTileY = Math.round(this.camY / FLOOR_TILE_WORLD_SIZE);
    let fIdx = 0;
    let dIdx = 0;

    for (let gy = -FLOOR_GRID_HALF; gy <= FLOOR_GRID_HALF; gy++) {
      for (let gx = -FLOOR_GRID_HALF; gx <= FLOOR_GRID_HALF; gx++) {
        const tx = centerTileX + gx;
        const ty = centerTileY + gy;
        const wx = tx * FLOOR_TILE_WORLD_SIZE;
        const wy = ty * FLOOR_TILE_WORLD_SIZE;

        const h1 = hashTile2D(tx, ty);
        const h2 = hashTile2D(tx + 911, ty - 419);
        const rotQuarter = Math.floor(h1 * 4) * (Math.PI * 0.5);
        const shade = 0.88 + h2 * 0.22;
        const coolTint = 0.96 + (1.0 - h2) * 0.08;

        this.floorBatch.setInstance(
          fIdx++,
          wx,
          0,
          -wy,
          FLOOR_TILE_WORLD_SIZE,
          FLOOR_TILE_WORLD_SIZE,
          rotQuarter,
          -Math.PI / 2,
          floorUv,
          shade * 0.95,
          shade,
          shade * coolTint,
          0
        );

        // Environmental ground storytelling decals (~42% of tiles)
        if (h1 < 0.09) {
          this.decalBatch.setInstance(
            dIdx++,
            wx,
            0.004,
            -wy,
            1.65,
            1.65,
            0,
            -Math.PI / 2,
            runeUv,
            0.95,
            1.05,
            1.15,
            0
          );
        } else if (h1 < 0.28) {
          const ox = (h2 - 0.5) * 1.4;
          const oy = (hashTile2D(tx - 37, ty + 73) - 0.5) * 1.4;
          this.decalBatch.setInstance(
            dIdx++,
            wx + ox,
            0.004,
            -(wy + oy),
            1.05,
            1.05,
            rotQuarter,
            -Math.PI / 2,
            cracksUv,
            1.0,
            1.0,
            1.05,
            0
          );
        } else if (h1 < 0.44) {
          const ox = (h2 - 0.5) * 1.6;
          const oy = (hashTile2D(tx + 53, ty - 29) - 0.5) * 1.6;
          this.decalBatch.setInstance(
            dIdx++,
            wx + ox,
            0.005,
            -(wy + oy),
            0.78,
            0.78,
            0,
            -Math.PI / 2,
            tuftUv,
            0.95,
            1.08,
            1.0,
            0
          );
        }
      }
    }
    if (engine.shrineVisible) {
      this.decalBatch.setInstance(
        dIdx++,
        engine.shrineX,
        0.007,
        -engine.shrineY,
        2.1,
        2.1,
        this.animClock * 0.12,
        -Math.PI / 2,
        runeUv,
        1.2,
        0.78,
        0.32,
        0
      );
    }
    this.floorBatch.commit(fIdx);
    this.decalBatch.commit(dIdx);

    // 1b. Player Lantern / Arcane Ground Aura
    const auraUv = this.atlas.getFrameUv('player_aura_0');
    const auraPulse = 4.6 + Math.sin(this.animClock * 3.2) * 0.22 + (hasFlash ? 0.65 : 0);
    this.auraBatch.setInstance(
      0,
      engine.playerX,
      0.008,
      -engine.playerY,
      auraPulse,
      auraPulse,
      0,
      -Math.PI / 2,
      auraUv,
      hasFlash ? 1.0 : 0.35 + accR * 0.65,
      hasFlash ? 0.88 : 0.35 + accG * 0.65,
      hasFlash ? 0.55 : 0.35 + accB * 0.65,
      0
    );
    let auraCount = 1;
    if (engine.shrineVisible) {
      const shrinePulse = 2.65 + Math.sin(this.animClock * 4) * 0.18;
      this.auraBatch.setInstance(
        auraCount++,
        engine.shrineX,
        0.009,
        -engine.shrineY,
        shrinePulse,
        shrinePulse,
        0,
        -Math.PI / 2,
        auraUv,
        1.0,
        0.58,
        0.18,
        0
      );
    }
    this.auraBatch.commit(auraCount);

    // 2. Drop Shadows
    const shadowUv = this.atlas.getFrameUv('drop_shadow_0');
    let sIdx = 0;
    this.shadowBatch.setInstance(
      sIdx++,
      engine.playerX,
      0.012,
      -engine.playerY + 0.12,
      1.05,
      0.55,
      0,
      -Math.PI / 2,
      shadowUv
    );

    for (let i = 0; i < engine.enemyCount; i++) {
      const et = engine.enemyType[i];
      const sz = et === EnemyType.BOSS_WARDEN ? 2.2 : et === EnemyType.BRUTE ? 1.35 : 0.85;
      this.shadowBatch.setInstance(
        sIdx++,
        engine.enemyX[i],
        0.01,
        -engine.enemyY[i] + 0.1,
        sz,
        sz * 0.52,
        0,
        -Math.PI / 2,
        shadowUv
      );
    }
    this.shadowBatch.commit(sIdx);

    // 3. Main Entities (XP Gems, Enemies, Status Icons, Player, Weapon)
    let eIdx = 0;
    const burnIconUv = this.atlas.getAnimUv('icon_burn', this.animClock * 8);
    const freezeIconUv = this.atlas.getAnimUv('icon_freeze', this.animClock * 6);

    // XP Gems
    for (let i = 0; i < engine.gemCount; i++) {
      const isLarge = engine.gemIsLarge[i] === 1;
      const uv = this.atlas.getAnimUv(
        isLarge ? 'xp_gem_large' : 'xp_gem_small',
        engine.gemAnimPhase[i]
      );
      const bob = Math.sin(engine.gemAnimPhase[i]) * 0.06;
      const sz = isLarge ? 0.65 : 0.48;
      this.entityBatch.setInstance(
        eIdx++,
        engine.gemX[i],
        0.24 + bob,
        -engine.gemY[i],
        sz,
        sz,
        0,
        CAMERA_TILT_RAD,
        uv
      );
    }

    // Enemies + Status Overlays
    for (let i = 0; i < engine.enemyCount; i++) {
      const ex = engine.enemyX[i];
      const ey = engine.enemyY[i];
      const et = engine.enemyType[i];
      const phase = engine.enemyAnimPhase[i];
      const facing = engine.enemyVx[i] >= 0 ? 1 : -1;

      let animName = 'enemy_swarmer';
      let scale = 1.05;
      let yLift = 0.42;
      if (et === EnemyType.RUSHER) {
        animName = 'enemy_rusher';
        scale = 1.05;
      } else if (et === EnemyType.RANGED) {
        animName = 'enemy_rusher';
        scale = 0.98;
      } else if (et === EnemyType.EXPLODER) {
        animName = 'enemy_swarmer';
        scale = 1.18;
        yLift = 0.47;
      } else if (et === EnemyType.BRUTE) {
        animName = 'enemy_brute';
        scale = 1.45;
        yLift = 0.58;
      } else if (et === EnemyType.BOSS_WARDEN) {
        animName = 'boss_warden_walk';
        scale = 2.65;
        yLift = 1.05;
      }

      const status = engine.enemyStatus[i];
      let tintR = 1.0;
      let tintG = 1.0;
      let tintB = 1.0;
      if (et === EnemyType.RANGED) {
        tintR = 1.22;
        tintG = 0.72;
        tintB = 0.42;
      } else if (et === EnemyType.EXPLODER) {
        tintR = 1.35;
        tintG = 0.42;
        tintB = 0.2;
      }
      if ((status & StatusFlag.BURN) !== 0 && (status & StatusFlag.SHOCK) !== 0) {
        tintR = 1.3;
        tintG = 0.85;
        tintB = 1.4;
      } else if ((status & StatusFlag.BURN) !== 0) {
        tintR = 1.35;
        tintG = 0.72;
        tintB = 0.55;
      } else if ((status & StatusFlag.SHOCK) !== 0) {
        tintR = 0.68;
        tintG = 1.15;
        tintB = 1.45;
      }

      this.entityBatch.setInstance(
        eIdx++,
        ex,
        yLift,
        -ey,
        scale * facing,
        scale,
        0,
        CAMERA_TILT_RAD,
        this.atlas.getAnimUv(animName, phase),
        tintR,
        tintG,
        tintB,
        engine.enemyFlash[i]
      );

      // Show both opposing elements when a combo is primed.
      const hasBurn = (status & StatusFlag.BURN) !== 0;
      const hasFreeze = (status & StatusFlag.FREEZE) !== 0;
      const statusOffset = hasBurn && hasFreeze ? 0.22 : 0;
      if (hasBurn && eIdx < this.entityBatch.capacity) {
        this.entityBatch.setInstance(
          eIdx++,
          ex - statusOffset,
          yLift + scale * 0.55,
          -ey - 0.05,
          0.42,
          0.42,
          0,
          CAMERA_TILT_RAD,
          burnIconUv
        );
      }
      if (hasFreeze && eIdx < this.entityBatch.capacity) {
        this.entityBatch.setInstance(
          eIdx++,
          ex + statusOffset,
          yLift + scale * 0.55,
          -ey - 0.05,
          0.42,
          0.42,
          0,
          CAMERA_TILT_RAD,
          freezeIconUv
        );
      }
    }

    // Player Sprite (Class-specific animation with fallback)
    const isMoving = Math.hypot(engine.playerMoveX, engine.playerMoveY) > 0.01;
    const classAnimPrefix = `player_${engine.activeClass.id}_${isMoving ? 'run' : 'idle'}`;
    const playerUv = this.atlas.getAnimUv(
      classAnimPrefix,
      this.animClock * (isMoving ? 10 : 3.5)
    );
    const invulnBlink =
      engine.invulnTimer > 0 && Math.floor(engine.invulnTimer * 24) % 2 === 0 ? 0.42 : 0;

    this.entityBatch.setInstance(
      eIdx++,
      engine.playerX,
      0.56,
      -engine.playerY,
      1.35 * engine.playerFacing,
      1.35,
      0,
      CAMERA_TILT_RAD,
      playerUv,
      engine.isStationary ? 0.88 : 1.0,
      engine.isStationary ? 1.12 : 1.0,
      1.0,
      invulnBlink
    );

    // Anchor the atlas pivot at the character's weapon hand.
    const weaponId = engine.activeClass.id;
    const weaponProfile = WEAPON_PRESENTATION[weaponId];
    const weaponUv = this.atlas.getFrameUv(engine.activeClass.weaponSprite);
    const framePivot: [number, number] =
      this.atlas.data.frames[engine.activeClass.weaponSprite]?.pivot ??
      [weaponProfile.pivotX, weaponProfile.pivotY];
    const aim = engine.playerAimAngle;
    const isMelee = engine.activeClass.archetype === 'melee';
    const grip = getWeaponGripPoint(
      engine.playerX,
      engine.playerY,
      engine.playerFacing,
      aim,
      weaponProfile
    );

    let gripX = grip.x;
    let gripY = grip.y;
    let weaponAngle = aim;
    let weaponScaleX = weaponProfile.scaleX;
    let weaponScaleY = weaponProfile.scaleY;

    if (isMelee) {
      const swingDuration = weaponId === 'thane' ? 0.24 : 0.2;
      const swingActive = engine.meleeSwingTimer > 0;
      const swingProgress = swingActive
        ? Math.max(0, Math.min(1, 1 - engine.meleeSwingTimer / swingDuration))
        : 0;
      const swingEase = swingProgress * swingProgress * (3 - 2 * swingProgress);

      weaponAngle = swingActive
        ? aim + (-0.45 + swingEase) * weaponProfile.swingArc * engine.meleeSwingDir
        : aim - weaponProfile.restAngle * engine.meleeSwingDir;

      if (swingActive) {
        const swingPulse = Math.sin(swingProgress * Math.PI);
        gripY += swingPulse * weaponProfile.swingLift;
        weaponScaleX *= 1 + swingPulse * (weaponId === 'thane' ? 0.07 : 0.035);
      }
    } else {
      const shotPulse = Math.max(0, Math.min(1, engine.muzzleFlashTimer / 0.06));
      const reloadProgress = Math.max(
        0,
        Math.min(1, 1 - engine.reloadTimer / Math.max(0.1, engine.stats.reloadDuration))
      );
      const reloadPulse = engine.isReloading ? Math.sin(reloadProgress * Math.PI) : 0;
      const idleSway = Math.sin(this.animClock * 3.7 + (weaponId === 'mirella' ? 0.7 : 0)) * 0.018;

      weaponAngle =
        aim +
        idleSway +
        engine.playerFacing * reloadPulse * weaponProfile.reloadTilt -
        engine.playerFacing * shotPulse * 0.045;
      gripX -= Math.cos(aim) * weaponProfile.recoil * shotPulse;
      gripY -= Math.sin(aim) * weaponProfile.recoil * shotPulse;
      gripY -= reloadPulse * 0.045;
    }

    const flipY = Math.cos(weaponAngle) < 0 ? -1 : 1;
    const localGripX = (framePivot[0] - 0.5) * weaponScaleX;
    const localGripY = (0.5 - framePivot[1]) * weaponScaleY * flipY;
    const angleCos = Math.cos(weaponAngle);
    const angleSin = Math.sin(weaponAngle);
    const pivotOffsetX = angleCos * localGripX - angleSin * localGripY;
    const pivotOffsetY = angleSin * localGripX + angleCos * localGripY;
    const weaponCenterX = gripX - pivotOffsetX;
    const weaponCenterY = gripY - pivotOffsetY;

    this.entityBatch.setInstance(
      eIdx++,
      weaponCenterX,
      0.48,
      -weaponCenterY - 0.04,
      weaponScaleX,
      weaponScaleY * flipY,
      weaponAngle,
      CAMERA_TILT_RAD,
      weaponUv
    );

    this.entityBatch.commit(eIdx);

    // 4. Additive Projectiles, Muzzle Flash, & VFX
    let vIdx = 0;

    if (engine.muzzleFlashTimer > 0) {
      const flashUv = this.atlas.getAnimUv('muzzle_flash', this.animClock * 30);
      const muzzle = getWeaponMuzzlePoint(
        engine.playerX,
        engine.playerY,
        engine.playerFacing,
        aim,
        weaponId
      );
      const mx = muzzle.x;
      const my = muzzle.y;
      this.vfxBatch.setInstance(
        vIdx++,
        mx,
        0.48,
        -my,
        0.95,
        0.65,
        aim,
        CAMERA_TILT_RAD,
        flashUv,
        1.0,
        0.92,
        0.55
      );
    }

    const splinterUv = this.atlas.getFrameUv('bullet_splinter_0');
    for (let i = 0; i < engine.bulletCount; i++) {
      const kind = engine.bulletKind[i];
      const isChild = engine.bulletIsChild[i] === 1;
      const bAngle = Math.atan2(engine.bulletVy[i], engine.bulletVx[i]);

      let uv = isChild
        ? splinterUv
        : this.atlas.getAnimUv('bullet_main', this.animClock * 16 + i);
      let szX = isChild ? 0.48 : 0.68;
      let szY = szX;
      let br = 0.75;
      let bg = 0.94;
      let bb = 1.0;

      if (kind === BulletKind.MELEE_SLASH) {
        uv = this.atlas.getAnimUv('vfx_slash', this.animClock * 20 + i);
        szX = engine.bulletRadius[i] * 1.45;
        szY = engine.bulletRadius[i] * 1.85;
        br = accR * 0.6 + 0.4;
        bg = accG * 0.6 + 0.4;
        bb = accB * 0.6 + 0.4;
      } else if (kind === BulletKind.WIND_SLASH) {
        uv = this.atlas.getFrameUv('vfx_slash_1');
        szX = 1.15;
        szY = 1.35;
        br = 0.45;
        bg = 0.95;
        bb = 1.0;
      } else if (kind === BulletKind.ORBIT_ORB) {
        uv = this.atlas.getAnimUv('xp_gem_large', this.animClock * 12 + i);
        szX = 0.72;
        szY = 0.72;
        br = 0.85;
        bg = 0.45;
        bb = 1.0;
      } else if (engine.activeClass.id === 'mirella' && !isChild) {
        br = 0.82;
        bg = 0.48;
        bb = 1.0;
      }

      const flags = engine.bulletFlags[i];
      if ((flags & StatusFlag.BURN) !== 0) {
        br = 1.0;
        bg = 0.48;
        bb = 0.16;
      } else if ((flags & StatusFlag.SHOCK) !== 0) {
        br = 0.42;
        bg = 0.88;
        bb = 1.0;
      }

      this.vfxBatch.setInstance(
        vIdx++,
        engine.bulletX[i],
        0.45,
        -engine.bulletY[i],
        szX,
        szY,
        bAngle,
        CAMERA_TILT_RAD,
        uv,
        br,
        bg,
        bb
      );
    }

    for (let i = 0; i < engine.enemyProjectileCount; i++) {
      const angle = Math.atan2(engine.enemyProjectileVy[i], engine.enemyProjectileVx[i]);
      const pulse = 0.94 + Math.sin(this.animClock * 14 + i) * 0.1;
      this.vfxBatch.setInstance(
        vIdx++,
        engine.enemyProjectileX[i],
        0.47,
        -engine.enemyProjectileY[i],
        0.56 * pulse,
        0.56 * pulse,
        angle,
        CAMERA_TILT_RAD,
        splinterUv,
        1.0,
        0.3,
        0.08
      );
    }

    for (let i = 0; i < engine.vfxCount; i++) {
      const t = Math.min(0.999, engine.vfxTimer[i] / Math.max(0.01, engine.vfxDuration[i]));
      const type = engine.vfxType[i];
      if (type === VfxType.SHOCKWAVE) {
        const frame = Math.floor(t * 5);
        const uv = this.atlas.getFrameUv(`vfx_shockwave_${frame}`);
        const sc = engine.vfxScale[i] * (0.65 + t * 0.65);
        this.vfxBatch.setInstance(
          vIdx++,
          engine.vfxX[i],
          0.12,
          -engine.vfxY[i],
          sc,
          sc,
          0,
          -Math.PI / 2,
          uv,
          engine.vfxR[i],
          engine.vfxG[i],
          engine.vfxB[i]
        );
      } else if (type === VfxType.SLASH) {
        const frame = Math.floor(t * 3);
        const uv = this.atlas.getFrameUv(`vfx_slash_${frame}`);
        const sc = engine.vfxScale[i];
        this.vfxBatch.setInstance(
          vIdx++,
          engine.vfxX[i],
          0.52,
          -engine.vfxY[i],
          sc * 0.9,
          sc * 1.35,
          engine.vfxAngle[i],
          CAMERA_TILT_RAD,
          uv,
          engine.vfxR[i],
          engine.vfxG[i],
          engine.vfxB[i]
        );
      } else {
        const frame = Math.floor(t * 3);
        const uv = this.atlas.getFrameUv(`vfx_lightning_${frame}`);
        this.vfxBatch.setInstance(
          vIdx++,
          engine.vfxX[i],
          0.95,
          -engine.vfxY[i],
          0.65 * engine.vfxScale[i],
          1.85 * engine.vfxScale[i],
          engine.vfxAngle[i],
          CAMERA_TILT_RAD,
          uv,
          engine.vfxR[i],
          engine.vfxG[i],
          engine.vfxB[i]
        );
      }
    }

    this.vfxBatch.commit(vIdx);
    this.composer.render(dt);
    this.renderDamageNumbers(engine);
  }

  private renderDamageNumbers(engine: GameEngine): void {
    const ctx = this.damageContext;
    if (!ctx) return;
    const width = this.damageCanvas.clientWidth;
    const height = this.damageCanvas.clientHeight;
    ctx.clearRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < MAX_DAMAGE_NUMBERS; i++) {
      const duration = engine.damageNumberDuration[i];
      if (duration <= 0) continue;
      const age = engine.damageNumberAge[i];
      const progress = Math.min(1, age / duration);
      this.projectedPoint
        .set(engine.damageNumberX[i], 1.32 + progress * 0.82, -engine.damageNumberY[i])
        .project(this.camera);
      if (this.projectedPoint.z < -1 || this.projectedPoint.z > 1) continue;

      const x = (this.projectedPoint.x * 0.5 + 0.5) * width;
      const y = (-this.projectedPoint.y * 0.5 + 0.5) * height;
      if (x < -60 || x > width + 60 || y < -40 || y > height + 40) continue;

      const isBoss = engine.damageNumberIsBoss[i] === 1;
      ctx.globalAlpha = Math.max(0, 1 - progress * 0.9);
      ctx.font = `900 ${isBoss ? 17 : 13}px Segoe UI, sans-serif`;
      ctx.lineWidth = isBoss ? 4 : 3;
      ctx.strokeStyle = 'rgba(4, 7, 14, 0.92)';
      ctx.fillStyle = isBoss ? '#ffd166' : '#f8fafc';
      const label = String(engine.damageNumberValue[i]);
      ctx.strokeText(label, x, y);
      ctx.fillText(label, x, y);
    }
    ctx.globalAlpha = 1;
  }

  public dispose(): void {
    this.composer.dispose();
    this.damageCanvas.remove();
    this.floorBatch.dispose();
    this.decalBatch.dispose();
    this.auraBatch.dispose();
    this.shadowBatch.dispose();
    this.entityBatch.dispose();
    this.vfxBatch.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
