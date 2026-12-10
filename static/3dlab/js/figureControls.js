import { isolateRangeDrag, updateRangeFill } from "./rangeInput.js";

function formatRatio(figure, index) {
  return figure.ratioLabels?.[index] ?? `1:${String(figure.ratioDenominators[index]).replace(".", ",")}`;
}

export function initFigureControls() {
  const row = document.getElementById("figureProportionsRow");
  if (!row) return;

  const slider = row.querySelector("input");
  const presets = document.getElementById("figureScalePresets");
  const opacityRow = document.getElementById("figureOpacityRow");
  const opacitySlider = opacityRow?.querySelector("input");
  let figure = null;

  function updateCurrentRatio() {
    const index = figure.presetIndex;
    slider.setAttribute("aria-valuetext", formatRatio(figure, index));
    const lastIndex = Number(slider.max);
    presets.style.setProperty("--scale-thumb-position", `${lastIndex ? 100 * index / lastIndex : 50}%`);
    Array.from(presets.children).forEach((button, presetIndex) => {
      button.setAttribute("aria-pressed", String(index === presetIndex));
    });
  }

  isolateRangeDrag(slider);
  isolateRangeDrag(presets);
  slider.addEventListener("input", () => {
    if (!figure) return;
    figure.setPreset(slider.valueAsNumber);
    updateCurrentRatio();
  });

  if (opacitySlider) {
    isolateRangeDrag(opacitySlider);
    opacitySlider.addEventListener("input", () => {
      updateRangeFill(opacitySlider);
      figure?.setOpacity(opacitySlider.valueAsNumber / 100);
    });
  }

  return {
    show(nextFigure) {
      figure = nextFigure;
      slider.setAttribute("aria-label", `Масштаб: ${figure.ratioLabel.toLowerCase()}`);
      const lastIndex = figure.ratioDenominators.length - 1;
      slider.max = lastIndex;
      slider.value = figure.presetIndex;
      presets.style.setProperty("--scale-stop-width", `${100 / (lastIndex || 1)}%`);
      presets.replaceChildren(...figure.ratioDenominators.map((_, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "figure-scale-preset";
        button.textContent = formatRatio(figure, index);
        button.style.left = `${lastIndex ? 100 * index / lastIndex : 50}%`;
        button.addEventListener("click", () => {
          slider.value = index;
          slider.dispatchEvent(new Event("input"));
        });
        return button;
      }));
      updateCurrentRatio();
      row.hidden = false;
      if (opacitySlider) {
        opacitySlider.value = figure.opacity * 100;
        updateRangeFill(opacitySlider);
        opacityRow.hidden = false;
      }
    },
    hide() {
      row.hidden = true;
      if (opacityRow) opacityRow.hidden = true;
      figure = null;
    }
  };
}
