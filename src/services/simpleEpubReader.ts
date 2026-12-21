// Simple, Reliable EPUB Reader
// Direct ZIP parsing without external libraries that cause issues

import JSZip from 'jszip';
import { contentsParser } from './contentsParser';

export interface SimpleChapter {
  id: string;
  title: string;
  content: string;
  /** Its place in the table of contents. Notes and progress are saved with it, so it never changes */
  order: number;
  /** The number the reader sees */
  number: number;
  wordCount: number;
}

export interface SimpleEpubBook {
  title: string;
  author: string;
  chapters: SimpleChapter[];
  totalChapters: number;
  /** Entries of the table of contents that lead to another part of the same chapter, by their order */
  sameChapter: Record<number, number>;
}

/** Often enough to see the book grow, without drawing the page again for each chapter */
const PROGRESS_INTERVAL_MS = 400;

/** One chapter per file: many books list several sections of the same file, and it would be repeated for each */
const groupByFile = (entries: any[]) => {
  const orders = new Map<string, number>();
  const sameChapter: Record<number, number> = {};
  const files = entries.filter(({ href, order }) => {
    const file = href.split('#')[0];
    if (orders.has(file)) {
      sameChapter[order] = orders.get(file)!;
      return false;
    }
    orders.set(file, order);
    return true;
  });
  return { files, sameChapter };
};

export class SimpleEpubReader {
  /** Resolves with the first chapter. The rest is added to the same book in the background. */
  async loadEpub(
    file: Blob,
    onProgress: (book: SimpleEpubBook, isComplete: boolean) => void,
    signal: AbortSignal
  ): Promise<SimpleEpubBook> {
    try {
      const zip = await JSZip.loadAsync(file);
      const opfPath = await this.findOpfFile(zip);
      const metadata = await this.parseMetadata(zip, opfPath);
      let { files, sameChapter } = groupByFile(await this.getChapterStructure(zip, opfPath));

      let firstChapter: SimpleChapter;
      try {
        firstChapter = await this.extractSingleChapter(zip, opfPath, files[0], 0);
      } catch (error) {
        console.error('SimpleEpubReader: Failed to load first chapter, trying fallback:', error);
        // If the table of contents doesn't work, use the order of the files
        ({ files, sameChapter } = groupByFile(await this.getSpineBasedStructure(zip, opfPath)));
        if (files.length === 0) throw new Error('No chapters found in EPUB');
        firstChapter = await this.extractSingleChapter(zip, opfPath, files[0], 0);
      }

      const book: SimpleEpubBook = {
        title: metadata.title,
        author: metadata.author,
        chapters: [firstChapter],
        totalChapters: files.length,
        sameChapter,
      };
      this.loadRemainingChapters(zip, opfPath, files, book, onProgress, signal);
      return book;
    } catch (error) {
      console.error('SimpleEpubReader: Error loading EPUB:', error);
      throw new Error(`Failed to load EPUB: ${error.message}`);
    }
  }

  private async getChapterStructure(zip: JSZip, opfPath: string): Promise<any[]> {
    
    try {
      // Use contentsParser to get real chapters from CONTENTS section
      const contentsResult = await contentsParser.parseContentsFromZip(zip);
      
      
      if (contentsResult.chapters.length > 0) {
        // Convert CONTENTS chapters to our structure
        const chapterStructure = contentsResult.chapters.map((chapter, index) => ({
          idref: chapter.id,
          href: chapter.href,
          index: index,
          order: chapter.order,
          title: chapter.title
        }));
        
        return chapterStructure;
      }
    } catch (error) {
      console.warn('SimpleEpubReader: CONTENTS parsing failed, falling back to spine:', error);
    }
    
    // Fallback to spine if CONTENTS parsing fails
    const opfFile = zip.file(opfPath);
    if (!opfFile) throw new Error('OPF file not found');

    const opfContent = await opfFile.async('text');
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfContent, 'text/xml');
    
