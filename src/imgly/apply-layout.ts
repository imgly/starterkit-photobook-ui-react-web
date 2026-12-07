import type CreativeEngine from '@cesdk/engine';
import type { AssetResult } from '@cesdk/engine';

/**
 * Creates a function that can be used to apply a layout asset to the current page
 * @param engine
 * @param config
 * @returns a function that can be used to apply a layout asset to the current page
 */
export const createApplyLayoutAsset = (
  engine: CreativeEngine,
  config = { addUndoStep: true }
) => {
  return async (asset: AssetResult) => {
    const scopeBefore = engine.editor.getGlobalScope('lifecycle/destroy');
    engine.editor.setGlobalScope('lifecycle/destroy', 'Allow');

    const page = engine.scene.getCurrentPage()!;
    let oldPage: number | undefined;
    let layoutPage: number | undefined;
    try {
      engine.block
        .findAllSelected()
        .forEach((block) => engine.block.setSelected(block, false));
      const sceneString = await fetch(asset.meta!.uri as string).then(
        (response) => response.text()
      );
      // Load the layout page from the scene string
      const blocks = await engine.block.loadFromString(sceneString);
      const [loaded] = blocks;
      if (loaded == null) throw new Error('The layout holds no block.');
      layoutPage = loaded;
      oldPage = engine.block.duplicate(page);
      // Delete all children from pageToApplyLayout
      engine.block.getChildren(page).forEach((child) => {
        engine.block.destroy(child);
      });
      // Copy all children from layoutPage to pageToApplyLayout
      engine.block.getChildren(layoutPage).forEach((child) => {
        engine.block.insertChild(
          page,
          child,
          engine.block.getChildren(page).length
        );
      });
      // Copy all asset (images/ text) content from the old page to the new layout page
      copyAssets(engine, oldPage, page);
    } finally {
      // Without this the scene stays destroyable and the duplicate stays behind
      // when the fetch or the scene string fails.
      if (oldPage !== undefined) engine.block.destroy(oldPage);
      if (layoutPage !== undefined) engine.block.destroy(layoutPage);
      engine.editor.setGlobalScope('lifecycle/destroy', scopeBefore);
    }
    if (config.addUndoStep) {
      engine.editor.addUndoStep();
    }
    return page;
  };
};

/**
 * Copies image files and text block contents from one page to another, while retaining the layout.
 * @param engine
 * @param fromPageId
 * @param toPageId
 */
const copyAssets = (
  engine: CreativeEngine,
  fromPageId: number,
  toPageId: number
) => {
  const fromChildren = visuallySortBlocks(
    engine,
    getChildrenTree(engine, fromPageId).flat()
  );
  const textsOnFromPage = fromChildren.filter((childId) =>
    engine.block.getType(childId).includes('text')
  );

  const imagesOnFromPage = fromChildren.filter(
    (childId) => engine.block.getKind(childId) === 'image'
  );

  const toChildren = visuallySortBlocks(
    engine,
    getChildrenTree(engine, toPageId).flat()
  );
  const textsOnToPage = toChildren.filter((childId) =>
    engine.block.getType(childId).includes('text')
  );
  const imagesOnToPage = toChildren.filter(
    (childId) => engine.block.getKind(childId) === 'image'
  );
  for (const [fromBlock, toBlock] of zip(textsOnFromPage, textsOnToPage)) {
    const fromText = engine.block.getString(fromBlock, 'text/text');
    const fromFontFileUri = engine.block.getString(
      fromBlock,
      'text/fontFileUri'
    );
    try {
      const fromTypeface = engine.block.getTypeface(fromBlock);
      engine.block.setFont(toBlock, fromFontFileUri, fromTypeface);
    } catch {
      // The source block carries no typeface; keep the target font.
    }
    const fromTextFillColor = engine.block.getColor(
      fromBlock,
      'fill/solid/color'
    );
    engine.block.setString(toBlock, 'text/text', fromText);
    engine.block.setColor(toBlock, 'fill/solid/color', fromTextFillColor);
  }
  for (const [fromBlock, toBlock] of zip(imagesOnFromPage, imagesOnToPage)) {
    const fromImageFill = engine.block.getFill(fromBlock);
    const toImageFill = engine.block.getFill(toBlock);
    if (fromImageFill == null || toImageFill == null) continue;
    const fromImageFileUri = engine.block.getString(
      fromImageFill,
      'fill/image/imageFileURI'
    );
    engine.block.setString(
      toImageFill,
      'fill/image/imageFileURI',
      fromImageFileUri
    );
    // copy image source sets
    const fromImageSourceSets = engine.block.getSourceSet(
      fromImageFill,
      'fill/image/sourceSet'
    );
    engine.block.setSourceSet(
      toImageFill,
      'fill/image/sourceSet',
      fromImageSourceSets
    );
    if (engine.block.supportsPlaceholderBehavior(fromBlock)) {
      engine.block.setPlaceholderBehaviorEnabled(
        toBlock,
        engine.block.isPlaceholderBehaviorEnabled(fromBlock)
      );
    }

    engine.block.resetCrop(toBlock);
  }
};

/** Pairs the items of two lists up to the length of the shorter one. */
const zip = <A, B>(first: A[], second: B[]): [A, B][] =>
  first.flatMap((a, index) => {
    const b = second[index];
    return b === undefined ? [] : [[a, b] as [A, B]];
  });

const getChildrenTree = (engine: CreativeEngine, block: number): number[] => {
  const children = engine.block.getChildren(block);
  return [
    ...children,
    ...children.map((childBlock) => getChildrenTree(engine, childBlock)).flat()
  ];
};

/**
 * Sorts an array of blocks from top to bottom, left to right based on the upper left edge coordinates
 * @param engine
 * @param blocks
 * @returns Sorted Block Ids
 */
const visuallySortBlocks = (engine: CreativeEngine, blocks: number[]) => {
  const blocksWithCoordinates = blocks
    .map((block) => ({
      block,
      coordinates: [
        Math.round(engine.block.getPositionX(block)),
        Math.round(engine.block.getPositionY(block))
      ] as [number, number]
    }))
    .sort(({ coordinates: [X1, Y1] }, { coordinates: [X2, Y2] }) => {
      if (Y1 === Y2) return X1 - X2;
      return Y1 - Y2;
    });
  return blocksWithCoordinates.map(({ block }) => block);
};
