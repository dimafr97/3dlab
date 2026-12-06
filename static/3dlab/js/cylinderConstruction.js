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
  // Keep the fixed diameter separate from the white centerlines and diagonals.
  const axisX = radius * Math.cos(Math.PI / 8);
  const axisZ = radius * Math.sin(Math.PI / 8);

  for (const [x, z] of corners) {
    frame.push(x, -halfLength, z, x, halfLength, z);
  }
  for (const y of [-halfLength, halfLength]) {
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
    axes.push(-axisX, y, -axisZ, axisX, y, axisZ);
  }

  return [
    { color: 0x8888ff, positions: frame },
    { color: 0xdf1a84, width: 1.25, positions: axes }
  ];
}
