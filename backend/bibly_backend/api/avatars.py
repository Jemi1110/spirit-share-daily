"""The pictures people put on their profile"""
import io

from django.core.files.base import ContentFile
from PIL import Image, ImageOps

MAX_BYTES = 10 * 1024 * 1024
MAX_PIXELS = 50_000_000
FORMATS = ('JPEG', 'PNG', 'WEBP')
AVATAR_SIZE = (512, 512)
BANNER_SIZE = (1200, 480)

def draw_photo(file, size):
    """
    The centre of the photo as a JPEG of that size, or None if it can't be used.

    It's drawn again because the folder is public: the original may say where it was taken.
    """
    if file.size > MAX_BYTES:
        return None
    try:
        with Image.open(file, formats=FORMATS) as image:
            if image.width * image.height > MAX_PIXELS:
                return None
            photo = ImageOps.exif_transpose(image).convert('RGBA')
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        return None
    photo = ImageOps.fit(photo, size)
    page = Image.new('RGB', size, 'white')
    page.paste(photo, mask=photo)
    output = io.BytesIO()
    page.save(output, 'JPEG', quality=85)
    return ContentFile(output.getvalue())

def get_avatar_url(user, request):
    return request.build_absolute_uri(user.avatar.url) if user.avatar else None
