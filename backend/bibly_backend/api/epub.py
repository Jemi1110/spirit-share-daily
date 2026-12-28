"""
Title, author and cover of an EPUB.

People upload these files, so nothing in them is trusted: sizes are limited, and the cover is always
drawn again as a small JPEG instead of keeping the original file.
"""
import html
import io
import posixpath
import re
import zipfile
from dataclasses import dataclass
from urllib.parse import unquote
from xml.etree import ElementTree

from django.utils.html import strip_tags
from PIL import Image

MAX_XML_BYTES = 5 * 1024 * 1024
MAX_COVER_BYTES = 20 * 1024 * 1024
MAX_COVER_PIXELS = 40_000_000
MAX_DESCRIPTION_LENGTH = 5000
COVER_SIZE = (480, 720)
COVER_FORMATS = ['JPEG', 'PNG', 'GIF', 'WEBP']
MAX_TEXT_BYTES = 40 * 1024 * 1024

# The reader of the app only shows text, and these are most of the size of a book
NOT_TEXT = (
    '.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tif', '.tiff', '.ttf', '.otf', '.woff', '.woff2',
    '.mp3', '.m4a', '.ogg', '.wav', '.mp4', '.m4v', '.webm', '.css', '.js',
)

CONTAINER = '{urn:oasis:names:tc:opendocument:xmlns:container}'
OPF = '{http://www.idpf.org/2007/opf}'
DC = '{http://purl.org/dc/elements/1.1/}'

@dataclass
class EpubDetails:
    title: str = ''
    author: str = ''
    description: str = ''
    cover: bytes | None = None  # JPEG

def read_epub(file):
    """Whatever can be read from the file. A broken book gives empty details, never an error."""
    details = EpubDetails()
    try:
        file.seek(0)
        with zipfile.ZipFile(file) as book:
            container = ElementTree.fromstring(read_entry(book, 'META-INF/container.xml', MAX_XML_BYTES))
            package_path = container.find(f'.//{CONTAINER}rootfile').get('full-path')
            package = ElementTree.fromstring(read_entry(book, package_path, MAX_XML_BYTES))
            details.title = get_text(package.find(f'.//{DC}title'))
            details.author = ', '.join(filter(None, map(get_text, package.findall(f'.//{DC}creator'))))
            details.description = get_description(package.find(f'.//{DC}description'))
            cover_path = find_cover(package, package_path)
            if cover_path:
                details.cover = draw_cover(read_entry(book, cover_path, MAX_COVER_BYTES))
    except Exception:  # Damaged files fail in many ways, and the book can be used without its details
        pass
    finally:
        file.seek(0)
    return details

def get_text_only(file):
    """The same book without pictures, fonts or sound. None if it can't be done, or if there's nothing to remove."""
    output = io.BytesIO()
    try:
        with zipfile.ZipFile(file) as book, zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as copy:
            entries = [entry for entry in book.infolist() if not entry.is_dir()]
            texts = [entry for entry in entries if not entry.filename.lower().endswith(NOT_TEXT)]
            if len(texts) == len(entries):
                return None
            left = MAX_TEXT_BYTES
            for entry in texts:
                content = read_entry(book, entry, left)
                left -= len(content)
                copy.writestr(entry.filename, content)
    except Exception:  # Damaged files fail in many ways: the reader gets the original
        return None
    output.seek(0)
    return output

def read_entry(book, path, limit):
    with book.open(path) as entry:
        content = entry.read(limit + 1)
    if len(content) > limit:
        raise ValueError(f'{path} is too big')
    return content

def get_text(element):
    return ' '.join(''.join(element.itertext()).split()) if element is not None else ''

def get_description(element):
    """Many books write it in HTML. Only its words are kept, with a line for each paragraph"""
    if element is None:
        return ''
    text = re.sub(r'(?i)<br\s*/?>|</p>|</div>', '\n', ''.join(element.itertext()))
    lines = [' '.join(line.split()) for line in html.unescape(strip_tags(text)).splitlines()]
    return '\n'.join(filter(None, lines))[:MAX_DESCRIPTION_LENGTH]

def find_cover(package, package_path):
    items = [item for item in package.iter(f'{OPF}item') if item.get('href')]
    images = [item for item in items if (item.get('media-type') or '').startswith('image/')]
    # EPUB 2 names the cover in its metadata, and EPUB 3 in the properties of the image
    named = next((meta.get('content') for meta in package.iter(f'{OPF}meta') if meta.get('name') == 'cover'), None)
    candidates = [
        *(item for item in images if 'cover-image' in (item.get('properties') or '').split()),
        *(item for item in images if named and named in (item.get('id'), item.get('href'))),
        *(item for item in images if 'cover' in f"{item.get('id')} {item.get('href')}".lower()),
    ]
    if not candidates:
        return None
    return posixpath.normpath(posixpath.join(posixpath.dirname(package_path), unquote(candidates[0].get('href'))))

def draw_cover(content):
    with Image.open(io.BytesIO(content), formats=COVER_FORMATS) as image:
        if image.width * image.height > MAX_COVER_PIXELS:
            raise ValueError('The cover is too big')
        image.draft('RGB', COVER_SIZE)
        rgba = image.convert('RGBA')
    rgba.thumbnail(COVER_SIZE)
    page = Image.new('RGB', rgba.size, 'white')
    page.paste(rgba, mask=rgba.getchannel('A'))
    output = io.BytesIO()
    page.save(output, 'JPEG', quality=82, optimize=True)
    return output.getvalue()
