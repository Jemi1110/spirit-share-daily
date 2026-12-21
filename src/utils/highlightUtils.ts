/** The element that holds a chapter's text, without the title the reader adds above it */
export const getChapterContent = (chapterNumber: number): Element | null =>
  document.querySelector(`[data-chapter="${chapterNumber}"] [data-chapter-content]`);

/** Number of characters between the start of `root` and a point in the DOM */
export const getAbsoluteOffset = (root: Element, node: Node, offset: number): number => {
  const range = document.createRange();
  range.selectNodeContents(root);

  // A selection can start or end outside the chapter: keep it within the chapter
  const position = range.comparePoint(node, offset);
  if (position < 0) return 0;
  if (position === 0) range.setEnd(node, offset);

  return range.toString().length;
};

export const restoreRangeByOffset = (root: Element, startOffset: number, endOffset: number): Range | null => {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let currentOffset = 0;
  let hasStart = false;

  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const nodeEnd = currentOffset + node.length;

    if (!hasStart && startOffset < nodeEnd) {
      range.setStart(node, Math.max(0, startOffset - currentOffset));
      hasStart = true;
    }
    if (hasStart && endOffset <= nodeEnd) {
      range.setEnd(node, endOffset - currentOffset);
      return range;
    }
    currentOffset = nodeEnd;
  }

  return null;
};

const withoutSpaces = (text: string) => text.replace(/\s+/g, '');

/**
 * Finds a highlight in its chapter. If the saved position doesn't match the text
 * (older highlights were saved without a position), looks for the text instead.
 */
export const findHighlightRange = (
  root: Element,
  highlight: { text: string; startOffset: number; endOffset: number }
): Range | null => {
  const target = withoutSpaces(highlight.text);
  if (!target) return null;

  const saved = restoreRangeByOffset(root, highlight.startOffset, highlight.endOffset);
  if (saved && withoutSpaces(saved.toString()) === target) return saved;

  const content = root.textContent || '';
  const index = withoutSpaces(content).indexOf(target);
  if (index === -1) return null;

  // Translate positions in the text without spaces back to the original text
  const positions: number[] = [];
  for (let i = 0; i < content.length; i++) {
    if (!/\s/.test(content[i])) positions.push(i);
  }
  return restoreRangeByOffset(root, positions[index], positions[index + target.length - 1] + 1);
};
