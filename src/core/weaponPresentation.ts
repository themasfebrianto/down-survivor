import type { ClassId } from './types';

export interface WeaponPresentationProfile {
  handSide: number;
  handForward: number;
  handBack: number;
  scaleX: number;
  scaleY: number;
  pivotX: number;
  pivotY: number;
  muzzleReach: number;
  recoil: number;
  reloadTilt: number;
  restAngle: number;
  swingArc: number;
  swingLift: number;
}

export const WEAPON_PRESENTATION: Record<ClassId, WeaponPresentationProfile> = {
  vesper: {
    handSide: 0.27,
    handForward: 0.04,
    handBack: -0.055,
    scaleX: 0.95,
    scaleY: 0.64,
    pivotX: 0.22,
    pivotY: 0.5,
    muzzleReach: 0.67,
    recoil: 0.13,
    reloadTilt: 0.24,
    restAngle: 0.035,
    swingArc: 0,
    swingLift: 0,
  },
  kaelen: {
    handSide: 0.28,
    handForward: 0.04,
    handBack: -0.065,
    scaleX: 1.24,
    scaleY: 0.78,
    pivotX: 0.35,
    pivotY: 0.5,
    muzzleReach: 0,
    recoil: 0,
    reloadTilt: 0,
    restAngle: 0.2,
    swingArc: 1.38,
    swingLift: 0.055,
  },
  thane: {
    handSide: 0.32,
    handForward: 0.045,
    handBack: -0.035,
    scaleX: 1.38,
    scaleY: 0.86,
    pivotX: 0.2,
    pivotY: 0.5,
    muzzleReach: 0,
    recoil: 0,
    reloadTilt: 0,
    restAngle: 0.13,
    swingArc: 1.55,
    swingLift: 0.095,
  },
  mirella: {
    handSide: 0.26,
    handForward: 0.035,
    handBack: -0.055,
    scaleX: 0.95,
    scaleY: 0.64,
    pivotX: 0.22,
    pivotY: 0.5,
    muzzleReach: 0.67,
    recoil: 0.1,
    reloadTilt: 0.3,
    restAngle: 0.04,
    swingArc: 0,
    swingLift: 0,
  },
};

export function getWeaponGripPoint(
  playerX: number,
  playerY: number,
  playerFacing: number,
  aimAngle: number,
  profile: WeaponPresentationProfile
): { x: number; y: number } {
  const side = playerFacing >= 0 ? 1 : -1;
  return {
    x: playerX + side * profile.handSide + Math.cos(aimAngle) * profile.handForward,
    y: playerY + profile.handBack + Math.sin(aimAngle) * profile.handForward,
  };
}

export function getWeaponMuzzlePoint(
  playerX: number,
  playerY: number,
  playerFacing: number,
  aimAngle: number,
  classId: ClassId
): { x: number; y: number } {
  const profile = WEAPON_PRESENTATION[classId];
  const grip = getWeaponGripPoint(playerX, playerY, playerFacing, aimAngle, profile);
  return {
    x: grip.x + Math.cos(aimAngle) * profile.muzzleReach,
    y: grip.y + Math.sin(aimAngle) * profile.muzzleReach,
  };
}
