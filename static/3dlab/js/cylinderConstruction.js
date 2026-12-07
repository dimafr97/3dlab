import { Matrix4 } from "three";

const ANGLE_SAMPLES = 16;
const ANGLE_STEP = Math.PI / ANGLE_SAMPLES;
const INITIAL_ANGLE = Math.PI / 8;

function longestDiameterAngle(matrix, y, radius, aspect, near, previousAngle) {
  const m = matrix.elements;
  const centerW = m[7] * y + m[15];
  const depthX = radius * m[3];
  const depthZ = radius * m[11];
  if (centerW - Math.hypot(depthX, depthZ) <= near) return previousAngle;

  const centerX = (m[4] * y + m[12]) / centerW;
  const centerY = (m[5] * y + m[13]) / centerW;
  const screenXX = aspect * (m[0] - centerX * m[3]);
  const screenXZ = aspect * (m[8] - centerX * m[11]);
  const screenYX = m[1] - centerY * m[3];
  const screenYZ = m[9] - centerY * m[11];

  // Project center ± radius * direction and compare their distance in screen pixels.
  // Common factors cancel because every candidate has the same radius and center.
  function projectedLengthSquared(angle) {
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    const dx = screenXX * x + screenXZ * z;
    const dy = screenYX * x + screenYZ * z;
    const depthOffset = (depthX * x + depthZ * z) / centerW;
    const perspective = 1 - depthOffset * depthOffset;
    return (dx * dx + dy * dy) / (perspective * perspective);
  }

  let bestAngle = 0;
  let longest = 0;
  let shortest = Infinity;
  for (let index = 0; index < ANGLE_SAMPLES; index++) {
    const angle = index * ANGLE_STEP;
    const length = projectedLengthSquared(angle);
    shortest = Math.min(shortest, length);
    if (length > longest) {
      longest = length;
      bestAngle = angle;
    }
  }
  // A nearly round projection has no clearly preferred diameter.
  if (shortest >= longest * 0.998) return previousAngle;

  let left = bestAngle - ANGLE_STEP;
  let right = bestAngle + ANGLE_STEP;
  for (let iteration = 0; iteration < 16; iteration++) {
    const first = (2 * left + right) / 3;
    const second = (left + 2 * right) / 3;
    if (projectedLengthSquared(first) < projectedLengthSquared(second)) left = first;
    else right = second;
  }
  return (left + right) / 2;
}

export function cylinderConstruction({ diameter, length }) {
  const radius = diameter / 2;
  const halfLength = length / 2;
  const corners = [
    [-radius, -radius],
    [radius, -radius],
    [radius, radius],
    [-radius, radius]
  ];
  const frame = [];
  const axes = [0, -halfLength, 0, 0, halfLength, 0];
  const ends = [-halfLength, halfLength];
  const angles = [INITIAL_ANGLE, INITIAL_ANGLE];
  const projection = new Matrix4();
  const lastProjection = new Matrix4();
  let lastAspect = 0;

  for (const [x, z] of corners) {
    frame.push(x, -halfLength, z, x, halfLength, z);
  }
  for (const y of ends) {
    const points = corners.map(([x, z]) => [x, y, z]);
    points.forEach((point, index) => {
      frame.push(...point, ...points[(index + 1) % points.length]);
    });
    frame.push(
      ...points[0], ...points[2],
      ...points[1], ...points[3],
      -radius, y, 0, radius, y, 0,
      0, y, -radius, 0, y, radius
    );
    const axisX = radius * Math.cos(INITIAL_ANGLE);
    const axisZ = radius * Math.sin(INITIAL_ANGLE);
    axes.push(-axisX, y, -axisZ, axisX, y, axisZ);
  }

  function updatePositions(positions, figureMatrix, camera, size) {
    const aspect = size.x / size.y;
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(figureMatrix);
    if (lastAspect === aspect && lastProjection.equals(projection)) return false;
    lastAspect = aspect;
    lastProjection.copy(projection);

    let changed = false;
    ends.forEach((y, index) => {
      const angle = longestDiameterAngle(projection, y, radius, aspect, camera.near, angles[index]);
      if (angle === angles[index]) return;
      angles[index] = angle;
      const x = radius * Math.cos(angle);
      const z = radius * Math.sin(angle);
      const offset = (index + 1) * 6;
      positions[offset] = -x;
      positions[offset + 2] = -z;
      positions[offset + 3] = x;
      positions[offset + 5] = z;
      changed = true;
    });
    return changed;
  }

  return [
    { color: 0x8888ff, positions: frame },
    { color: 0xdf1a84, width: 1.25, positions: axes, updatePositions }
  ];
}
