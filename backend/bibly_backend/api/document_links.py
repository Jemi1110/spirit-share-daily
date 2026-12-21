"""
Temporary links to the uploaded documents.

The media folder doesn't serve them. Whoever can open a document gets a signed link, which works
without a session (to open a PDF in another tab, for example) but stops working after a while.
"""
import os
import time

from django.core import signing
from django.http import FileResponse, Http404, HttpResponseForbidden
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.views.decorators.http import require_safe

from .epub import get_text_only
from .models import BibleHighlightComment, BookHighlightComment, Document

MAX_AGE_SECONDS = 60 * 60
signer = signing.TimestampSigner(salt='document-file')
audio_signer = signing.Signer(salt='note-audio')
cover_signer = signing.Signer(salt='document-cover')
DAY_SECONDS = 24 * 60 * 60
AUDIO_TYPES = {'.webm': 'audio/webm', '.ogg': 'audio/ogg', '.mp4': 'audio/mp4', '.m4a': 'audio/mp4'}

CONTENT_TYPES = {
    'pdf': 'application/pdf',
    'epub': 'application/epub+zip',
    'xml': 'application/xml',
    'json': 'application/json',
    'txt': 'text/plain; charset=utf-8',
}

def get_document_link(document, request):
    path = reverse('document-file', kwargs={'signature': signer.sign(document.pk)})
    return request.build_absolute_uri(path)

@require_safe
def document_file(request, signature):
    try:
        document_id = signer.unsign(signature, max_age=MAX_AGE_SECONDS)
    except signing.BadSignature:
        return HttpResponseForbidden('This link is no longer valid.')
    
    document = get_object_or_404(Document, pk=document_id)
    try:
        file = document.file.open('rb')
    except (FileNotFoundError, ValueError):
        raise Http404
    
    filename = document.file.name.split('/')[-1]
    if document.file_type == 'epub' and request.GET.get('content') == 'text':
        text_only = get_text_only(file)
        if text_only:
            file.close()
            file = text_only
        else:
            file.seek(0)
    
    # Anything else is downloaded: people upload these files, and the browser shouldn't run them here
    response = FileResponse(
        file,
        as_attachment=document.file_type != 'pdf',
        filename=filename,
        content_type=CONTENT_TYPES.get(document.file_type, 'application/octet-stream'),
    )
    response['Cache-Control'] = 'private, no-store'
    return response

def get_cover_link(document, request):
    """The same link all day, so the browser keeps the covers instead of loading them on every visit"""
    day = int(time.time() // DAY_SECONDS)
    path = reverse('document-cover', kwargs={'signature': cover_signer.sign(f'{document.pk}.{day}')})
    return request.build_absolute_uri(path)

@require_safe
def document_cover(request, signature):
    try:
        document_id, day = cover_signer.unsign(signature).rsplit('.', 1)
    except (signing.BadSignature, ValueError):
        return HttpResponseForbidden('This link is no longer valid.')
    # Made today or yesterday
    if int(time.time() // DAY_SECONDS) - int(day) > 1:
        return HttpResponseForbidden('This link is no longer valid.')
    document = get_object_or_404(Document, pk=document_id)
    try:
        file = document.cover.open('rb')
    except (FileNotFoundError, ValueError):
        raise Http404
    response = FileResponse(file, content_type='image/jpeg')
    response['Cache-Control'] = f'private, max-age={DAY_SECONDS}'
    return response

def get_audio_link(comment, request):
    """
    Voice notes are as private as the highlight they belong to: a signed link, like documents.
    The link stays the same for an hour, so a note that is playing isn't reloaded when the notes refresh.
    """
    hour = int(time.time() // 3600)
    kind = 'bible' if isinstance(comment, BibleHighlightComment) else 'book'
    path = reverse('note-audio', kwargs={'signature': audio_signer.sign(f'{kind}:{comment.pk}.{hour}')})
    return request.build_absolute_uri(path)

@require_safe
def note_audio(request, signature):
    try:
        kind, value = audio_signer.unsign(signature).split(':', 1)
        comment_id, hour = value.rsplit('.', 1)
    except (signing.BadSignature, ValueError):
        return HttpResponseForbidden('This link is no longer valid.')
    # Made this hour or the one before
    if int(time.time() // 3600) - int(hour) > 1:
        return HttpResponseForbidden('This link is no longer valid.')
    comment = get_object_or_404(BibleHighlightComment if kind == 'bible' else BookHighlightComment, pk=comment_id)
    if not comment.audio:
        raise Http404
    extension = os.path.splitext(comment.audio.name)[1].lower()
    return FileResponse(comment.audio.open('rb'), content_type=AUDIO_TYPES.get(extension, 'audio/webm'))
