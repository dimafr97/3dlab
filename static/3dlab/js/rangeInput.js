export function isolateRangeDrag(input) {
  const stop = (event) => event.stopPropagation();
  const options = { passive: true, capture: true };

  for (const type of ["pointerdown", "pointermove", "touchstart", "touchmove"]) {
    input.addEventListener(type, stop, options);
  }
}
