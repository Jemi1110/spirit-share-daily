"""
Automatic translation of the Bible study definitions, from English into Spanish.

The free MyMemory API (https://mymemory.translated.net) translates; every text is kept
in the database, so friends reading the same word don't spend its daily quota again.
"""
import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from rest_framework import permissions, status
from rest_framework.decorators import api_view, permission_classes, throttle_classes
from rest_framework.response import Response
from rest_framework.throttling import UserRateThrottle

from .models import Translation

API_URL = 'https://api.mymemory.translated.net/get'
LANGUAGE_PAIR = 'en|es'
TIMEOUT_SECONDS = 15
# MyMemory takes up to 500 bytes a request
CHUNK_CHARACTERS = 400
MAX_TEXTS = 80
MAX_CHARACTERS = 8000
HAS_LETTERS = re.compile(r'[A-Za-z]{2}')
PARALLEL_REQUESTS = 4
# The machine translation, not a sentence from its shared memory, which may be from anywhere
MACHINE = 'MT!'


class TranslationUnavailable(Exception):
    pass


class TranslateThrottle(UserRateThrottle):
    rate = '60/hour'


def split_text(text):
    """Pieces under the request limit, cut between sentences or words"""
    pieces, current = [], ''
    for sentence in re.split(r'(?<=[.;:!?])\s+', text):
        while len(sentence) > CHUNK_CHARACTERS:
            cut = sentence.rfind(' ', 0, CHUNK_CHARACTERS)
            cut = cut if cut > 0 else CHUNK_CHARACTERS
            if current:
                pieces.append(current)
                current = ''
            pieces.append(sentence[:cut])
            sentence = sentence[cut:].lstrip()
        if current and len(current) + 1 + len(sentence) > CHUNK_CHARACTERS:
            pieces.append(current)
            current = sentence
        else:
            current = f'{current} {sentence}' if current else sentence
    if current:
        pieces.append(current)
    return pieces


def ask_translator(text):
    url = f'{API_URL}?{urllib.parse.urlencode({"q": text, "langpair": LANGUAGE_PAIR})}'
    try:
        with urllib.request.urlopen(url, timeout=TIMEOUT_SECONDS) as response:
            body = json.loads(response.read())
    except (urllib.error.URLError, TimeoutError, ValueError) as error:
        raise TranslationUnavailable from error
    if body.get('quotaFinished') or str(body.get('responseStatus')) != '200':
        raise TranslationUnavailable
    machine = next((match['translation'] for match in body.get('matches') or [] if match.get('created-by') == MACHINE), None)
    return machine or body['responseData']['translatedText']


def get_hash(text):
    return hashlib.sha256(f'{LANGUAGE_PAIR}:{text}'.encode()).hexdigest()


def translate_new(text):
    return ' '.join(ask_translator(piece) for piece in split_text(text))


def translate_all(texts):
    """
    Saved translations come from the database. The new ones are asked for in parallel
    (only the requests: the database is used from this thread) and then saved
    """
    cores = [text.strip() for text in texts]
    wanted = {get_hash(core): core for core in cores if HAS_LETTERS.search(core)}
    known = dict(Translation.objects.filter(source_hash__in=wanted).values_list('source_hash', 'translated'))
    missing = [(source_hash, core) for source_hash, core in wanted.items() if source_hash not in known]
    if missing:
        with ThreadPoolExecutor(max_workers=PARALLEL_REQUESTS) as pool:
            translated = list(pool.map(translate_new, [core for _, core in missing]))
        Translation.objects.bulk_create(
            [Translation(source_hash=source_hash, source=core, translated=result)
             for (source_hash, core), result in zip(missing, translated)],
            ignore_conflicts=True,
        )
        known.update((source_hash, result) for (source_hash, _), result in zip(missing, translated))

    results = []
    for text, core in zip(texts, cores):
        if not HAS_LETTERS.search(core):
            results.append(text)
            continue
        # The spaces around the text separate it from the formatting beside it
        start = text[:len(text) - len(text.lstrip())]
        end = text[len(text.rstrip()):]
        results.append(f'{start}{known[get_hash(core)]}{end}')
    return results


@api_view(['POST'])
@permission_classes([permissions.IsAuthenticated])
@throttle_classes([TranslateThrottle])
def translate_texts(request):
    texts = request.data.get('texts')
    if (
        not isinstance(texts, list) or not texts or len(texts) > MAX_TEXTS
        or not all(isinstance(text, str) for text in texts)
        or sum(len(text) for text in texts) > MAX_CHARACTERS
    ):
        return Response({'error': f'Send up to {MAX_TEXTS} texts, {MAX_CHARACTERS} characters in all.'},
                        status=status.HTTP_400_BAD_REQUEST)
    try:
        return Response({'translations': translate_all(texts)})
    except TranslationUnavailable:
        return Response({'error': 'The translator is not available now.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
