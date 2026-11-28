import * as THREE from "three";

const CYLINDER = {
  diameter: 1,
  length: 2
};

export function createFigure(figureId) {
  if (figureId !== "cylinder") return null;

  const radius = CYLINDER.diameter / 2;
  const geometry = new THREE.CylinderGeometry(radius, radius, CYLINDER.length, 64);
  const material = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.8 });
  const root = new THREE.Mesh(geometry, material);

  // Keep the cylinder horizontal and show one end from the initial camera angle.
  root.rotation.set(0, -Math.PI / 8, -Math.PI / 2);

  return {
    root,
    dispose() {
      geometry.dispose();
      material.dispose();
    }
  };
}
