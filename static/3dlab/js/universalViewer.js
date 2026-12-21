// js/universalViewer.js

import {
  BLOCKS,
  SUBBLOCKS,
  BLOCK_ORDER,
  BLOCK_LABELS,
  SUBBLOCK_ORDER,
  SUBBLOCK_LABELS
} from "./content/contentTypes.js";
import { VIEWER_PROFILES } from "./content/viewerProfiles.js";
import { setVideoList } from "./video.js";
import { setSchemeImages } from "./scheme.js";
import { renderUniversalContent } from "./universalRenderer.js";
let dom = null;
let currentCard = null;

let activeBlockId = null;
let activeSubblockId = null;

const FIGURE_VIEWS = [
  ["axonometry", "Аксонометрия"],
  ["split", "Разделённый экран"],
  ["perspective", "Перспектива"]
];

function getAvailableBlocks(card) {
  if (!card || !card.blocks) return [];

  return BLOCK_ORDER
    .filter((blockId) => card.blocks[blockId])
    .map((blockId) => ({
      id: blockId,
      label: BLOCK_LABELS[blockId] || blockId,
      ...card.blocks[blockId]
    }))
    .filter((block) => {
      return block.subblocks && Object.keys(block.subblocks).length > 0;
    });
}

function getAvailableSubblocks(block) {
  if (!block || !block.subblocks) return [];

  return SUBBLOCK_ORDER
    .filter((subblockId) => block.subblocks[subblockId])
    .flatMap((subblockId) => {
      const content = block.subblocks[subblockId];
      if (currentCard?.viewerProfile === VIEWER_PROFILES.FIGURE &&
          block.id === BLOCKS.MODEL_3D && subblockId === SUBBLOCKS.MODEL_3D) {
        return FIGURE_VIEWS.map(([id, label]) => ({ ...content, id, label, figureView: id }));
      }
      return [{ id: subblockId, label: SUBBLOCK_LABELS[subblockId] || subblockId, ...content }];
    });
}

function getActiveBlock() {
  const blocks = getAvailableBlocks(currentCard);
  return blocks.find((block) => block.id === activeBlockId) || blocks[0] || null;
}

function getActiveSubblock() {
  const block = getActiveBlock();
  const subblocks = getAvailableSubblocks(block);
  return subblocks.find((subblock) => subblock.id === activeSubblockId) || subblocks[0] || null;
}

function getDefaultSubblockId(subblocks) {
  return subblocks.find(({ figureView }) => figureView === "perspective")?.id ?? subblocks[0]?.id ?? null;
}

function chooseStartState(card) {
  const blocks = getAvailableBlocks(card);
  const firstBlock = blocks[0] || null;

  activeBlockId = firstBlock?.id || null;

  const subblocks = getAvailableSubblocks(firstBlock);
  activeSubblockId = getDefaultSubblockId(subblocks);
}

function renderButton({ label, active, onClick, figureView }) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "btn tab-btn";
  btn.textContent = label;
  if (figureView) {
    btn.dataset.figureView = figureView;
    btn.setAttribute("aria-pressed", String(active));
  }

  if (active) btn.classList.add("active");

  btn.addEventListener("click", onClick);

  return btn;
}

function renderPanels() {
  if (!dom) return;

  const blocks = getAvailableBlocks(currentCard);
  const activeBlock = getActiveBlock();
  const subblocks = getAvailableSubblocks(activeBlock);

  if (dom.blocksEl) {
    dom.blocksEl.innerHTML = "";

    blocks.forEach((block) => {
      dom.blocksEl.appendChild(
        renderButton({
          id: block.id,
          label: block.label,
          active: block.id === activeBlockId,
          onClick: () => switchBlock(block.id)
        })
      );
    });
  }

  if (dom.blocksRowEl) {
    dom.blocksRowEl.style.display = blocks.length ? "flex" : "none";
  }

  if (dom.subblocksEl) {
    dom.subblocksEl.innerHTML = "";
    dom.subblocksEl.classList.toggle("figure-subblocks", subblocks.some(({ figureView }) => figureView));

    subblocks.forEach((subblock) => {
      dom.subblocksEl.appendChild(
        renderButton({
          id: subblock.id,
          label: subblock.label,
          figureView: subblock.figureView,
          active: subblock.id === activeSubblockId,
          onClick: () => switchSubblock(subblock.id)
        })
      );
    });
  }

if (dom.subblocksRowEl) {
  const shouldShowSubblocks = subblocks.length > 1;

  dom.subblocksRowEl.style.display = shouldShowSubblocks ? "flex" : "none";

  if (!shouldShowSubblocks && dom.subblocksEl) {
    dom.subblocksEl.innerHTML = "";
  }
}
}

export function initUniversalViewer(refs) {
  dom = { ...refs };

  return {
    openCard,
    switchBlock,
    switchSubblock,
    getState
  };
}

export function openCard(card) {
  if (!card) return;

  currentCard = card;
  chooseStartState(card);
  renderPanels();
  syncUniversalContent();
}

export function switchBlock(blockId) {
  if (!currentCard || !blockId) return;

  const blocks = getAvailableBlocks(currentCard);
  const nextBlock = blocks.find((block) => block.id === blockId);
  if (!nextBlock) return;

  activeBlockId = blockId;

  const subblocks = getAvailableSubblocks(nextBlock);
  activeSubblockId = getDefaultSubblockId(subblocks);

  renderPanels();
  syncLegacyTabs();
}

export function switchSubblock(subblockId) {
  const block = getActiveBlock();
  if (!block || !subblockId) return;

  const subblocks = getAvailableSubblocks(block);
  const nextSubblock = subblocks.find((subblock) => subblock.id === subblockId);
  if (!nextSubblock) return;

  activeSubblockId = subblockId;

renderPanels();
syncLegacyTabs();
}

function syncLegacyTabs() {
  if (!dom) return;

  const activeBlock = getActiveBlock();
  const activeSubblock = getActiveSubblock();

  if (!activeBlock || !activeSubblock) return;
  if (activeSubblock.figureView) {
    syncUniversalContent();
    return;
  }

  const subblockMap = {
    "3d": dom.tab3dBtn,
    "photos": dom.tabPhotoBtn,
    "schemes": dom.tabSchemeBtn,
    "videos": dom.tabVideoBtn
  };

  const blockMap = {
    "3d": dom.tab3dBtn,
    "schemes": dom.tabSchemeBtn,
    "drawing": dom.tabPhotoBtn,
    "video": dom.tabVideoBtn
  };

  const btn =
    subblockMap[activeSubblock.id] ||
    blockMap[activeBlock.id];

if (btn) {
  btn.click();
}

syncUniversalContent();
}

function normalizeAssetUrl(url) {
  if (!url) return url;

  const s = String(url);

  const isAbsolute =
    /^https?:\/\//i.test(s) ||
    s.startsWith("/") ||
    s.startsWith("data:");

  return isAbsolute
    ? s
    : `https://api.apparchi.ru/?path=${encodeURIComponent(s)}`;
}

function syncUniversalContent() {
  renderUniversalContent({
    card: currentCard,
    block: getActiveBlock(),
    subblock: getActiveSubblock()
  });
}

export function getState() {
  return {
    card: currentCard,
    activeBlockId,
    activeSubblockId,
    activeBlock: getActiveBlock(),
    activeSubblock: getActiveSubblock()
  };
}
