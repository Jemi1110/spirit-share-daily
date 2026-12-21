"""
Title, author and cover of an EPUB.

People upload these files, so nothing in them is trusted: sizes are limited, and the cover is always
drawn again as a small JPEG instead of keeping the original file.
"""
import io
import posixpath
import zipfile
from dataclasses import dataclass
from urllib.parse import unquote
from xml.etree import ElementTree

from PIL import Image

MAX_XML_BYTES = 5 * 1024 * 1024
MAX_COVER_BYTES = 20 * 1024 * 1024
MAX_COVER_PIXELS = 40_000_000
COVER_SIZE = (480, 720)
COVER_FORMATS = ['JPEG', 'PNG', 'GIF', 'WEBP']

CONTAINER = '{urn:oasis:names:tc:opendocument:xmlns:container}'
OPF = '{http://www.idpf.org/2007/opf}'
DC = '{http://purl.org/dc/elements/1.1/}'

@dataclass
class EpubDetails:
    title: str = ''
    author: str = ''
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
            cover_path = find_cover(package, package_path)
            if cover_path:
                details.cover = draw_cover(read_entry(book, cover_path, MAX_COVER_BYTES))
    except Exception:  # Damaged files fail in many ways, and the book can be used without its details
        pass
    finally:
        file.seek(0)
    return details

def read_entry(book, path, limit):
    with book.open(path) as entry:
        content = entry.read(limit + 1)
    if len(content) > limit:
        raise ValueError(f'{path} is too big')
    return content

def get_text(element):
    return ' '.join(''.join(element.itertext()).split()) if element is not None else ''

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
