const INITIAL_ANGLE = Math.PI / 8;
const FACE_ON_SINE = 0.01;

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
  const initialX = radius * Math.cos(INITIAL_ANGLE);
  const initialZ = radius * Math.sin(INITIAL_ANGLE);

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
    axes.push(-initialX, y, -initialZ, initialX, y, initialZ);
  }

  function updatePositions(positions, figureMatrix, camera) {
    const model = figureMatrix.elements;
    const view = camera.matrixWorld.elements;
    // The diameter lies in the local XZ plane and perpendicular to the camera's
    // depth axis, so both caps share a direction parallel to the screen.
    const depthX = view[8] * model[0] + view[9] * model[1] + view[10] * model[2];
    const depthZ = view[8] * model[8] + view[9] * model[9] + view[10] * model[10];
    const directionLengthSquared = depthX * depthX + depthZ * depthZ;
    const radialScaleSquared = model[0] ** 2 + model[1] ** 2 + model[2] ** 2;
    if (directionLengthSquared <= radialScaleSquared * FACE_ON_SINE ** 2) return false;

    const scale = radius / Math.sqrt(directionLengthSquared);
    let x = Math.fround(depthZ * scale);
    let z = Math.fround(-depthX * scale);
    // Opposite vectors describe the same line. Keep the existing endpoint order.
    if (x * positions[9] + z * positions[11] < 0) {
      x = -x;
      z = -z;
    }
    if (x === positions[9] && z === positions[11]) return false;

    for (let offset = 6; offset < positions.length; offset += 6) {
      positions[offset] = -x;
      positions[offset + 2] = -z;
      positions[offset + 3] = x;
      positions[offset + 5] = z;
    }
    return true;
  }

  return [
    { color: 0x8888ff, positions: frame },
    { color: 0xdf1a84, width: 1.25, positions: axes, updatePositions }
  ];
}
