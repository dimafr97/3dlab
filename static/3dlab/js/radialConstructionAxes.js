const INITIAL_ANGLE = Math.PI / 8;
const FACE_ON_SINE = 0.01;

function setDiameter(positions, offset, x, z) {
  positions[offset] = -x;
  positions[offset + 2] = -z;
  positions[offset + 3] = x;
  positions[offset + 5] = z;
}

function diameterLines(radius, capLevels, { color, positions = [], perpendicular = false }) {
  const firstDiameter = positions.length;
  const angle = INITIAL_ANGLE + (perpendicular ? Math.PI / 2 : 0);
  const initialX = radius * Math.cos(angle);
  const initialZ = radius * Math.sin(angle);
  for (const y of capLevels) {
    positions.push(-initialX, y, -initialZ, initialX, y, initialZ);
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
    let x = Math.fround((perpendicular ? depthX : depthZ) * scale);
    let z = Math.fround((perpendicular ? depthZ : -depthX) * scale);
    // Opposite vectors describe the same line. Keep the existing endpoint order.
    const previousX = positions[firstDiameter + 3];
    const previousZ = positions[firstDiameter + 5];
    if (x * previousX + z * previousZ < 0) {
      x = -x;
      z = -z;
    }
    if (x === previousX && z === previousZ) return false;

    for (let offset = firstDiameter; offset < positions.length; offset += 6) {
      setDiameter(positions, offset, x, z);
    }
    return true;
  }

  return { color, width: 1.25, positions, updatePositions };
}

export function radialConstructionAxes(radius, bottom, top, capLevels) {
  return [
    diameterLines(radius, capLevels, { color: 0xdf1a84, positions: [0, bottom, 0, 0, top, 0] }),
    diameterLines(radius, capLevels, { color: 0x78e0ac, perpendicular: true })
  ];
}
