// How each vehicle drives. Masses, gear ratios and torque are the factory figures; `lock` and `lsd` describe the real axles.
// Wheel order everywhere: front right, front left, rear right, rear left.
const rpm = (r) => (r * Math.PI) / 30;
export const SIM = {
  uaz: {
    mass: 1780, inertia: [900, 2900, 2700], comY: 0.7, track: 0.755, tyreW: 0.215, k: 33000, damp: 3100, bump: 0.15, roll: 5500,
    idle: rpm(700), redline: rpm(4300), torque: [[0, 90], [800, 135], [2200, 167], [3300, 155], [4000, 132], [4600, 60]], gears: [4.12, 2.64, 1.58, 1.0], reverse: 5.22, transfer: { H: 1.0, L: 1.94 }, final: 5.125, Ie: 0.32,
    steer: 0.56, brake: 2900, modes: ['2H', '4H', '4L'], start: '4H', partTime: true, lock: { f: true, c: false, r: true }, lsd: [0, 0], intake: 1.12, hull: [1.9, 0.55, 0.8, 1.2], volume: 0.5, clearance: 0.25, winch: 23000, tank: 78, air: 'stop',
    note: 'Light, narrow and simple. Locks for both axles were fitted at the motor pool. Tips easily on side slopes.',
  },
  niva: {
    mass: 1290, inertia: [560, 1900, 1750], comY: 0.62, track: 0.7, tyreW: 0.185, k: 25500, damp: 2500, bump: 0.15, roll: 7500,
    idle: rpm(850), redline: rpm(5800), torque: [[0, 60], [1000, 95], [2200, 114], [3400, 121], [4600, 112], [5600, 92], [6200, 40]], gears: [3.24, 1.99, 1.29, 1.0], reverse: 3.34, transfer: { H: 1.2, L: 2.135 }, final: 4.3, Ie: 0.17,
    steer: 0.6, brake: 2300, modes: ['4H', '4L'], start: '4H', partTime: false, lock: { f: false, c: true, r: false }, lsd: [0, 0], intake: 0.98, hull: [1.7, 0.42, 0.78, 0.95], volume: 0.55, clearance: 0.22, winch: 19000, tank: 42, air: 'stop',
    note: 'Always four-wheel drive, soft springs, quick on dry tracks. Only the centre lock, and the belly is low.',
  },
  gaz66: {
    mass: 4300, inertia: [2900, 11500, 10800], comY: 1.05, track: 0.89, tyreW: 0.33, k: 74000, damp: 8200, bump: 0.18, roll: 15000,
    idle: rpm(550), redline: rpm(3400), torque: [[0, 170], [800, 250], [2100, 284], [2700, 270], [3200, 245], [3600, 90]], gears: [6.55, 3.09, 1.71, 1.0], reverse: 7.77, transfer: { H: 1.0, L: 1.982 }, final: 6.83, Ie: 0.62,
    steer: 0.54, brake: 7800, modes: ['2H', '4H', '4L'], start: '4H', partTime: true, lock: { f: false, c: false, r: false }, lsd: [0.35, 0.45], intake: 1.65, hull: [2.6, 0.85, 1.0, 1.7], volume: 0.9, clearance: 0.34, winch: 45000, tank: 210, air: 'move',
    note: 'The Shishiga. Heavy, tall and nearly unstoppable. Self-locking axles, and it can change tyre pressure while driving.',
  },
};
