// The text of a chapter, ready for BibleText. Both kinds of Bible end up with the same HTML:
// paragraphs whose text is inside <span data-verse="16">, and headings that aren't part of any verse.
// Only these tags are created, and the text is never read as HTML, so there's nothing to sanitize.

const HEADING = /^(ms|mr|s|sr|r|sp|qa)\d*$/;
const POETRY = /^q[mrc]?(\d*)$/;
const INLINE_CLASSES: Record<string, string> = { nd: 'bible-small-caps', sc: 'bible-small-caps' };
const ITALICS = ['it', 'add', 'tl', 'em'];

interface Verse {
  number: string | null;
  /** The number goes before the first text of the verse */
  isNumberShown: boolean;
}

const addText = (target: Element, text: string, verse: Verse) => {
  const last = target.lastChild;
  if (last instanceof HTMLElement && last.dataset.verse === verse.number && verse.isNumberShown) {
    last.append(text);
    return;
  }
  const span = document.createElement('span');
  span.dataset.verse = verse.number!;
  if (!verse.isNumberShown) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'verse-number';
    // Shown with CSS, so it's not part of the text that is copied or highlighted
    button.dataset.number = verse.number!;
    button.setAttribute('aria-label', `Versículo ${verse.number}`);
    span.append(button);
    verse.isNumberShown = true;
  }
  span.append(text);
  target.append(span);
};

const addContent = (source: Element, target: Element, verse: Verse, isHeading: boolean) => {
  source.childNodes.forEach(node => {
    if (node instanceof Text) {
      // ¶ marks where a paragraph started in older editions
      const text = node.data.replace(/¶/g, '').replace(/\s+/g, ' ');
      if (!text || (text === ' ' && !target.textContent)) return;
      if (isHeading || !verse.number) target.append(text);
      else addText(target, text, verse);
    } else if (node instanceof Element) {
      const number = node.getAttribute('data-number');
      if (number) {
        verse.number = number;
        verse.isNumberShown = false;
        return;
      }
      const style = node.classList[0];
      let inner = target;
      if (ITALICS.includes(style)) inner = document.createElement('em');
      else if (INLINE_CLASSES[style]) {
        inner = document.createElement('span');
        inner.className = INLINE_CLASSES[style];
      }
      if (inner !== target) target.append(inner);
      addContent(node, inner, verse, isHeading);
    }
  });
};

/** The HTML of the Bible API, whose classes are the USFM styles: "q1" is a line of poetry */
export const getApiChapterHtml = (html: string, reference: string) => {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  const root = document.createElement('div');
  const verse: Verse = { number: null, isNumberShown: true };

  body.querySelectorAll('p').forEach(source => {
    const style = source.classList[0] || 'p';
    const isHeading = HEADING.test(style);
    // "Salmo 23" is already the title of the page
    if (isHeading && source.textContent?.trim() === reference) return;

    const target = document.createElement(isHeading ? 'h2' : 'p');
    const poetry = POETRY.exec(style);
    if (poetry) {
      target.className = 'bible-line';
      target.dataset.level = poetry[1] || '1';
    }
    if (style === 'd') target.className = 'bible-title';
    if (style === 'b') target.className = 'bible-break';

    addContent(source, target, verse, isHeading || style === 'd');
    // Without a space, the last word of a paragraph and the first of the next would be copied as one
    const lastVerse = target.lastElementChild;
    if (!isHeading && target.textContent) (lastVerse instanceof HTMLElement && lastVerse.dataset.verse ? lastVerse : target).append(' ');
    if (target.textContent || style === 'b') root.append(target);
  });
  return root.innerHTML;
};

/** An uploaded Bible, which only has the text of each verse */
export const getVersesHtml = (verses: Record<string, string>) => {
  const root = document.createElement('div');
  Object.entries(verses).forEach(([number, text]) => {
    const paragraph = document.createElement('p');
    paragraph.className = 'bible-verse';
    addText(paragraph, `${text} `, { number, isNumberShown: false });
    root.append(paragraph);
  });
  return root.innerHTML;
};
