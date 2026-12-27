import { radialConstructionAxes } from "./radialConstructionAxes.js";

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
  const ends = [-halfLength, halfLength];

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
  }

  return [
    { color: 0x8888ff, positions: frame },
    ...radialConstructionAxes(radius, -halfLength, halfLength, ends)
  ];
}
