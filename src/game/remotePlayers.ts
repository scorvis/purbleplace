import * as THREE from 'three';
import { buildPurbleCharacter, createSpeechBubbleController } from './models';
import { createRadialShadowTexture } from './textures';
import type { AvatarSpec, GameMode, RemotePlayerInfo } from './types';

function createNameTagSprite(name: string, skinHex: number): {
  sprite: THREE.Sprite;
  updateLabel: (nextName: string, nextSkinHex: number) => void;
  dispose: () => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.2, 0.55, 1);

  const updateLabel = (nextName: string, nextSkinHex: number) => {
    ctx.clearRect(0, 0, 384, 96);
    const accent = `#${nextSkinHex.toString(16).padStart(6, '0')}`;
    const label = nextName.trim() || 'Player';

    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    const textW = Math.min(270, ctx.measureText(label).width);
    const pillW = Math.max(132, textW + 76);
    const pillX = (384 - pillW) / 2;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(pillX, 14, pillW, 68, 22);
    ctx.fill();
    ctx.stroke();

    // Player color dot
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(pillX + 30, 48, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Crisp player name
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pillX + 52, 49, pillW - 70);

    tex.needsUpdate = true;
  };

  updateLabel(name, skinHex);

  return {
    sprite,
    updateLabel,
    dispose: () => {
      tex.dispose();
      mat.dispose();
    },
  };
}

function avatarSignature(a: AvatarSpec): string {
  return `${a.name}|${a.skinColor}|${a.hat}|${a.eyes}|${a.nose}|${a.mouth}|${a.outfit}`;
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * Math.min(1, t);
}

interface RemoteAvatarEntry {
  id: string;
  root: THREE.Group;
  charMesh: THREE.Group;
  shadowMesh: THREE.Mesh;
  nameTag: ReturnType<typeof createNameTagSprite>;
  speechBubble: ReturnType<typeof createSpeechBubbleController>;
  speechTimer: number;
  avatarSig: string;
  currentMode: GameMode;
  targetX: number;
  targetZ: number;
  targetYaw: number;
  remoteMoving: boolean;
  walkPhase: number;
}

export class RemotePlayerManager {
  private sceneRoots: Record<Exclude<GameMode, 'avatar'>, THREE.Group>;
  private entries = new Map<string, RemoteAvatarEntry>();
  private shadowTex: THREE.CanvasTexture;
  private shadowGeo = new THREE.PlaneGeometry(1.4, 1.4);

  constructor(sceneRoots: Record<Exclude<GameMode, 'avatar'>, THREE.Group>) {
    this.sceneRoots = sceneRoots;
    this.shadowTex = createRadialShadowTexture();
  }

  public syncPlayers(players: RemotePlayerInfo[], localPlayerId: string | null) {
    const activeIds = new Set<string>();

    for (const p of players) {
      if (p.id === localPlayerId) continue;
      activeIds.add(p.id);
      this.upsertPlayer(p);
    }

    for (const [id, entry] of this.entries.entries()) {
      if (!activeIds.has(id)) {
        this.removeEntry(entry);
        this.entries.delete(id);
      }
    }
  }

  public updateSinglePlayer(p: RemotePlayerInfo, localPlayerId: string | null) {
    if (p.id === localPlayerId) return;
    this.upsertPlayer(p);
  }

  public showChatBubble(playerId: string, name: string, skinColor: number, text: string) {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    const accent = `#${skinColor.toString(16).padStart(6, '0')}`;
    entry.speechBubble.show(name, text, accent);
    entry.speechTimer = 4.5;
  }

  private upsertPlayer(p: RemotePlayerInfo) {
    const sig = avatarSignature(p.avatar);
    const existing = this.entries.get(p.id);
    const desiredScale = p.mode === 'town' ? 0.72 : 0.84;
    const floorY = p.mode === 'town' ? 0.02 : 0.0;

    if (!existing) {
      const root = new THREE.Group();
      root.position.set(p.x, floorY, p.z);
      root.rotation.y = p.yaw + Math.PI;

      const charMesh = buildPurbleCharacter(
        {
          hat: p.avatar.hat,
          eyes: p.avatar.eyes,
          nose: p.avatar.nose,
          mouth: p.avatar.mouth,
          outfit: p.avatar.outfit,
        },
        ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
        desiredScale,
        p.avatar.skinColor,
        true
      );
      root.add(charMesh);

      const shadowMesh = new THREE.Mesh(
        this.shadowGeo,
        new THREE.MeshBasicMaterial({
          map: this.shadowTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.65,
        })
      );
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = 0.01;
      root.add(shadowMesh);

      const nameTag = createNameTagSprite(p.name, p.avatar.skinColor);
      nameTag.sprite.position.y = p.mode === 'town' ? 2.18 : 2.48;
      root.add(nameTag.sprite);

      const speechBubble = createSpeechBubbleController(2.7, 1.05);
      speechBubble.sprite.position.y = p.mode === 'town' ? 2.95 : 3.25;
      root.add(speechBubble.sprite);

      const entry: RemoteAvatarEntry = {
        id: p.id,
        root,
        charMesh,
        shadowMesh,
        nameTag,
        speechBubble,
        speechTimer: 0,
        avatarSig: sig,
        currentMode: p.mode,
        targetX: p.x,
        targetZ: p.z,
        targetYaw: p.yaw,
        remoteMoving: p.moving,
        walkPhase: 0,
      };
      this.attachToModeScene(entry, p.mode);
      this.entries.set(p.id, entry);
      return;
    }

    const modeChanged = existing.currentMode !== p.mode;
    if (modeChanged) {
      existing.currentMode = p.mode;
      this.attachToModeScene(existing, p.mode);
      existing.root.position.set(p.x, floorY, p.z);
      existing.charMesh.scale.setScalar(desiredScale);
      existing.nameTag.sprite.position.y = p.mode === 'town' ? 2.18 : 2.48;
      existing.speechBubble.sprite.position.y = p.mode === 'town' ? 2.95 : 3.25;
    }

    if (existing.avatarSig !== sig) {
      existing.avatarSig = sig;
      existing.root.remove(existing.charMesh);
      this.disposeObject(existing.charMesh);
      existing.charMesh = buildPurbleCharacter(
        {
          hat: p.avatar.hat,
          eyes: p.avatar.eyes,
          nose: p.avatar.nose,
          mouth: p.avatar.mouth,
          outfit: p.avatar.outfit,
        },
        ['hat', 'eyes', 'nose', 'mouth', 'outfit'],
        desiredScale,
        p.avatar.skinColor,
        true
      );
      existing.root.add(existing.charMesh);
      existing.nameTag.updateLabel(p.name, p.avatar.skinColor);
    }

    existing.targetX = p.x;
    existing.targetZ = p.z;
    existing.targetYaw = p.yaw;
    existing.remoteMoving = p.moving;
  }

