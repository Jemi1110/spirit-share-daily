// Anyone can upload a book and share it, so its HTML can't be trusted:
// only plain text formatting gets through.
const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'article', 'aside', 'b', 'blockquote', 'br', 'cite', 'code', 'dd', 'div', 'dl', 'dt', 'em',
  'figcaption', 'figure', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'li', 'main', 'ol', 'p', 'pre', 'q',
  's', 'section', 'small', 'span', 'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr',
  'u', 'ul',
]);
const ALLOWED_ATTRIBUTES = new Set(['alt', 'colspan', 'dir', 'lang', 'rowspan', 'src']);
const IMAGE_SOURCE = /^(https?:|data:image\/(png|jpeg|gif|webp);)/i;

export const sanitizeBookHtml = (html: string) => {
  const { body } = new DOMParser().parseFromString(html, 'text/html');

  body.querySelectorAll('*').forEach(element => {
    if (!ALLOWED_TAGS.has(element.localName)) {
      element.remove();
      return;
    }
    Array.from(element.attributes).forEach(({ name }) => {
      if (!ALLOWED_ATTRIBUTES.has(name)) element.removeAttribute(name);
    });
    // Images stored inside the EPUB have relative paths, which don't exist on our server
    if (element.localName === 'img' && !IMAGE_SOURCE.test(element.getAttribute('src') || '')) element.remove();
  });

  return { html: body.innerHTML, text: body.textContent || '' };
};