    // Get spine items (reading order) - just structure, no content yet
    const spineItems = Array.from(doc.querySelectorAll('spine itemref'));
    const chapterStructure = [];
    
    for (let i = 0; i < spineItems.length; i++) {
      const itemref = spineItems[i];
      const idref = itemref.getAttribute('idref');
      
      if (!idref) continue;

      // Find manifest item
      const manifestItem = doc.querySelector(`manifest item[id="${idref}"]`);
      if (!manifestItem) continue;

      const href = manifestItem.getAttribute('href');
      if (!href) continue;

      chapterStructure.push({
        idref,
        href,
        index: i,
        order: chapterStructure.length + 1,
        title: `Chapter ${chapterStructure.length + 1}` // Fallback title
      });
    }
    
    return chapterStructure;
  }

  private async getSpineBasedStructure(zip: JSZip, opfPath: string): Promise<any[]> {
    
    const opfFile = zip.file(opfPath);
    if (!opfFile) throw new Error('OPF file not found');

    const opfContent = await opfFile.async('text');
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfContent, 'text/xml');
    
    // Get spine items (reading order)
    const spineItems = Array.from(doc.querySelectorAll('spine itemref'));
    const chapterStructure = [];
    
    for (let i = 0; i < spineItems.length; i++) {
      const itemref = spineItems[i];
      const idref = itemref.getAttribute('idref');
      
      if (!idref) continue;

      // Find manifest item
      const manifestItem = doc.querySelector(`manifest item[id="${idref}"]`);
      if (!manifestItem) continue;

      const href = manifestItem.getAttribute('href');
      if (!href) continue;

      // Basic filtering even in spine fallback
      const filename = href.toLowerCase();
      const isAuxiliaryFile = [
        'cover', 'back', 'front', 'title', 'copyright', 'toc', 'contents',
        'notes', 'bibliography', 'index', 'acknowledgment', 'preface',
        'table', 'resources', 'about', 'author', 'ba.xhtml', 'dis.xhtml'
      ].some(keyword => filename.includes(keyword));
      
      if (isAuxiliaryFile) {
        continue;
      }

      chapterStructure.push({
        idref,
        href,
        index: i,
        order: chapterStructure.length + 1,
        title: `Chapter ${chapterStructure.length + 1}` // Fallback title
      });
    }
    
    return chapterStructure;
  }

  private async extractSingleChapter(zip: JSZip, opfPath: string, chapterInfo: any, index: number): Promise<SimpleChapter> {
    const basePath = opfPath.substring(0, opfPath.lastIndexOf('/') + 1);
    
    // Clean href - remove fragments (everything after #)
    const cleanHref = chapterInfo.href.split('#')[0];
    const chapterPath = basePath + cleanHref;
    
    
    const chapterFile = zip.file(chapterPath);
    if (!chapterFile) {
      throw new Error(`Chapter file not found: ${chapterPath}`);
    }

    const chapterHtml = await chapterFile.async('text');
    const parser = new DOMParser();
    const chapterDoc = parser.parseFromString(chapterHtml, 'text/html');
    
    // Extract title and content - prioritize HTML titles over generic CONTENTS titles
    
    const htmlTitle = this.extractChapterTitle(chapterDoc, chapterInfo.order);
    
    // Use HTML title if it's more descriptive than CONTENTS title
    let title = chapterInfo.title;
    if (!title || title.startsWith('Chapter ') || title.match(/^Chapter\s+\d+$/)) {
      // CONTENTS title is generic, prefer HTML title
      title = htmlTitle;
    } else if (htmlTitle && !htmlTitle.startsWith('Chapter ') && htmlTitle !== title) {
      // Both have real titles, prefer HTML as it's usually more accurate
      title = htmlTitle;
    }
    
    const content = this.extractChapterContent(chapterDoc);
    
    // Count words from text content, not HTML
    const textForWordCount = chapterDoc.body?.textContent || '';
    const wordCount = textForWordCount.split(/\s+/).filter(word => word.length > 0).length;
    
    
    
    return {
      id: chapterInfo.idref,
      title,
      content,
      order: chapterInfo.order,
      number: index + 1,
      wordCount
    };
  }

  private async loadRemainingChapters(
    zip: JSZip,
    opfPath: string,
    files: any[],
    book: SimpleEpubBook,
    onProgress: (book: SimpleEpubBook, isComplete: boolean) => void,
    signal: AbortSignal
  ): Promise<void> {
    let lastProgress = performance.now();
    for (let i = 1; i < files.length; i++) {
      // Let the page answer to the reader between chapters
      await new Promise(resolve => setTimeout(resolve));
      if (signal.aborted) return;
      try {
        book.chapters.push(await this.extractSingleChapter(zip, opfPath, files[i], i));
      } catch (error) {
        // Continue with other chapters even if one fails
        console.error(`SimpleEpubReader: Error loading chapter ${i + 1}:`, error);
      }
      if (performance.now() - lastProgress > PROGRESS_INTERVAL_MS && !signal.aborted) {
        onProgress(book, false);
        lastProgress = performance.now();
      }
    }
    await new Promise(resolve => setTimeout(resolve));
    if (!signal.aborted) onProgress(book, true);
  }

  private async findOpfFile(zip: JSZip): Promise<string> {
    // Check container.xml first
    const containerFile = zip.file('META-INF/container.xml');
    if (containerFile) {
      const containerContent = await containerFile.async('text');
      const match = containerContent.match(/full-path="([^"]+)"/);
      if (match) {
        return match[1];
      }
    }

    // Fallback: find .opf files
    const opfFiles = Object.keys(zip.files).filter(name => name.endsWith('.opf'));
    if (opfFiles.length > 0) {
      return opfFiles[0];
    }

    throw new Error('No OPF file found in EPUB');
  }

  private async parseMetadata(zip: JSZip, opfPath: string): Promise<{title: string, author: string}> {
    const opfFile = zip.file(opfPath);
    if (!opfFile) throw new Error('OPF file not found');

    const opfContent = await opfFile.async('text');
    const parser = new DOMParser();
    const doc = parser.parseFromString(opfContent, 'text/xml');

    const title = doc.querySelector('title')?.textContent?.trim() || 'Unknown Title';
    const author = doc.querySelector('creator')?.textContent?.trim() || 'Unknown Author';

    return { title, author };
  }

  private extractChapterTitle(doc: Document, fallbackNumber: number): string {
    
    // Try different methods to find chapter title
    
    // Method 1: Look for headings with better filtering (including links inside headings)
    const headings = doc.querySelectorAll('h1, h2, h3, h4, h5, h6');
    
    for (const heading of headings) {
      let text = heading.textContent?.trim();
      
      if (text && text.length > 0 && text.length < 200) {
        const originalText = text;
        
        // Clean up common chapter prefixes
        text = text.replace(/^(CHAPTER\s+\w+:?\s*)/i, '').trim();
        text = text.replace(/^(Chapter\s+\d+:?\s*)/i, '').trim();
        text = text.replace(/^(\d+\.\s*)/i, '').trim();
        
        
        // If we have meaningful text after cleanup, use it
        if (text.length > 0 && !text.match(/^(chapter|cap\\.?)\\s*\\d*$/i)) {
          return text;
        }
      }
    }
    
    // Method 1.5: Look specifically for h1 with links (like in this EPUB)
    const h1Links = doc.querySelectorAll('h1 a, h2 a, h3 a');
    
    for (const link of h1Links) {
      let text = link.textContent?.trim();
      
      if (text && text.length > 0 && text.length < 200) {
        const originalText = text;
        
        // Clean up common chapter prefixes
        text = text.replace(/^(CHAPTER\s+\w+:?\s*)/i, '').trim();
        text = text.replace(/^(Chapter\s+\d+:?\s*)/i, '').trim();
        text = text.replace(/^(\d+\.\s*)/i, '').trim();
        
        
        // If we have meaningful text after cleanup, use it
        if (text.length > 0 && !text.match(/^(chapter|cap\\.?)\\s*\\d*$/i)) {
          return text;
        }
      }
    }
    
    // Method 2: Look for title tag
    const titleElement = doc.querySelector('title');
    if (titleElement) {
      let titleText = titleElement.textContent?.trim();
      if (titleText && titleText.length > 0 && titleText.length < 200) {
        // Clean up title text too
        titleText = titleText.replace(/^(CHAPTER\s+\w+:?\s*)/i, '').trim();
        titleText = titleText.replace(/^(Chapter\s+\d+:?\s*)/i, '').trim();
        if (titleText.length > 0) {
          return titleText;
        }
      }
    }
    
    // Method 3: Look for first paragraph that might be a title
    const paragraphs = doc.querySelectorAll('p');
    for (const p of paragraphs) {
      const text = p.textContent?.trim();
      if (text && text.length > 0 && text.length < 100) {
        // Check if it looks like a title (short, no periods at end, etc.)
        if (!text.endsWith('.') && !text.includes('\n')) {
          return text;
        }
      }
    }
    
    // Method 4: Look for strong/bold text
    const strongElements = doc.querySelectorAll('strong, b');
    for (const element of strongElements) {
      const text = element.textContent?.trim();
      if (text && text.length > 0 && text.length < 100) {
        return text;
      }
    }
    
    // Fallback
    return `Chapter ${fallbackNumber}`;
  }

  private extractChapterContent(doc: Document): string {
    
    // Remove unwanted elements
    const unwantedSelectors = [
      'script', 'style', 'nav', 'header', 'footer', 
      '.navigation', '.nav', '.toc', '.table-of-contents'
    ];
    
    unwantedSelectors.forEach(selector => {
      const elements = doc.querySelectorAll(selector);
      elements.forEach(el => el.remove());
    });
    
    // Get body or main content
    const body = doc.querySelector('body') || doc.documentElement;
    if (!body) {
      return '<p>No se pudo encontrar el contenido del capítulo</p>';
    }
    
    
    // Extract HTML content instead of just text
    let htmlContent = body.innerHTML || '';
    
    // Clean up the HTML AND REMOVE ALL LINKS
    const originalLength = htmlContent.length;
    const linkCount = (htmlContent.match(/<a[^>]*>/gi) || []).length;
    
    htmlContent = htmlContent
      .replace(/<script[^>]*>.*?<\/script>/gi, '') // Remove scripts
      .replace(/<style[^>]*>.*?<\/style>/gi, '') // Remove styles
      .replace(/<a[^>]*>/gi, '') // Remove all <a> opening tags
      .replace(/<\/a>/gi, '') // Remove all </a> closing tags
      .replace(/\s+/g, ' ') // Normalize whitespace
      .replace(/>\s+</g, '><')
      .trim();
    
    if (linkCount > 0) {
    }
    
    
    // If no HTML content, fall back to text content formatted as paragraphs
    if (!htmlContent || htmlContent.length < 50) {
      const textContent = body.textContent || '';
      
      if (textContent.trim().length > 0) {
        const paragraphs = textContent
          .split(/\n\s*\n/)
          .filter(p => p.trim().length > 0)
          .map(p => `<p>${p.trim()}</p>`)
          .join('\n');
        
        return paragraphs || '<p>Contenido de texto no disponible</p>';
      } else {
        return '<p>Contenido no disponible - archivo EPUB puede estar corrupto</p>';
      }
    }
    
    return htmlContent;
  }
}

export const simpleEpubReader = new SimpleEpubReader();
