import { clamp } from '../core/geometry.js';
import { OneEuroFilter2D } from '../core/one-euro.js';

// MediaPipe Tasks Vision, pinned so a CDN update can never break the game.
const VISION_VERSION = '0.10.14';
const VISION_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VERSION}`;
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

export const INDEX_TIP = 8;

/** Landmark pairs that form the hand skeleton (for the debug overlay). */
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

/**
 * Maps a normalised landmark (0..1 in the camera frame) to world units.
 *
 * The camera image is "cover"-fitted to the screen and mirrored so the game
 * behaves like a mirror. `reach` > 1 expands movement around the centre, so
 * players can hit the screen edges without their hand leaving the camera's
 * field of view.
 */
export function landmarkToWorld(lm, video, world, reach = 1.25) {
  const s = Math.max(world.width / video.width, world.height / video.height);
  const dw = video.width * s;
  const dh = video.height * s;
  const x = (world.width - dw) / 2 + (1 - lm.x) * dw;
  const y = (world.height - dh) / 2 + lm.y * dh;
  const cx = world.width / 2;
  const cy = world.height / 2;
  return {
    x: clamp(cx + (x - cx) * reach, 0, world.width),
    y: clamp(cy + (y - cy) * reach, 0, world.height),
  };
}

/**
 * Webcam + MediaPipe HandLandmarker. Runs entirely in the browser: video
 * frames never leave the device.
 *
 * Each frame, call `update(now, world)`. It returns the tracked hands as
 * { id, tip: {x, y}, landmarks: [{x, y}] } in world units, already smoothed.
 */
export class HandTracker {
  constructor(video) {
    this.video = video;
    this.landmarker = null;
    this.status = 'idle'; // idle | loading | ready | error
    this.error = null;
    this.hands = [];
    this.filters = new Map();
    this.lastVideoTime = -1;
    this.lastSeen = 0;
    this.inferenceMs = 0;
  }

  get ready() {
    return this.status === 'ready';
  }

  /** Ask for the camera and load the model in parallel. */
  async start(onStatus = () => {}) {
    if (this.status === 'ready' || this.status === 'loading') return;
    this.status = 'loading';
    onStatus('loading');
    try {
      const [landmarker] = await Promise.all([this.#loadModel(), this.#openCamera()]);
      this.landmarker = landmarker;
      this.status = 'ready';
      this.lastSeen = performance.now() / 1000;
      onStatus('ready');
    } catch (err) {
      this.status = 'error';
      this.error = describeError(err);
      this.stop();
      onStatus('error', this.error);
    }
  }

  stop() {
    const stream = this.video.srcObject;
    stream?.getTracks().forEach((t) => t.stop());
    this.video.srcObject = null;
    if (this.status === 'ready') this.status = 'idle';
  }

  update(now, world) {
    const { video } = this;
    if (!this.ready || video.readyState < 2) return this.hands;
    if (video.currentTime === this.lastVideoTime) return this.hands;
    this.lastVideoTime = video.currentTime;

    const t0 = performance.now();
    const result = this.landmarker.detectForVideo(video, t0);
    this.inferenceMs = this.inferenceMs * 0.9 + (performance.now() - t0) * 0.1;

    const frame = { width: video.videoWidth, height: video.videoHeight };
    const seen = new Set();
    this.hands = result.landmarks.map((landmarks, i) => {
      const id = result.handedness?.[i]?.[0]?.categoryName ?? `hand${i}`;
      seen.add(id);
      if (!this.filters.has(id)) this.filters.set(id, new OneEuroFilter2D({ minCutoff: 1.5, beta: 0.012 }));
      const raw = landmarkToWorld(landmarks[INDEX_TIP], frame, world);
      const tip = this.filters.get(id).filter(raw.x, raw.y, now);
      return {
        id,
        tip,
        landmarks: landmarks.map((lm) => landmarkToWorld(lm, frame, world)),
      };
    });

    // A hand that disappears and comes back should not inherit stale smoothing.
    for (const [id, f] of this.filters) if (!seen.has(id)) f.reset();
    if (this.hands.length) this.lastSeen = now;
    return this.hands;
  }

  async #loadModel() {
    const { FilesetResolver, HandLandmarker } = await import(`${VISION_URL}/vision_bundle.mjs`);
    const fileset = await FilesetResolver.forVisionTasks(`${VISION_URL}/wasm`);
    const options = (delegate) => ({
      baseOptions: { modelAssetPath: MODEL_URL, delegate },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    });
    try {
      return await HandLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      // Some machines (no WebGL2, blocklisted drivers) need the CPU path.
      return HandLandmarker.createFromOptions(fileset, options('CPU'));
    }
  }

  async #openCamera() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 } },
      audio: false,
    });
    this.video.srcObject = stream;
    await this.video.play();
  }
}

function describeError(err) {
  switch (err?.name) {
    case 'NotAllowedError':
      return 'Camera permission was denied. Allow it in the address bar, or play with mouse/touch.';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No camera found. Plug one in, or play with mouse/touch.';
    case 'NotReadableError':
      return 'The camera is busy in another app. Close it and try again.';
    default:
      return err?.message === 'unsupported'
        ? 'This browser cannot access a camera. Try Chrome, Edge or Firefox over HTTPS.'
        : 'Could not start hand tracking. Check your connection and try again.';
  }
}
