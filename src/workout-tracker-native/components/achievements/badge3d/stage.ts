import type { ExpoWebGLRenderingContext } from 'expo-gl';
import './hermesGlobals';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAMERA_DISTANCE, PAD } from './frame';

// The faces are already-coloured pictures: no sRGB conversions in or out
THREE.ColorManagement.enabled = false;

// Tuning
const KEY = 1.4;
const FILL = 0.6;
// Light from all round, so a face turned from the key never drops to black
const SKY = 0.7;

/** A GL context set up to draw a badge: the live view and the saved pictures share it, so they match */
export interface BadgeStage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The room the metal reflects, or null if it couldn't be built */
  room: THREE.Texture | null;
  dispose: () => void;
}

/** `width` and `height` in pixels: a GLView's drawing buffer, or a headless context's target */
export function createStage(context: ExpoWebGLRenderingContext, width: number, height: number): BadgeStage {
  const canvas = {
    width, height, style: {}, clientWidth: width, clientHeight: height,
    addEventListener: () => {}, removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
  // three reads the drawing size off gl.canvas (resetState), which expo-gl's context lacks
  const glWithCanvas = context as unknown as { canvas?: HTMLCanvasElement };
  if (!glWithCanvas.canvas) glWithCanvas.canvas = canvas;
  const renderer = new THREE.WebGLRenderer({ canvas, context: context as unknown as WebGL2RenderingContext, alpha: true });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  // Highlights roll off instead of clipping: the cream and silver lettering
  // burnt pure white where the lights added up past full. Neutral leaves the
  // colours below that as they are
  renderer.toneMapping = THREE.NeutralToneMapping;

  const scene = new THREE.Scene();
  // The badge is 80 units across its viewBox; the view adds PAD a side
  const view = 80 * (1 + 2 * PAD);
  const distance = 80 * CAMERA_DISTANCE;
  const camera = new THREE.PerspectiveCamera((2 * Math.atan(view / 2 / distance) * 180) / Math.PI, width / height, distance / 4, distance * 4);
  camera.position.set(0, 0, distance);

  const key = new THREE.DirectionalLight(0xffffff, KEY);
  key.position.set(-0.6, 0.9, 1);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xffffff, FILL);
  fill.position.set(0.8, -0.3, 0.6);
  scene.add(fill);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x2a2a2a, SKY));

  let room: THREE.Texture | null = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
  } catch (e) {
    console.warn('Badge3D: no environment light', e);
  }

  return {
    renderer, scene, camera, room,
    dispose() {
      room?.dispose();
      renderer.dispose();
    },
  };
}

/** A captured picture as a GL texture three can use as is. `release` deletes the GL texture. */
export function uploadTexture(gl: ExpoWebGLRenderingContext, uri: string): { texture: THREE.Texture; release: () => void } {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  // expo-gl reads only file:// URIs, and loads nothing (silently) from a bare
  // path, which is what view-shot's tmpfile gives on iOS
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  // expo-gl takes a file in place of pixels. It loads the top row first and
  // can't flip it (no UNPACK_FLIP_Y_WEBGL): mapBadgeUVs puts the top at v 0
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, { localUri: fileUri } as unknown as ImageData);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const texture = new THREE.ExternalTexture(tex);
  return { texture, release: () => { texture.dispose(); gl.deleteTexture(tex); } };
}