  private attachToModeScene(entry: RemoteAvatarEntry, mode: GameMode) {
    entry.root.parent?.remove(entry.root);
    if (mode === 'avatar') {
      entry.root.visible = false;
      return;
    }
    entry.root.visible = true;
    this.sceneRoots[mode].add(entry.root);
  }

  public update(delta: number, elapsed: number) {
    for (const entry of this.entries.values()) {
      if (!entry.root.visible) continue;

      const prevX = entry.root.position.x;
      const prevZ = entry.root.position.z;
      const nextX = THREE.MathUtils.damp(prevX, entry.targetX, 12, delta);
      const nextZ = THREE.MathUtils.damp(prevZ, entry.targetZ, 12, delta);
      entry.root.position.x = nextX;
      entry.root.position.z = nextZ;

      const desiredRotY = entry.targetYaw + Math.PI;
      entry.root.rotation.y = lerpAngle(entry.root.rotation.y, desiredRotY, 12 * delta);

      const moveDist = Math.hypot(entry.targetX - nextX, entry.targetZ - nextZ);
      const isMoving = entry.remoteMoving || moveDist > 0.06;

      const leftLeg = entry.charMesh.getObjectByName('leftLeg');
      const rightLeg = entry.charMesh.getObjectByName('rightLeg');
      const leftArm = entry.charMesh.getObjectByName('leftArm');
      const rightArm = entry.charMesh.getObjectByName('rightArm');
      const baseFloorY = entry.currentMode === 'town' ? 0.02 : 0.0;

      if (isMoving) {
        entry.walkPhase += delta * 13;
        const swing = Math.sin(entry.walkPhase) * 0.56;
        if (leftLeg) leftLeg.rotation.x = swing;
        if (rightLeg) rightLeg.rotation.x = -swing;
        if (leftArm) leftArm.rotation.x = -swing * 0.7;
        if (rightArm) rightArm.rotation.x = swing * 0.7;
        entry.root.position.y = baseFloorY + Math.abs(Math.sin(entry.walkPhase)) * 0.05;
      } else {
        if (leftLeg) leftLeg.rotation.x = THREE.MathUtils.damp(leftLeg.rotation.x, 0, 10, delta);
        if (rightLeg) rightLeg.rotation.x = THREE.MathUtils.damp(rightLeg.rotation.x, 0, 10, delta);
        if (leftArm) leftArm.rotation.x = THREE.MathUtils.damp(leftArm.rotation.x, 0, 10, delta);
        if (rightArm) rightArm.rotation.x = THREE.MathUtils.damp(rightArm.rotation.x, 0, 10, delta);
        entry.root.position.y = baseFloorY + Math.sin(elapsed * 2.2) * 0.012;
      }

      if (entry.speechTimer > 0) {
        entry.speechTimer = Math.max(0, entry.speechTimer - delta);
        const fade = entry.speechTimer < 0.7 ? entry.speechTimer / 0.7 : 1;
        entry.speechBubble.setOpacity(fade);
      }
    }
  }

  private removeEntry(entry: RemoteAvatarEntry) {
    entry.root.parent?.remove(entry.root);
    this.disposeObject(entry.charMesh);
    (entry.shadowMesh.material as THREE.Material).dispose();
    entry.nameTag.dispose();
    entry.speechBubble.dispose();
  }

  private disposeObject(obj: THREE.Object3D) {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = child as THREE.Mesh;
        m.geometry.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material.dispose();
      }
    });
  }

  public dispose() {
    for (const entry of this.entries.values()) {
      this.removeEntry(entry);
    }
    this.entries.clear();
    this.shadowTex.dispose();
    this.shadowGeo.dispose();
  }
}
