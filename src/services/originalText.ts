import { translateAPI } from '@/services/api';

// The dictionary of Strong's numbers: https://bolls.life
const BASE_URL = 'https://bolls.life';

export interface OriginalWord {
  text: string;
  /** "G26" for Greek, "H7462" for Hebrew. Empty if the dictionary doesn't have it, as a preposition with its ending */
  strongs: string;
  /** Where its translation is in the verse: [start, end] of each piece. Empty if it has none of its own */
  pieces: [number, number][];
}

export interface OriginalVerse {
  /** In the Reina-Valera 1909, the one whose words are linked to the original ones */
  text: string;
  words: OriginalWord[];
}

/** The verses of a chapter by their number. See scripts/build_interlinear.py */
type ApiChapter = Record<string, [text: string, words: [text: string, strongs: string, ends: number[]][]]>;

export interface Definition {
  lexeme: string;
  transliteration: string;
  pronunciation: string;
  shortDefinition: string;
  /** Simple HTML, already cleaned */
  html: string;
}

const get = async <T>(path: string): Promise<T> => {
  const response = await fetch(`${BASE_URL}${path}`);
  if (!response.ok) throw new Error(`Original text error: ${response.status}`);
  return response.json();
};

/** The original words of a chapter with the part of each verse that translates them */
export const getOriginalChapter = async (chapterId: string): Promise<Record<string, OriginalVerse>> => {
  const response = await fetch(`${import.meta.env.BASE_URL}interlinear/${chapterId.replace('.', '/')}.json`);
  if (!response.ok) throw new Error(`Original text error: ${response.status}`);
  const verses: ApiChapter = await response.json();
  return Object.fromEntries(Object.entries(verses).map(([number, [text, words]]) => [number, {
    text,
    words: words.map(([word, strongs, ends]) => ({
      text: word,
      strongs,
      pieces: ends.flatMap((start, index): [number, number][] => (index % 2 === 0 ? [[start, ends[index + 1]]] : [])),
    })),
  }]));
};

const ALLOWED_TAGS = new Set(['B', 'I', 'EM', 'STRONG', 'OL', 'UL', 'LI', 'P', 'BR']);

/** Keeps only plain formatting from the dictionary's HTML: no links, attributes or scripts */
const cleanHtml = (html: string) => {
  const source = new DOMParser().parseFromString(html, 'text/html').body;
  const target = document.createElement('div');
  const copy = (from: Node, to: Node) => {
    from.childNodes.forEach(child => {
      if (child.nodeType === Node.TEXT_NODE) {
        to.appendChild(document.createTextNode(child.textContent || ''));
      } else if (child instanceof Element) {
        if (ALLOWED_TAGS.has(child.tagName)) {
          const element = document.createElement(child.tagName.toLowerCase());
          if (child.tagName === 'OL' && child.getAttribute('type') === 'a') element.setAttribute('type', 'a');
          to.appendChild(element);
          copy(child, element);
        } else if (child.tagName !== 'SCRIPT' && child.tagName !== 'STYLE') {
          copy(child, to);
        }
      }
    });
  };
  copy(source, target);
  return target.innerHTML;
};

interface ApiDefinition {
  lexeme: string;
  transliteration: string;
  pronunciation: string;
  short_definition: string;
  definition: string;
}

// What the server takes in one request
const BATCH_TEXTS = 60;
const BATCH_CHARACTERS = 6000;

const translateTexts = async (texts: string[]) => {
  const batches: string[][] = [[]];
  let characters = 0;
  texts.forEach(text => {
    const batch = batches[batches.length - 1];
    if (batch.length > 0 && (batch.length >= BATCH_TEXTS || characters + text.length > BATCH_CHARACTERS)) {
      batches.push([]);
      characters = 0;
    }
    batches[batches.length - 1].push(text);
    characters += text.length;
  });
  const translated: string[] = [];
  for (const batch of batches) translated.push(...(await translateAPI.translate(batch)).translations);
  return translated;
};

/** The definition in Spanish: each piece of text is translated and the formatting stays */
export const translateDefinition = async (definition: Definition): Promise<Definition> => {
  const container = document.createElement('div');
  container.innerHTML = definition.html; // Already cleaned by cleanHtml
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) nodes.push(walker.currentNode as Text);

  const [shortDefinition, ...pieces] = await translateTexts([definition.shortDefinition, ...nodes.map(node => node.data)]);
  nodes.forEach((node, index) => { node.data = pieces[index]; });
  return { ...definition, shortDefinition, html: container.innerHTML };
};

/** From Brown-Driver-Briggs (Hebrew) and Thayer (Greek), in English */
export const getDefinition = async (strongs: string): Promise<Definition | null> => {
  const [entry] = await get<ApiDefinition[]>(`/dictionary-definition/BDBT/${strongs}/`);
  if (!entry) return null;
  return {
    lexeme: entry.lexeme,
    transliteration: entry.transliteration,
    pronunciation: entry.pronunciation,
    shortDefinition: entry.short_definition,
    // The first lines repeat the word, its transliteration and pronunciation
    html: cleanHtml(entry.definition
      .replace(/^[\s\S]*?(Phonetic:[^<]*<b>[^<]*<\/b>\s*(<p\s*\/>)?)/, '')
      // Its sections start with a dash
      .replace(/(^|>)\s*-\s+/g, '$1')),
  };
};
