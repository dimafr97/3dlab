const INITIAL_ANGLE = Math.PI / 8;
const FACE_ON_SINE = 0.01;

function setDiameter(positions, offset, x, z) {
  positions[offset] = -x;
  positions[offset + 2] = -z;
  positions[offset + 3] = x;
  positions[offset + 5] = z;
}

export function radialConstructionAxes(radius, bottom, top, capLevels, { cross = false, withAxis = true } = {}) {
  const positions = withAxis ? [0, bottom, 0, 0, top, 0] : [];
  const firstDiameter = positions.length;
  const initialX = radius * Math.cos(INITIAL_ANGLE);
  const initialZ = radius * Math.sin(INITIAL_ANGLE);
  for (const y of capLevels) {
    positions.push(-initialX, y, -initialZ, initialX, y, initialZ);
    if (cross) positions.push(initialZ, y, -initialX, -initialZ, y, initialX);
  }

  function updatePositions(positions, figureMatrix, camera) {
    const model = figureMatrix.elements;
    const view = camera.matrixWorld.elements;
    // Intersect the base plane with the plane parallel to the camera's screen.
    const depthX = view[8] * model[0] + view[9] * model[1] + view[10] * model[2];
    const depthZ = view[8] * model[8] + view[9] * model[9] + view[10] * model[10];
    const directionLengthSquared = depthX * depthX + depthZ * depthZ;
    const radialScaleSquared = model[0] ** 2 + model[1] ** 2 + model[2] ** 2;
    if (directionLengthSquared <= radialScaleSquared * FACE_ON_SINE ** 2) return false;

    const scale = radius / Math.sqrt(directionLengthSquared);
    let x = Math.fround(depthZ * scale);
    let z = Math.fround(-depthX * scale);
    // Opposite vectors describe the same line. Keep the existing endpoint order.
    const previousX = positions[firstDiameter + 3];
    const previousZ = positions[firstDiameter + 5];
    if (x * previousX + z * previousZ < 0) {
      x = -x;
      z = -z;
    }
    if (x === previousX && z === previousZ) return false;

    const stride = cross ? 12 : 6;
    for (let offset = firstDiameter; offset < positions.length; offset += stride) {
      setDiameter(positions, offset, x, z);
      if (cross) setDiameter(positions, offset + 6, -z, x);
    }
    return true;
  }

  return { color: 0xdf1a84, width: 1.25, positions, updatePositions };
}
