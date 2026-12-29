"""
The Bible API (api.bible), through the backend: its key stays on the server instead of in every browser.

Only the few reads the app needs pass, and their answers are kept on the disk,
so many readers of the same chapter spend a single request of the key's quota.
"""
import json
import logging
import re
import urllib.error
import urllib.parse
import urllib.request

from django.conf import settings
from django.core.cache import caches
from django.http import HttpResponse, JsonResponse
from django.views.decorators.http import require_safe

logger = logging.getLogger(__name__)

API_URL = 'https://rest.api.bible/v1/'
HOUR = 60 * 60
DAY = 24 * HOUR
# The licenses allow keeping the text for 30 days at most
TEXT_CACHE_SECONDS = 28 * DAY
SEARCH_CACHE_SECONDS = DAY
# Shorter, so a version added to the key soon appears in the app
VERSIONS_CACHE_SECONDS = 6 * HOUR
TIMEOUT_SECONDS = 15

ALLOWED_PATHS = re.compile(
    r'^bibles(/[A-Za-z0-9-]{1,64}(/(books|search|chapters/[A-Za-z0-9.]{1,40}|verses/[A-Za-z0-9.]{1,40}))?)?$'
)
ALLOWED_PARAMS = {
    'include-chapters', 'content-type', 'include-notes', 'include-titles', 'include-verse-numbers',
    'include-chapter-numbers', 'query', 'limit', 'sort', 'offset', 'include-full-details',
}

def get_cache_seconds(path):
    if path == 'bibles':
        return VERSIONS_CACHE_SECONDS
    return SEARCH_CACHE_SECONDS if path.endswith('/search') else TEXT_CACHE_SECONDS

@require_safe
def bible_api(request, path):
    if not ALLOWED_PATHS.match(path):
        return JsonResponse({'error': 'Not available.'}, status=404)
    if not settings.BIBLE_API_KEY:
        return JsonResponse({'error': 'The Bible API key is missing on the server.'}, status=503)

    params = sorted((key, value) for key, value in request.GET.items() if key in ALLOWED_PARAMS)
    url = f'{API_URL}{path}?{urllib.parse.urlencode(params)}'
    cache = caches['bible']
    cache_key = f'bible-api:{url}'
    body = cache.get(cache_key)
    if body is None:
        outside_request = urllib.request.Request(url, headers={'api-key': settings.BIBLE_API_KEY})
        try:
            with urllib.request.urlopen(outside_request, timeout=TIMEOUT_SECONDS) as response:
                body = response.read()
        except urllib.error.HTTPError as error:
            return JsonResponse({'error': 'The Bible API refused the request.'}, status=error.code)
        except (urllib.error.URLError, TimeoutError):
            return JsonResponse({'error': 'The Bible API did not answer.'}, status=502)
        try:
            json.loads(body)
        except ValueError:
            return JsonResponse({'error': 'The Bible API answered something unexpected.'}, status=502)
        try:
            cache.set(cache_key, body, get_cache_seconds(path))
        except OSError:  # A full disk doesn't stop the reading
            logger.exception('Could not keep an answer of the Bible API')
    return HttpResponse(body, content_type='application/json')
