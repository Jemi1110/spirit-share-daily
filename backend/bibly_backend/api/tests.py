import importlib
import io
import json
import re
import tempfile
import zipfile
from datetime import datetime, timedelta
from unittest import mock
from xml.sax.saxutils import escape

from django.apps import apps
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.conf import settings
from django.core.cache import cache, caches
from django.core.exceptions import ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import CommandError, call_command
from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from PIL import Image
from rest_framework.test import APIClient, APITestCase

from .models import (
    BibleVersion, Blog, BookHighlight, Comment, Devotional, Document, Friendship,
    Meeting, Partner, Post, PrayerRequest, ReadingDay, ReadingGroup, ReadingPlan, ReadingProgress, Series, SeriesDay, Shelf,
    StudyMaterial, Verse
)

User = get_user_model()


class PermissionsTestCase(APITestCase):
    def setUp(self):
        self.ana = self.create_user('ana')
        self.beto = self.create_user('beto')
        self.as_ana = self.client_for(self.ana)
        self.as_beto = self.client_for(self.beto)
        self.as_anonymous = APIClient()

    def create_user(self, name):
        return User.objects.create_user(username=name, email=f'{name}@example.test', password='test-pass')

    def client_for(self, user):
        client = APIClient()
        client.force_authenticate(user)
        return client

    def create_document(self, **kwargs):
        return Document.objects.create(
            name='Libro', owner=self.ana, file='libro.epub', file_type='epub', file_size=1, **kwargs
        )

    def create_highlight(self, document, client=None, highlight_id='h1'):
        return (client or self.as_ana).post('/api/book-highlights/', {
            'id': highlight_id, 'user_name': 'otro nombre', 'document_id': str(document.id),
            'chapter_number': 1, 'highlighted_text': 'texto', 'start_offset': 5, 'end_offset': 10,
        }, format='json')


class AccountPermissionsTests(PermissionsTestCase):
    def test_nobody_can_edit_or_delete_an_account_by_id(self):
        url = f'/api/accounts/{self.ana.id}/'
        for client in (self.as_ana, self.as_beto):
            self.assertEqual(client.patch(url, {'email': 'x@example.test'}).status_code, 405)
            self.assertEqual(client.delete(url).status_code, 405)
        self.ana.refresh_from_db()
        self.assertEqual(self.ana.email, 'ana@example.test')

    def test_accounts_need_login_and_hide_emails(self):
        self.assertEqual(self.as_anonymous.get('/api/accounts/').status_code, 401)
        self.assertNotContains(self.as_beto.get('/api/accounts/'), '@example.test')
        self.assertNotContains(self.as_beto.get(f'/api/accounts/{self.ana.id}/'), '@example.test')

    def test_content_does_not_expose_the_author_email(self):
        post = Post.objects.create(user=self.ana, content='hola')
        Comment.objects.create(user=self.ana, post=post, content='hola')
        document = self.create_document(is_public=True)
        document.collaborators.add(self.beto)
        for url in ('/api/posts/', '/api/documents/'):
            response = self.as_anonymous.get(url)
            self.assertContains(response, 'ana')
            self.assertNotContains(response, '@example.test')

    def test_own_profile_can_be_read_and_edited(self):
        self.assertEqual(self.as_ana.get('/api/accounts/profile/').data['email'], 'ana@example.test')
        response = self.as_ana.put('/api/accounts/profile/', {'bio': 'nueva'}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['bio'], 'nueva')

    def test_register_login_and_follow_still_work(self):
        data = {'username': 'caro', 'email': 'caro@example.test', 'password': 'test-pass'}
        self.assertEqual(self.as_anonymous.post('/api/accounts/register/', data).status_code, 201)
        self.assertIn('access', self.as_anonymous.post('/api/auth/login/', data).data)
        self.assertEqual(self.as_beto.post(f'/api/accounts/{self.ana.id}/follow/').status_code, 200)


class OwnershipTests(PermissionsTestCase):
    def test_only_the_owner_can_edit_or_delete(self):
        bible = BibleVersion.objects.create(name='Biblia', abbreviation='B', owner=self.ana)
        verse = Verse.objects.create(bible_version=bible, book='Juan', chapter=1, verse_number=1, text='t')
        items = {
            'posts': (Post.objects.create(user=self.ana, content='c'), {'content': 'n'}),
            'comments': (Comment.objects.create(user=self.ana, content='c'), {'content': 'n'}),
            'blogs': (Blog.objects.create(user=self.ana, title='t', content='c'), {'title': 'n'}),
            'devotionals': (Devotional.objects.create(user=self.ana, title='t', content='c'), {'title': 'n'}),
            'prayers': (PrayerRequest.objects.create(user=self.ana, title='t', description='d'), {'title': 'n'}),
            'materials': (StudyMaterial.objects.create(user=self.ana, title='t'), {'title': 'n'}),
            'documents': (self.create_document(is_public=True), {'name': 'n'}),
            'verses': (verse, {'text': 'n'}),
            'bible/versions': (bible, {'name': 'n'}),
        }
        for path, (item, change) in items.items():
            url = f'/api/{path}/{item.pk}/'
            with self.subTest(path=path):
                self.assertEqual(self.as_anonymous.delete(url).status_code, 401)
                self.assertEqual(self.as_beto.patch(url, change, format='json').status_code, 403)
                self.assertEqual(self.as_beto.delete(url).status_code, 403)
                self.assertEqual(self.as_ana.patch(url, change, format='json').status_code, 200)
                self.assertEqual(self.as_ana.delete(url).status_code, 204)

    def test_collaborators_cannot_delete_the_document(self):
        document = self.create_document()
        document.collaborators.add(self.beto)
        self.assertEqual(self.as_beto.delete(f'/api/documents/{document.id}/').status_code, 403)

    def test_verses_cannot_be_added_to_someone_elses_bible(self):
        bible = BibleVersion.objects.create(name='Biblia', abbreviation='B', owner=self.ana)
        data = {'bible_version': str(bible.id), 'book': 'Juan', 'chapter': 1, 'verse_number': 1, 'text': 't'}
        self.assertEqual(self.as_beto.post('/api/verses/', data).status_code, 400)
        self.assertEqual(self.as_ana.post('/api/verses/', data).status_code, 201)

    def test_other_users_can_still_like_and_pray(self):
        post = Post.objects.create(user=self.ana, content='c')
        prayer = PrayerRequest.objects.create(user=self.ana, title='t', description='d')
        self.assertEqual(self.as_beto.post(f'/api/posts/{post.id}/like/').status_code, 200)
        self.assertEqual(self.as_beto.post(f'/api/prayers/{prayer.id}/pray/').status_code, 200)

    def test_likes_cannot_be_forged(self):
        response = self.as_ana.post('/api/posts/', {'content': 'c', 'likes': [self.beto.id]}, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['likes_count'], 0)


class BibleHighlightTests(PermissionsTestCase):
    def test_each_person_has_their_own(self):
        url = '/api/bible-highlights/'
        data = {
            'bible_id': 'biblia-1', 'chapter_id': 'GEN.1', 'reference': 'Génesis 1', 'text': 'En el principio',
            'color': 'purple', 'category': 'guidance', 'start_offset': 4, 'end_offset': 19,
        }
        response = self.as_ana.post(url, data, format='json')
        self.assertEqual(response.status_code, 201)
        self.assertEqual(self.as_ana.post(url, {**data, 'end_offset': 4}, format='json').status_code, 400)
        self.assertEqual(self.as_anonymous.post(url, data, format='json').status_code, 401)
        self.assertEqual([item['text'] for item in self.as_ana.get(url).data], ['En el principio'])
        self.assertEqual(self.as_beto.get(url).data, [])
        item_url = f"{url}{response.data['id']}/"
        self.assertEqual(self.as_beto.delete(item_url).status_code, 404)
        self.assertEqual(self.as_ana.delete(item_url).status_code, 204)


class BibleSharingTests(PermissionsTestCase):
    url = '/api/bible-highlights/'
    chapter = {'bible_id': 'biblia-1', 'chapter_id': 'JHN.3'}

    def setUp(self):
        super().setUp()
        self.caro = self.create_user('caro')
        self.as_caro = self.client_for(self.caro)
        self.group = ReadingGroup.objects.create(name='Club', owner=self.ana)
        self.group.members.add(self.ana, self.beto)

    def highlight(self, client, **kwargs):
        data = {
            **self.chapter, 'reference': 'Juan 3:16', 'text': 'De tal manera amó Dios', 'color': 'yellow',
            'category': 'promise', 'start_offset': 0, 'end_offset': 22, **kwargs,
        }
        return client.post(self.url, data, format='json')

    def chapter_texts(self, client):
        return [item['text'] for item in client.get(self.url, self.chapter).data]

    def test_sharing_with_a_group(self):
        shared = self.highlight(self.as_ana, visibility='group', group=str(self.group.id), text='Compartido').data
        self.highlight(self.as_ana, text='Mío')
        self.assertEqual(self.highlight(self.as_caro, visibility='group', group=str(self.group.id)).status_code, 400)
        self.assertEqual(self.chapter_texts(self.as_beto), ['Compartido'])
        self.assertEqual(self.chapter_texts(self.as_caro), [])
        self.assertEqual(sorted(self.chapter_texts(self.as_ana)), ['Compartido', 'Mío'])
        # Without a chapter, each one sees only theirs
        self.assertEqual(self.as_beto.get(self.url).data, [])

        item = f"{self.url}{shared['id']}/"
        self.assertEqual(self.as_beto.patch(item, {'visibility': 'everyone'}, format='json').status_code, 404)
        self.assertEqual(self.as_beto.delete(item).status_code, 404)
        note = self.as_beto.post(f'{item}add_comment/', {'text': 'Amén'}, format='json')
        self.assertEqual(note.status_code, 201)
        self.assertEqual(self.as_caro.post(f'{item}add_comment/', {'text': 'Hola'}, format='json').status_code, 404)
        self.assertEqual(self.as_beto.get(self.url, self.chapter).data[0]['comments'][0]['user_name'], 'beto')
        self.assertEqual([event['type'] for event in self.as_beto.get('/api/activity/').data], ['bible_highlight'])

        notifications = self.as_ana.get('/api/notifications/').data
        self.assertEqual([(item['type'], item['user']['username'], item['text']) for item in notifications], [('bible_note', 'beto', 'Amén')])
        self.assertEqual(self.as_beto.get('/api/notifications/').data, [])
        self.as_caro.post('/api/friends/', {'username': 'ana'}, format='json')
        self.assertEqual(self.as_ana.get('/api/notifications/').data[0]['type'], 'friend_request')

        comment_url = f"/api/bible-highlight-comments/{note.data['id']}/"
        self.assertEqual(self.as_ana.delete(comment_url).status_code, 404)
        self.assertEqual(self.as_beto.delete(comment_url).status_code, 204)

        # Its text and place can't be changed, only who sees it
        response = self.as_ana.patch(item, {'visibility': 'private', 'text': 'Otro'}, format='json')
        self.assertEqual((response.data['visibility'], response.data['text']), ('private', 'Compartido'))
        self.assertEqual(self.chapter_texts(self.as_beto), [])

    def test_everyone_and_voice_notes(self):
        shared = self.highlight(self.as_ana, visibility='everyone').data
        self.assertEqual(len(self.chapter_texts(self.as_caro)), 1)
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            audio = SimpleUploadedFile('nota.webm', b'voice', content_type='audio/webm')
            response = self.as_caro.post(f"{self.url}{shared['id']}/add_comment/", {'audio': audio}, format='multipart')
            self.assertEqual(response.status_code, 201)
            self.assertEqual(b''.join(self.as_anonymous.get(response.data['audio_url']).streaming_content), b'voice')


class BibleApiProxyTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        bible = {**settings.CACHES['bible'], 'LOCATION': folder.name}
        with_folder = override_settings(CACHES={**settings.CACHES, 'bible': bible}, BIBLE_API_KEY='clave')
        with_folder.enable()
        self.addCleanup(with_folder.disable)

    def test_how_long_answers_are_kept(self):
        answer = mock.MagicMock()
        answer.__enter__.return_value.read.return_value = b'{"data": []}'
        with mock.patch('api.bible_proxy.urllib.request.urlopen', return_value=answer):
            with mock.patch.object(caches['bible'], 'set') as keep:
                for path in ('bibles', 'bibles/abc-01/search', 'bibles/abc-01/chapters/JHN.3'):
                    self.assertEqual(self.as_anonymous.get(f'/api/bible-api/{path}').status_code, 200)
                self.assertEqual([call.args[2] / 3600 for call in keep.call_args_list], [6, 24, 28 * 24])
                keep.side_effect = OSError
                self.assertEqual(self.as_anonymous.get('/api/bible-api/bibles').status_code, 200)

    def test_only_the_reads_the_app_needs(self):
        answer = mock.MagicMock()
        answer.__enter__.return_value.read.return_value = b'{"data": []}'
        with mock.patch('api.bible_proxy.urllib.request.urlopen', return_value=answer) as urlopen:
            response = self.as_anonymous.get('/api/bible-api/bibles/abc-01/chapters/JHN.3', {'content-type': 'html', 'secret': 'x'})
            self.assertEqual(response.status_code, 200)
            outside = urlopen.call_args[0][0]
            self.assertEqual(outside.full_url, 'https://rest.api.bible/v1/bibles/abc-01/chapters/JHN.3?content-type=html')
            self.assertEqual(outside.get_header('Api-key'), 'clave')
            # The second time comes from the cache
            self.as_anonymous.get('/api/bible-api/bibles/abc-01/chapters/JHN.3', {'content-type': 'html'})
            self.assertEqual(urlopen.call_count, 1)
        self.assertEqual(self.as_anonymous.get('/api/bible-api/bibles/abc-01/audio').status_code, 404)
        self.assertEqual(self.as_anonymous.post('/api/bible-api/bibles').status_code, 405)


class BibleChapterReadTests(PermissionsTestCase):
    def test_marking_and_unmarking(self):
        url = '/api/bible-chapters/'
        self.assertEqual(self.as_anonymous.get(url).status_code, 401)
        for _ in range(2):  # Marking it again changes nothing
            self.assertEqual(self.as_ana.put(f'{url}1CO.13/').status_code, 200)
        self.assertEqual(list(self.as_ana.get(url).data), ['1CO.13'])
        self.assertEqual(list(self.as_beto.get(url).data), [])
        self.as_beto.delete(f'{url}1CO.13/')
        self.assertEqual(list(self.as_ana.get(url).data), ['1CO.13'])
        self.assertEqual(self.as_ana.delete(f'{url}1CO.13/').status_code, 204)
        self.assertEqual(list(self.as_ana.get(url).data), [])


class SocialTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.caro = self.create_user('caro')
        self.as_caro = self.client_for(self.caro)
        self.today = timezone.now().date()

    def test_friend_requests(self):
        request = self.as_ana.post('/api/friends/', {'username': 'beto'}, format='json')
        self.assertEqual(request.status_code, 201)
        self.assertEqual(self.as_beto.get('/api/friends/').data['received'][0]['user']['username'], 'ana')
        self.assertEqual(self.as_ana.post(f"/api/friends/{request.data['id']}/accept/").status_code, 404)
        self.assertEqual(self.as_caro.delete(f"/api/friends/{request.data['id']}/").status_code, 404)
        self.as_beto.post(f"/api/friends/{request.data['id']}/accept/")
        self.assertEqual(self.as_ana.get('/api/friends/').data['friends'][0]['user']['username'], 'beto')
        self.assertNotContains(self.as_ana.get('/api/accounts/', {'search': 'ca'}), '@example.test')
        self.assertEqual([user['username'] for user in self.as_ana.get('/api/accounts/', {'search': 'ca'}).data], ['caro'])
        # Asking someone who had already asked you makes you friends
        self.as_caro.post('/api/friends/', {'username': 'ana'}, format='json')
        self.as_ana.post('/api/friends/', {'username': 'caro'}, format='json')
        self.assertEqual(len(self.as_ana.get('/api/friends/').data['friends']), 2)

    def test_devotional_day_and_nudges(self):
        url = '/api/devotional-day/'
        self.as_ana.post('/api/friends/', {'username': 'beto'}, format='json')
        # Only friends, once they accept, can remind each other
        self.assertEqual(self.as_ana.post(f'{url}nudge/', {'today': self.today, 'user': self.beto.id}).status_code, 404)
        friendship = self.as_beto.get('/api/friends/').data['received'][0]['id']
        self.as_beto.post(f'/api/friends/{friendship}/accept/')
        self.as_ana.post(f'{url}nudge/', {'today': self.today, 'user': self.beto.id})
        summary = self.as_beto.get(url, {'today': self.today}).data
        self.assertEqual((summary['done'], summary['nudged_by']), (False, ['ana']))
        self.as_beto.post(url, {'today': self.today}, format='json')
        people = self.as_ana.get(url, {'today': self.today}).data['people']
        self.assertEqual([(item['user']['username'], item['done'], item['nudged']) for item in people], [('beto', True, True)])
        self.assertEqual(self.as_caro.get(url, {'today': self.today}).data['people'], [])
        activity = self.as_ana.get('/api/activity/').data
        self.assertEqual([event['type'] for event in activity], ['devotional_day'])
        self.assertEqual(self.as_caro.get('/api/activity/').data, [])

    def test_reading_nudges(self):
        url = '/api/devotional-day/'
        nudge = {'today': self.today, 'user': self.beto.id, 'kind': 'reading'}
        self.assertEqual(self.as_ana.post(f'{url}nudge/', nudge).status_code, 404)
        Friendship.objects.create(from_user=self.ana, to_user=self.beto, accepted=True)
        self.assertEqual(self.as_ana.post(f'{url}nudge/', {**nudge, 'kind': 'otro'}).status_code, 400)
        # One of each kind a day, apart from each other
        for _ in range(2):
            self.assertEqual(self.as_ana.post(f'{url}nudge/', nudge).status_code, 200)
        summary = self.as_beto.get(url, {'today': self.today}).data
        self.assertEqual((summary['nudged_by'], summary['read_nudged_by']), ([], ['ana']))
        self.as_ana.post(f'{url}nudge/', {'today': self.today, 'user': self.beto.id})
        notices = self.as_beto.get('/api/notifications/').data
        self.assertCountEqual([item['kind'] for item in notices if item['type'] == 'nudge'], ['reading', 'devotional'])

        beto = lambda: self.as_ana.get(url, {'today': self.today}).data['people'][0]
        self.as_beto.post('/api/reading-time/', {'today': self.today, 'seconds': 30}, format='json')
        self.assertEqual((beto()['read'], beto()['read_nudged']), (False, True))
        self.as_beto.post('/api/reading-time/', {'today': self.today, 'seconds': 30}, format='json')
        self.assertEqual((beto()['read'], beto()['done']), (True, False))

    def test_voice_notes(self):
        document = self.create_document()
        self.create_highlight(document)
        url = '/api/book-highlights/h1/add_comment/'
        self.assertEqual(self.as_ana.post(url, {}, format='multipart').status_code, 400)
        not_audio = SimpleUploadedFile('nota.webm', b'x', content_type='text/plain')
        self.assertEqual(self.as_ana.post(url, {'audio': not_audio}, format='multipart').status_code, 400)
        with tempfile.TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            audio = SimpleUploadedFile('nota.webm', b'voice', content_type='audio/webm')
            response = self.as_ana.post(url, {'audio': audio}, format='multipart')
            self.assertEqual(response.status_code, 201)
            link = response.data['audio_url']
            self.assertEqual(b''.join(self.as_anonymous.get(link).streaming_content), b'voice')
            self.assertEqual(self.as_anonymous.get(link.replace(link.split('/')[-2], 'falsa')).status_code, 403)


class MeetingTests(PermissionsTestCase):
    """Ana leads the group. Beto and Caro are in it. Dani is not."""
    def setUp(self):
        super().setUp()
        self.caro, self.dani = self.create_user('caro'), self.create_user('dani')
        self.as_caro, self.as_dani = self.client_for(self.caro), self.client_for(self.dani)
        self.group = ReadingGroup.objects.create(name='Juntas', owner=self.ana)
        self.group.members.add(self.ana, self.beto, self.caro)

    def data(self, **kwargs):
        return {
            'group': str(self.group.pk), 'starts_at': (timezone.now() + timedelta(days=7)).isoformat(), 'place': 'Casa de Ana',
            'reading': 'Juan 3', 'questions': [{'text': 'Una'}, {'text': 'Dos'}], **kwargs,
        }

    def create(self, client=None, **kwargs):
        return (client or self.as_ana).post('/api/meetings/', self.data(**kwargs), format='json')

    def answer(self, client, meeting, text, number=0, **kwargs):
        return client.put(f"/api/meetings/{meeting['id']}/answer/", {
            'question': meeting['questions'][number]['id'], 'text': text, **kwargs,
        }, format='json')

    def answers(self, client, number=0):
        return [item['text'] for item in client.get('/api/meetings/').data[0]['questions'][number]['answers']]

    def test_who_leads_manages_it_and_members_see_it(self):
        response = self.create()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual([question['text'] for question in response.data['questions']], ['Una', 'Dos'])
        url = f"/api/meetings/{response.data['id']}/"
        self.assertEqual(self.create(self.as_beto).status_code, 400)
        for client, code in ((self.as_beto, 403), (self.as_dani, 404), (self.as_anonymous, 401)):
            self.assertEqual(client.patch(url, {'place': 'x'}, format='json').status_code, code)
            self.assertEqual(client.delete(url).status_code, code)
        self.assertEqual(len(self.as_beto.get(f'/api/meetings/?group={self.group.pk}').data), 1)
        self.assertEqual(self.as_dani.get(f'/api/meetings/?group={self.group.pk}').data, [])
        other = ReadingGroup.objects.create(name='Otro', owner=self.ana)
        self.assertEqual(self.as_ana.patch(url, {'group': str(other.pk)}, format='json').status_code, 400)
        self.assertEqual(self.as_ana.delete(url).status_code, 204)

    def test_answers_are_for_who_leads_unless_shared(self):
        meeting = self.create().data
        self.assertEqual(self.answer(self.as_beto, meeting, 'De Beto').status_code, 200)
        self.answer(self.as_caro, meeting, 'De Caro', is_shared=True)
        self.assertEqual(self.answer(self.as_dani, meeting, 'x').status_code, 404)
        self.assertEqual(self.answers(self.as_ana), ['De Beto', 'De Caro'])
        self.assertEqual(self.answers(self.as_beto), ['De Beto', 'De Caro'])
        self.assertEqual(self.answers(self.as_caro), ['De Caro'])
        self.answer(self.as_beto, meeting, 'Cambiada')
        self.answer(self.as_caro, meeting, ' ')
        self.assertEqual(self.answers(self.as_ana), ['Cambiada'])
        self.group.remove_member(self.beto)
        self.assertEqual(self.answers(self.as_ana), [])

    def test_the_questions_that_stay_keep_their_answers(self):
        meeting = self.create().data
        first, second = meeting['questions']
        self.answer(self.as_beto, meeting, 'A la uno')
        self.answer(self.as_beto, meeting, 'A la dos', number=1)
        url = f"/api/meetings/{meeting['id']}/"
        response = self.as_ana.patch(url, {'questions': [{'text': 'Nueva'}, {'id': second['id'], 'text': 'Dos bis'}]}, format='json')
        self.assertEqual(
            [(item['text'], [answer['text'] for answer in item['answers']]) for item in response.data['questions']],
            [('Nueva', []), ('Dos bis', ['A la dos'])],
        )
        for questions in ([{'id': first['id'], 'text': 'x'}], [{'id': second['id'], 'text': 'x'}] * 2, [{'text': 'x'}] * 11):
            self.assertEqual(self.as_ana.patch(url, {'questions': questions}, format='json').status_code, 400)
        self.assertEqual(self.create(questions=[{'id': second['id'], 'text': 'x'}]).status_code, 400)

    def test_members_hear_of_it_and_are_reminded_the_day_before(self):
        news = lambda client: [
            item['type'] for item in client.get('/api/notifications/').data if item['type'].startswith('meeting')
        ]
        url = f"/api/meetings/{self.create().data['id']}/"
        self.assertEqual((news(self.as_beto), news(self.as_ana), news(self.as_dani)), (['meeting'], [], []))
        Meeting.objects.update(starts_at=timezone.now() + timedelta(hours=5), announced_at=timezone.now() - timedelta(days=3))
        self.assertEqual(news(self.as_beto), ['meeting_soon', 'meeting'])
        # Changing what to read is not news, changing the place is
        before = Meeting.objects.get().announced_at
        self.as_ana.patch(url, {'reading': 'Juan 4'}, format='json')
        self.assertEqual(Meeting.objects.get().announced_at, before)
        self.as_ana.patch(url, {'place': 'Otra casa'}, format='json')
        self.assertGreater(Meeting.objects.get().announced_at, before)
        Meeting.objects.update(starts_at=timezone.now() - timedelta(hours=1))
        self.assertEqual(news(self.as_beto), [])

    def test_the_list_does_not_ask_the_database_for_each_answer(self):
        def count():
            with CaptureQueriesContext(connection) as queries:
                self.as_ana.get('/api/meetings/')
            return len(queries)
        self.answer(self.as_beto, self.create().data, 'a')
        one = count()
        for _ in range(3):
            meeting = self.create().data
            self.answer(self.as_beto, meeting, 'a')
            self.answer(self.as_caro, meeting, 'b', number=1)
        self.assertEqual(count(), one)


class BiblePlanTests(PermissionsTestCase):
    """Ana leads the group. Beto is in it. Caro is not."""
    url = '/api/bible-plans/'

    def setUp(self):
        super().setUp()
        self.as_caro = self.client_for(self.create_user('caro'))
        self.group = ReadingGroup.objects.create(name='Juntas', owner=self.ana)
        self.group.members.add(self.ana, self.beto)

    def create(self, client=None, **kwargs):
        today = timezone.now().date()
        return (client or self.as_ana).post(self.url, {
            'group': str(self.group.pk), 'books': ['MAT', 'JHN'],
            'start_date': str(today), 'end_date': str(today + timedelta(days=29)), **kwargs,
        }, format='json')

    def mark(self, client, chapter):
        return client.put(f'/api/bible-chapters/{chapter}/')

    def unmark(self, client, chapter):
        return client.delete(f'/api/bible-chapters/{chapter}/')

    def test_who_leads_manages_it_and_members_see_it(self):
        self.assertEqual(self.create(self.as_beto).status_code, 400)
        self.assertEqual(self.create(self.as_caro).status_code, 400)
        response = self.create()
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(self.create().status_code, 400)  # One for each group
        url = f"{self.url}{response.data['id']}/"
        for client, code in ((self.as_beto, 403), (self.as_caro, 404), (self.as_anonymous, 401)):
            self.assertEqual(client.patch(url, {'books': ['MRK']}, format='json').status_code, code)
            self.assertEqual(client.delete(url).status_code, code)
        self.assertEqual(len(self.as_beto.get(self.url).data), 1)
        self.assertEqual(self.as_caro.get(self.url).data, [])
        other = ReadingGroup.objects.create(name='Otro', owner=self.ana)
        self.assertEqual(self.as_ana.patch(url, {'group': str(other.pk)}, format='json').status_code, 400)
        self.assertEqual(self.as_ana.delete(url).status_code, 204)

    def test_books_and_dates_are_checked(self):
        today = timezone.now().date()
        for wrong in (
            {'books': []}, {'books': ['XXX']}, {'books': ['MAT', 'MAT']}, {'end_date': str(today - timedelta(days=1))},
            {'end_date': str(today + timedelta(days=400))},
        ):
            self.assertEqual(self.create(**wrong).status_code, 400, wrong)
        plan = self.create().data
        response = self.as_ana.patch(f"{self.url}{plan['id']}/", {'end_date': str(today - timedelta(days=5))}, format='json')
        self.assertEqual(response.status_code, 400)

    def test_marked_chapters_count_for_each_member(self):
        self.mark(self.as_beto, 'MAT.1')  # Before the plan: it doesn't count
        self.create()
        self.assertEqual(self.as_beto.get(self.url).data[0]['read'], [])
        for chapter in ('MAT.1', 'MAT.1', 'JHN.21', 'JHN.22', 'MRK.1', 'MAT.intro'):
            self.assertEqual(self.mark(self.as_beto, chapter).status_code, 200)
        self.mark(self.as_ana, 'MAT.2')
        self.mark(self.as_caro, 'MAT.3')
        plan = self.as_beto.get(self.url).data[0]
        self.assertCountEqual(plan['read'], ['MAT.1', 'JHN.21'])
        self.assertCountEqual(plan['progress'], [{'user': self.ana.pk, 'count': 1}, {'user': self.beto.pk, 'count': 2}])
        self.group.remove_member(self.beto)
        self.assertEqual(self.as_ana.get(self.url).data[0]['progress'], [{'user': self.ana.pk, 'count': 1}])

    def test_taking_back_keeps_what_was_read_before_the_plan(self):
        self.mark(self.as_beto, 'MAT.1')
        self.create()
        for chapter in ('MAT.1', 'MAT.2'):
            self.mark(self.as_beto, chapter)
            self.assertEqual(self.unmark(self.as_beto, chapter).status_code, 204)
        self.assertEqual(self.as_beto.get(self.url).data[0]['read'], [])
        self.assertEqual(list(self.as_beto.get('/api/bible-chapters/').data), ['MAT.1'])

    def test_changing_the_books_keeps_what_still_counts(self):
        plan = self.create().data
        self.mark(self.as_beto, 'MAT.1')
        self.mark(self.as_beto, 'JHN.1')
        self.as_ana.patch(f"{self.url}{plan['id']}/", {'books': ['JHN', 'ACT']}, format='json')
        self.assertEqual(self.as_beto.get(self.url).data[0]['read'], ['JHN.1'])


class PrayerAudienceTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.caro, self.dani = self.create_user('caro'), self.create_user('dani')
        self.as_caro, self.as_dani = self.client_for(self.caro), self.client_for(self.dani)
        Friendship.objects.create(from_user=self.beto, to_user=self.ana, accepted=True)
        self.group = ReadingGroup.objects.create(name='Juntas', owner=self.ana)
        self.group.members.add(self.ana, self.caro)

    def ask(self, visibility, client=None, **data):
        return (client or self.as_ana).post('/api/prayers/', {'title': visibility, 'visibility': visibility, **data}, format='json')

    def seen(self, client):
        return {prayer['title'] for prayer in client.get('/api/prayers/').data}

    def test_each_request_reaches_only_who_was_chosen(self):
        ids = {name: self.ask(name).data['id'] for name in ('everyone', 'friends', 'private')}
        response = self.ask('group', group=str(self.group.pk))
        self.assertEqual((response.status_code, response.data['group_name']), (201, 'Juntas'))
        ids['group'] = response.data['id']
        everyone = {'everyone'}
        for client, titles in (
            (self.as_ana, set(ids)), (self.as_beto, everyone | {'friends'}), (self.as_caro, everyone | {'group'}),
            (self.as_dani, everyone), (self.as_anonymous, everyone),
        ):
            self.assertEqual(self.seen(client), titles)
            for name, pk in ids.items():
                self.assertEqual(client.get(f'/api/prayers/{pk}/').status_code, 200 if name in titles else 404)
        self.assertEqual(self.as_dani.post(f"/api/prayers/{ids['group']}/pray/").status_code, 404)
        self.assertEqual(self.as_caro.post(f"/api/prayers/{ids['group']}/pray/").status_code, 200)
        # Nor in what their people see that they did
        activity = lambda client: {event['text'] for event in client.get('/api/activity/').data if event['type'] == 'prayer'}
        self.assertEqual(activity(self.as_beto), everyone | {'friends'})
        self.assertEqual(activity(self.as_caro), everyone | {'group'})

    def test_only_for_the_groups_they_are_in(self):
        self.assertEqual(self.ask('group').status_code, 400)
        self.assertEqual(self.ask('group', client=self.as_beto, group=str(self.group.pk)).status_code, 400)
        # Without choosing the group, it isn't kept
        self.assertIsNone(self.ask('friends', group=str(self.group.pk)).data['group'])

    def test_leaving_or_deleting_the_group(self):
        self.ask('group', client=self.as_caro, group=str(self.group.pk))
        self.assertEqual(self.seen(self.as_ana), {'group'})
        self.group.remove_member(self.caro)
        self.assertEqual((self.seen(self.as_ana), self.seen(self.as_caro)), (set(), {'group'}))
        self.group.delete()
        self.assertEqual((self.seen(self.as_ana), self.seen(self.as_caro)), (set(), {'group'}))

    def test_the_audience_can_change(self):
        url = f"/api/prayers/{self.ask('everyone').data['id']}/"
        self.assertEqual(self.as_beto.patch(url, {'visibility': 'private'}, format='json').status_code, 403)
        response = self.as_ana.patch(url, {'visibility': 'group', 'group': str(self.group.pk)}, format='json')
        self.assertEqual(response.data['group'], self.group.pk)
        self.assertEqual((self.seen(self.as_dani), self.seen(self.as_caro)), (set(), {'everyone'}))
        self.assertEqual(self.as_ana.patch(url, {'is_answered': True}, format='json').data['visibility'], 'group')
        self.assertIsNone(self.as_ana.patch(url, {'visibility': 'private'}, format='json').data['group'])

    def test_who_prayed_hears_of_the_answer(self):
        url = f"/api/prayers/{self.ask('friends').data['id']}/"
        self.assertNotIn('prayed_by', self.as_ana.get(url).data)
        self.as_beto.post(f'{url}pray/')
        self.as_ana.post(f'{url}pray/')
        news = lambda client: [item['text'] for item in client.get('/api/notifications/').data if item['type'] == 'prayer_answered']
        self.assertEqual(news(self.as_beto), [])
        self.as_ana.patch(url, {'is_answered': True}, format='json')
        self.assertEqual((news(self.as_beto), news(self.as_ana), news(self.as_caro)), (['friends'], [], []))
        self.as_ana.patch(url, {'visibility': 'private'}, format='json')
        self.assertEqual(news(self.as_beto), [])


class PrayerRequestTests(PermissionsTestCase):
    def test_description_is_optional(self):
        response = self.as_ana.post('/api/prayers/', {'title': 'Por trabajo', 'description': ''}, format='json')
        self.assertEqual(response.status_code, 201)

    def test_only_the_author_marks_it_as_answered(self):
        url = f"/api/prayers/{PrayerRequest.objects.create(user=self.ana, title='t', description='').id}/"
        self.assertEqual(self.as_beto.patch(url, {'is_answered': True}, format='json').status_code, 403)
        self.assertIsNotNone(self.as_ana.patch(url, {'is_answered': True}, format='json').data['answered_at'])
        self.assertIsNone(self.as_ana.patch(url, {'is_answered': False}, format='json').data['answered_at'])

    def test_each_reader_knows_if_they_prayed(self):
        url = f"/api/prayers/{PrayerRequest.objects.create(user=self.ana, title='t', description='').id}/"
        self.as_beto.post(f'{url}pray/')
        self.assertTrue(self.as_beto.get(url).data['has_prayed'])
        self.assertFalse(self.as_ana.get(url).data['has_prayed'])
        self.assertFalse(self.as_anonymous.get(url).data['has_prayed'])


class AmenTests(PermissionsTestCase):
    def test_saying_amen_and_taking_it_back(self):
        for path, model in (('devotionals', Devotional), ('blogs', Blog)):
            with self.subTest(path=path):
                url = f"/api/{path}/{model.objects.create(user=self.ana, title='t', content='c').id}/"
                self.assertEqual(self.as_anonymous.post(f'{url}amen/').status_code, 401)
                self.as_beto.post(f'{url}amen/')
                data = self.as_beto.post(f'{url}amen/').data
                self.assertEqual((data['amen_count'], data['has_amen']), (1, True))
                data = self.as_ana.get(url).data
                self.assertEqual((data['amen_count'], data['has_amen']), (1, False))
                self.assertNotIn('amen_by', data)
                data = self.as_beto.delete(f'{url}amen/').data
                self.assertEqual((data['amen_count'], data['has_amen']), (0, False))


class WritingCommentTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.urls = [
            f"/api/{path}/{model.objects.create(user=self.ana, title='t', content='c').id}/"
            for path, model in (('devotionals', Devotional), ('blogs', Blog))
        ]

    def comment(self, client, url, text='hola'):
        return client.post(f'{url}comments/', {'content': text}, format='json')

    def test_everyone_reads_and_members_comment(self):
        for url in self.urls:
            with self.subTest(url=url):
                self.assertEqual(self.comment(self.as_anonymous, url).status_code, 401)
                self.assertEqual(self.comment(self.as_beto, url, '  ').status_code, 400)
                self.assertEqual(self.comment(self.as_beto, url, 'x' * 2001).status_code, 400)
                self.assertEqual(self.comment(self.as_beto, url).status_code, 201)
                response = self.as_anonymous.get(f'{url}comments/')
                self.assertEqual([item['user']['username'] for item in response.data], ['beto'])
                self.assertNotContains(response, '@example.test')
                self.assertEqual(self.as_ana.get(url).data['comment_count'], 1)

    def test_its_author_and_the_author_of_the_text_can_delete_it(self):
        caro = User.objects.create_user(username='caro', email='caro@example.test', password='test-pass')
        as_caro = APIClient()
        as_caro.force_authenticate(caro)
        for url in self.urls:
            for client in (self.as_beto, self.as_ana):
                with self.subTest(url=url):
                    item = f"/api/comments/{self.comment(self.as_beto, url).data['id']}/"
                    self.assertEqual(as_caro.delete(item).status_code, 403)
                    self.assertEqual(self.as_ana.patch(item, {'content': 'n'}, format='json').status_code, 403)
                    self.assertEqual(client.delete(item).status_code, 204)

    def test_tells_the_author_and_who_commented_before(self):
        notices = lambda client: [
            (item['user']['username'], item['is_author'])
            for item in client.get('/api/notifications/').data if item['type'] == 'comment'
        ]
        for url in self.urls:
            self.comment(self.as_beto, url)
        self.assertEqual(notices(self.as_ana), [('beto', True)] * 2)
        self.assertEqual(notices(self.as_beto), [])
        self.comment(self.as_ana, self.urls[0], 'gracias')
        self.assertEqual(notices(self.as_beto), [('ana', False)])
        self.assertEqual(len(notices(self.as_ana)), 2)


class PartnerTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.partner = Partner.objects.create(name='Aliado')
        self.partner.members.add(self.ana)

    def publish(self, client, path='devotionals', partner_id=None):
        data = {'title': 't', 'content': 'c', 'partner_id': partner_id or str(self.partner.id)}
        return client.post(f'/api/{path}/', data, format='json')

    def test_strahan_is_there_from_the_start(self):
        self.assertTrue(Partner.objects.filter(name='Strahan').exists())

    def test_only_its_people_publish_in_its_name(self):
        for path in ('devotionals', 'blogs'):
            with self.subTest(path=path):
                self.assertEqual(self.publish(self.as_beto, path).status_code, 400)
                self.assertEqual(self.publish(self.as_ana, path, 'x').status_code, 400)
                response = self.publish(self.as_ana, path)
                self.assertEqual(response.status_code, 201)
                url = f"/api/{path}/{response.data['id']}/"
                self.assertEqual(self.as_anonymous.get(url).data['partner']['name'], 'Aliado')
                # Editing the text doesn't change whose it is
                self.assertEqual(self.as_ana.put(url, {'title': 'n', 'content': 'c'}).data['partner']['name'], 'Aliado')

    def test_says_who_can_publish_but_not_who_the_others_are(self):
        url = f'/api/partners/{self.partner.id}/'
        self.assertTrue(self.as_ana.get(url).data['can_publish'])
        self.assertFalse(self.as_beto.get(url).data['can_publish'])
        self.assertFalse(self.as_anonymous.get(url).data['can_publish'])
        self.assertNotIn('members', self.as_ana.get(url).data)
        self.assertEqual(self.as_ana.patch(url, {'name': 'n'}).status_code, 405)

    def test_an_inactive_partner_is_hidden(self):
        writing = self.publish(self.as_ana).data
        Partner.objects.update(is_active=False)
        self.assertEqual(self.as_ana.get(f'/api/partners/{self.partner.id}/').status_code, 404)
        self.assertIsNone(self.as_ana.get(f"/api/devotionals/{writing['id']}/").data['partner'])
        self.assertEqual(self.publish(self.as_ana).status_code, 400)


class SeriesTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.series = Series.objects.create(partner=Partner.objects.get(name='Strahan'), title='Plan', is_published=True)
        for number in (2, 1):
            SeriesDay.objects.create(series=self.series, number=number, title=f'Día {number}', content='c')
        self.url = f'/api/series/{self.series.id}/'

    def test_everyone_reads_what_is_published(self):
        self.assertEqual([day['number'] for day in self.as_anonymous.get(self.url).data['days']], [1, 2])
        self.assertEqual(len(self.as_anonymous.get('/api/series/').data), 1)
        Series.objects.create(partner=self.series.partner, title='Sin días', is_published=True)
        self.assertEqual(len(self.as_anonymous.get('/api/series/').data), 1)
        Series.objects.update(is_published=False)
        self.assertEqual(self.as_ana.get('/api/series/').data, [])
        self.assertEqual(self.as_ana.get(self.url).status_code, 404)

    def test_each_reader_has_their_own_progress(self):
        read = f'{self.url}days/1/read/'
        self.assertEqual(self.as_anonymous.post(read).status_code, 401)
        self.assertEqual(self.as_ana.post(f'{self.url}days/9/read/').status_code, 404)
        data = self.as_ana.post(read).data
        self.assertEqual((data['read_count'], [day['is_read'] for day in data['days']]), (1, [True, False]))
        self.assertEqual(self.as_ana.get('/api/series/').data[0]['read_count'], 1)
        self.assertEqual(self.as_beto.get(self.url).data['read_count'], 0)
        self.assertEqual(self.as_ana.delete(read).data['read_count'], 0)

    def test_the_first_plan_of_strahan_is_a_valid_draft(self):
        draft = Series.objects.get(title='Cerca, aunque estemos lejos')
        self.assertFalse(draft.is_published)
        self.assertEqual([day.number for day in draft.days.all()], [1, 2, 3, 4, 5])
        for day in draft.days.all():
            day.full_clean()

    def test_the_passage_must_exist(self):
        day = lambda **passage: SeriesDay(series=self.series, number=3, title='t', content='c', **passage)
        day().full_clean()
        day(book='JHN', chapter=3, verses='16-18').full_clean()
        for wrong in ({'chapter': 3}, {'book': 'JHN'}, {'book': 'JHN', 'chapter': 22}, {'book': 'JHN', 'chapter': 3, 'verses': 'a'}):
            with self.subTest(wrong=wrong), self.assertRaises(ValidationError):
                day(**wrong).full_clean()


class BookHighlightPermissionsTests(PermissionsTestCase):
    def test_creating_needs_login_and_uses_the_real_user(self):
        document = self.create_document(is_public=True)
        self.assertEqual(self.create_highlight(document, self.as_anonymous).status_code, 401)
        response = self.create_highlight(document)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['user_name'], 'ana')
        self.assertEqual(BookHighlight.objects.get().user, self.ana)

    def test_private_document_highlights_are_hidden(self):
        document = self.create_document()
        self.create_highlight(document)
        for client in (self.as_anonymous, self.as_beto):
            self.assertEqual(client.get('/api/book-highlights/').data, [])
            self.assertEqual(client.get('/api/book-highlights/h1/').status_code, 404)
        self.assertEqual(self.create_highlight(document, self.as_beto, 'h2').status_code, 400)

    def test_invited_reader_can_read_highlight_and_comment(self):
        document = self.create_document()
        self.create_highlight(document)
        # Opening the invitation link adds the reader as a collaborator
        self.assertEqual(self.as_beto.get(f'/api/documents/{document.id}/').status_code, 200)
        self.assertEqual(len(self.as_beto.get(f'/api/book-highlights/?document_id={document.id}').data), 1)
        self.assertEqual(self.create_highlight(document, self.as_beto, 'h2').status_code, 201)

        url = '/api/book-highlights/h1/add_comment/'
        comment = {'text': 'amén', 'user_name': 'ana'}
        self.assertEqual(self.as_anonymous.post(url, comment).status_code, 401)
        response = self.as_beto.post(url, comment)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['user_name'], 'beto')
        self.assertEqual(len(self.as_ana.get('/api/book-highlights/h1/comments/').data), 1)

    def test_only_the_author_can_edit_or_delete_a_highlight(self):
        self.create_highlight(self.create_document(is_public=True))
        url = '/api/book-highlights/h1/'
        self.assertEqual(self.as_anonymous.delete(url).status_code, 401)
        self.assertEqual(self.as_beto.patch(url, {'color': 'blue'}).status_code, 403)
        self.assertEqual(self.as_beto.delete(url).status_code, 403)
        self.assertEqual(self.as_ana.patch(url, {'color': 'blue'}).status_code, 200)
        self.assertEqual(self.as_ana.delete(url).status_code, 204)

    def test_only_the_author_can_edit_or_delete_a_comment(self):
        self.create_highlight(self.create_document(is_public=True))
        comment = self.as_beto.post('/api/book-highlights/h1/add_comment/', {'text': 'hola'}).data
        self.assertEqual(comment['user'], self.beto.id)
        url = f"/api/book-highlight-comments/{comment['id']}/"
        self.assertEqual(self.as_anonymous.delete(url).status_code, 401)
        self.assertEqual(self.as_ana.patch(url, {'text': 'x'}).status_code, 403)
        self.assertEqual(self.as_ana.delete(url).status_code, 403)
        self.assertEqual(self.as_beto.patch(url, {'text': 'editado'}).data['text'], 'editado')
        self.assertEqual(self.as_beto.delete(url).status_code, 204)


class ReadingGroupTests(PermissionsTestCase):
    """Ana owns the group and its book. Beto is a member. Caro is not."""
    def setUp(self):
        super().setUp()
        self.caro = self.create_user('caro')
        self.as_caro = self.client_for(self.caro)
        self.group = self.as_ana.post('/api/groups/', {'name': 'Jóvenes'}, format='json').data
        self.url = f"/api/groups/{self.group['id']}/"
        self.invite_url = f"/api/groups/invite/{self.group['invite_code']}/"
        self.book = self.create_document()
        self.add_book(self.as_ana, self.book)
        self.as_beto.post(self.invite_url)

    def add_book(self, client, book):
        return client.post(f'{self.url}add_book/', {'document': str(book.id)}, format='json')

    def share(self, client, highlight_id, visibility, group=None, document=None):
        self.create_highlight(document or self.book, client, highlight_id)
        return client.patch(
            f'/api/book-highlights/{highlight_id}/', {'visibility': visibility, 'group': group}, format='json'
        )

    def seen_by(self, client):
        return {highlight['id'] for highlight in client.get('/api/book-highlights/').data}

    def test_only_members_can_see_the_group(self):
        self.assertEqual(len(self.as_beto.get(self.url).data['members']), 2)
        self.assertNotContains(self.as_beto.get(self.url), '@example.test')
        self.assertEqual(self.as_caro.get('/api/groups/').data, [])
        self.assertEqual(self.as_caro.get(self.url).status_code, 404)
        self.assertEqual(self.as_caro.get(f'{self.url}activity/').status_code, 404)
        self.assertEqual(self.as_anonymous.get('/api/groups/').status_code, 401)

    def test_invitation_shows_the_group_before_joining(self):
        self.assertEqual(self.as_anonymous.get(self.invite_url).status_code, 401)
        invitation = self.as_caro.get(self.invite_url).data
        self.assertEqual((invitation['name'], invitation['member_count'], invitation['is_member']), ('Jóvenes', 2, False))
        self.assertNotIn('books', invitation)
        self.assertTrue(self.as_caro.post(self.invite_url).data['is_member'])
        self.assertEqual(self.as_caro.get(self.url).status_code, 200)
        self.assertEqual(self.as_caro.get('/api/groups/invite/otro/').status_code, 404)

    def test_only_the_owner_manages_the_group(self):
        self.assertEqual(self.as_beto.patch(self.url, {'name': 'x'}).status_code, 403)
        self.assertEqual(self.as_beto.delete(self.url).status_code, 403)
        self.assertEqual(self.as_beto.post(f'{self.url}reset_invite/').status_code, 403)
        self.assertEqual(self.as_beto.post(f'{self.url}remove_member/', {'user': self.ana.id}).status_code, 403)
        self.assertEqual(self.as_ana.patch(self.url, {'name': 'Nuevo'}).data['name'], 'Nuevo')
        self.assertEqual(self.as_ana.post(f'{self.url}leave/').status_code, 400)

    def test_old_invitations_stop_working(self):
        self.as_ana.post(f'{self.url}reset_invite/')
        self.assertEqual(self.as_caro.post(self.invite_url).status_code, 404)

    def test_removed_members_lose_access_and_cannot_come_back(self):
        self.share(self.as_ana, 'h1', 'group', self.group['id'])
        # Reading the book as a member doesn't give access forever
        self.assertEqual(self.as_beto.get(f'/api/documents/{self.book.id}/').status_code, 200)
        self.assertEqual(self.seen_by(self.as_beto), {'h1'})
        self.assertEqual(self.as_ana.post(f'{self.url}remove_member/', {'user': self.beto.id}).status_code, 200)
        self.assertEqual(self.as_beto.get('/api/documents/').data, [])
        self.assertEqual(self.seen_by(self.as_beto), set())
        self.assertEqual(self.as_beto.get(self.url).status_code, 404)
        self.assertEqual(self.as_beto.post(self.invite_url).status_code, 404)

    def test_only_own_or_public_books_can_be_added(self):
        self.as_caro.post(self.invite_url)
        private = Document.objects.create(name='Ajeno', owner=self.ana, file='a.epub', file_type='epub', file_size=1)
        private.collaborators.add(self.beto)
        self.assertEqual(self.add_book(self.as_beto, private).status_code, 404)
        private.is_public = True
        private.save()
        self.assertEqual(self.add_book(self.as_beto, private).status_code, 200)
        pdf = Document.objects.create(name='PDF', owner=self.beto, file='a.pdf', file_type='pdf', file_size=1)
        self.assertEqual(self.add_book(self.as_beto, pdf).status_code, 404)

    def test_books_leave_with_whoever_shared_them(self):
        own = Document.objects.create(name='De Beto', owner=self.beto, file='b.epub', file_type='epub', file_size=1)
        self.add_book(self.as_beto, own)
        remove = f'{self.url}remove_book/'
        self.assertEqual(self.as_beto.post(remove, {'document': str(self.book.id)}).status_code, 403)
        self.assertEqual(self.as_beto.post(f'{self.url}leave/').status_code, 204)
        self.assertEqual([book['name'] for book in self.as_ana.get(self.url).data['books']], ['Libro'])
        self.assertEqual(self.as_ana.post(remove, {'document': str(self.book.id)}).data['books'], [])

    def test_each_visibility_reaches_the_right_people(self):
        self.book.collaborators.add(self.caro)
        self.share(self.as_ana, 'todos', 'everyone')
        self.share(self.as_ana, 'grupo', 'group', self.group['id'])
        self.share(self.as_ana, 'privado', 'private')
        self.assertEqual(self.seen_by(self.as_ana), {'todos', 'grupo', 'privado'})
        self.assertEqual(self.seen_by(self.as_beto), {'todos', 'grupo'})
        self.assertEqual(self.seen_by(self.as_caro), {'todos'})
        url = '/api/book-highlights/grupo/'
        self.assertEqual(self.as_caro.get(url).status_code, 404)
        self.assertEqual(self.as_caro.get(f'{url}comments/').status_code, 404)
        self.assertEqual(self.as_caro.post(f'{url}add_comment/', {'text': 'x'}).status_code, 404)
        # Deleting the group never makes its notes public
        self.as_ana.delete(self.url)
        self.assertEqual(self.seen_by(self.as_caro), {'todos'})

    def test_private_highlights_stay_private_on_public_books(self):
        self.book.is_public = True
        self.book.save()
        self.share(self.as_ana, 'h1', 'private')
        self.share(self.as_ana, 'h2', 'group', self.group['id'])
        self.assertEqual(self.seen_by(self.as_anonymous), set())

    def test_sharing_needs_membership_and_a_book_of_the_group(self):
        self.book.collaborators.add(self.caro)
        self.assertEqual(self.share(self.as_caro, 'h1', 'group', self.group['id']).status_code, 400)
        self.assertEqual(self.share(self.as_ana, 'h2', 'group').status_code, 400)
        other = self.create_document()
        self.assertEqual(self.share(self.as_ana, 'h3', 'group', self.group['id'], other).status_code, 400)

    def test_audience_is_fixed_once_others_comment(self):
        self.share(self.as_ana, 'h1', 'group', self.group['id'])
        url = '/api/book-highlights/h1/'
        self.as_beto.post(f'{url}add_comment/', {'text': 'solo para el grupo'})
        self.assertEqual(self.as_ana.patch(url, {'visibility': 'everyone'}).status_code, 400)
        self.assertEqual(self.as_ana.patch(url, {'color': 'blue'}).status_code, 200)

    def test_activity_only_includes_what_was_shared(self):
        self.share(self.as_ana, 'todos', 'everyone')
        self.share(self.as_ana, 'privado', 'private')
        self.share(self.as_beto, 'grupo', 'group', self.group['id'])
        self.as_beto.post('/api/book-highlights/todos/add_comment/', {'text': 'amén'})
        self.as_beto.post('/api/reading-progress/', {
            'document_id': str(self.book.id), 'current_chapter': 1, 'total_chapters': 2, 'read_percentage': 12,
        }, format='json')
        activity = self.as_ana.get(f'{self.url}activity/').data
        self.assertEqual([highlight['id'] for highlight in activity['highlights']], ['todos', 'grupo'])
        self.assertEqual(activity['highlight_counts'], {self.ana.id: 1, self.beto.id: 1})
        self.assertEqual(
            activity['progress'], [{'user': self.beto.id, 'document': str(self.book.id), 'percentage': 12}]
        )

    def test_people_can_delete_their_comment_after_leaving(self):
        self.share(self.as_ana, 'h1', 'group', self.group['id'])
        comment = self.as_beto.post('/api/book-highlights/h1/add_comment/', {'text': 'hola'}).data
        self.as_beto.post(f'{self.url}leave/')
        self.assertEqual(self.as_beto.delete(f"/api/book-highlight-comments/{comment['id']}/").status_code, 204)


class ReadingTimeTests(PermissionsTestCase):
    url = '/api/reading-time/'

    def setUp(self):
        super().setUp()
        self.today = timezone.now().date()

    def log(self, seconds, today=None):
        return self.as_ana.post(self.url, {'today': today or self.today, 'seconds': seconds}, format='json')

    def add_day(self, days_ago, minutes, goal=10):
        date = self.today - timedelta(days=days_ago)
        ReadingDay.objects.create(user=self.ana, date=date, seconds=minutes * 60, goal_minutes=goal)

    def streak(self):
        return self.as_ana.get(self.url, {'today': self.today}).data['streak']

    def test_stats(self):
        for days_ago in (9, 8, 7, 1):
            self.add_day(days_ago, minutes=10)
        self.add_day(5, minutes=3)
        document = self.create_document()
        self.create_highlight(document)
        for document_id in (str(document.id), 'deleted'):
            ReadingProgress.objects.create(user=self.ana, document_id=document_id, read_percentage=40)
        self.assertEqual(self.as_anonymous.get(f'{self.url}stats/').status_code, 401)
        stats = self.as_ana.get(f'{self.url}stats/', {'today': self.today}).data
        self.assertEqual((stats['streak'], stats['best_streak'], len(stats['days'])), (1, 3, 5))
        self.assertEqual(stats['book_highlights'], 1)
        self.assertEqual(stats['books'], [{'id': str(document.id), 'name': 'Libro', 'progress': 40}])
        self.assertEqual(self.as_beto.get(f'{self.url}stats/', {'today': self.today}).data['best_streak'], 0)

    def test_time_adds_up_until_the_goal(self):
        self.assertEqual(self.as_anonymous.get(self.url).status_code, 401)
        self.assertFalse(self.log(400).data['days'][0]['is_goal_met'])
        summary = self.log(200).data
        self.assertEqual((summary['days'][0]['seconds'], summary['days'][0]['is_goal_met']), (600, True))
        self.assertEqual(summary['streak'], 1)
        self.assertEqual(self.as_beto.get(self.url, {'today': self.today}).data['days'], [])

    def test_today_does_not_break_the_streak_until_it_ends(self):
        self.add_day(1, 10)
        self.add_day(2, 15)
        self.add_day(4, 30)
        self.assertEqual(self.streak(), 2)
        self.add_day(0, 3)
        self.assertEqual(self.streak(), 2)
        self.log(420)
        self.assertEqual(self.streak(), 3)

    def test_a_short_day_breaks_the_streak(self):
        self.add_day(1, 9)
        self.add_day(2, 10)
        self.assertEqual(self.streak(), 0)

    def test_changing_the_goal_keeps_past_days(self):
        self.add_day(1, 10)
        self.add_day(0, 10)
        response = self.as_ana.post(f'{self.url}goal/', {'today': self.today, 'minutes': 30}, format='json')
        self.assertEqual(response.data['goal_minutes'], 30)
        self.assertEqual([day['is_goal_met'] for day in response.data['days']], [False, True])
        self.assertEqual(response.data['streak'], 1)

    def test_wrong_values_are_rejected(self):
        for seconds in (0, -5, 601, 'x', None):
            self.assertEqual(self.log(seconds).status_code, 400)
        self.assertEqual(self.log(60, self.today - timedelta(days=3)).status_code, 400)
        self.assertEqual(self.as_ana.get(self.url).status_code, 400)
        goal = {'today': self.today, 'minutes': 0}
        self.assertEqual(self.as_ana.post(f'{self.url}goal/', goal, format='json').status_code, 400)


class ReadingPlanTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.book = self.create_document()
        self.today = timezone.now().date()
        group = self.as_ana.post('/api/groups/', {'name': 'Grupo'}, format='json').data
        self.group_id, self.group_url = group['id'], f"/api/groups/{group['id']}/"
        self.as_ana.post(f'{self.group_url}add_book/', {'document': str(self.book.id)}, format='json')
        self.as_beto.post(f"/api/groups/invite/{group['invite_code']}/")

    def plan(self, client, days=9, **data):
        return client.post('/api/plans/', {
            'document': str(self.book.id), 'start_date': self.today, 'end_date': self.today + timedelta(days=days), **data,
        }, format='json')

    def test_personal_plans_are_private_and_replace_the_previous_one(self):
        self.assertEqual(self.plan(self.as_ana, start_percentage=20).status_code, 201)
        self.assertEqual(self.plan(self.as_ana, days=4).status_code, 201)
        self.assertEqual(len(self.as_ana.get('/api/plans/').data), 1)
        self.assertEqual(self.as_beto.get('/api/plans/').data, [])
        self.assertEqual(self.as_anonymous.get('/api/plans/').status_code, 401)
        url = f'/api/plans/{ReadingPlan.objects.get().pk}/'
        self.assertEqual(self.as_beto.delete(url).status_code, 404)
        self.assertEqual(self.as_ana.delete(url).status_code, 204)

    def test_group_plans_are_made_by_the_owner_and_seen_by_members(self):
        self.assertEqual(self.plan(self.as_beto, group=self.group_id).status_code, 400)
        self.assertEqual(self.plan(self.as_ana, days=3, group=self.group_id).status_code, 201)
        self.assertEqual(self.plan(self.as_ana, group=self.group_id).status_code, 201)
        self.assertEqual(ReadingPlan.objects.count(), 1)
        self.as_beto.post('/api/reading-progress/', {
            'document_id': str(self.book.id), 'total_chapters': 2, 'read_percentage': 12,
        }, format='json')
        plan = self.as_beto.get('/api/plans/').data[0]
        self.assertEqual((plan['group_name'], plan['document_name'], plan['progress']), ('Grupo', 'Libro', 12))
        self.assertEqual(self.as_beto.delete(f"/api/plans/{plan['id']}/").status_code, 403)
        self.as_beto.post(f'{self.group_url}leave/')
        self.assertEqual(self.as_beto.get('/api/plans/').data, [])

    def test_removing_the_book_removes_its_group_plan(self):
        self.plan(self.as_ana)
        self.plan(self.as_ana, group=self.group_id)
        self.as_ana.post(f'{self.group_url}remove_book/', {'document': str(self.book.id)}, format='json')
        self.assertEqual(ReadingPlan.objects.get().group, None)

    def test_wrong_plans_are_rejected(self):
        self.assertEqual(self.plan(self.as_ana, days=-1).status_code, 400)
        self.assertEqual(self.plan(self.as_ana, days=400).status_code, 400)
        caro = self.client_for(self.create_user('caro'))
        self.assertEqual(self.plan(caro).status_code, 400)


class FilesTestCase(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        self.addCleanup(folder.cleanup)
        settings = override_settings(MEDIA_ROOT=folder.name)
        settings.enable()
        self.addCleanup(settings.disable)

    def upload(self, name='libro.epub', content=b'contenido'):
        response = self.as_ana.post('/api/documents/', {'name': 'Libro', 'file': SimpleUploadedFile(name, content)})
        self.assertEqual(response.status_code, 201, response.data)
        return response.data

    def read(self, url):
        response = self.as_anonymous.get(url)
        self.assertEqual(response.status_code, 200)
        return response, b''.join(response.streaming_content)


class AvatarTests(FilesTestCase):
    url = '/api/accounts/avatar/'

    def photo(self, size=(900, 600), image_format='JPEG', **kwargs):
        output = io.BytesIO()
        Image.new('RGB', size, 'red').save(output, image_format, **kwargs)
        return SimpleUploadedFile('foto.jpg', output.getvalue(), content_type='image/jpeg')

    def send(self, photo):
        return self.as_ana.post(self.url, {'avatar': photo}, format='multipart')

    def test_the_photo_is_drawn_again_without_its_details(self):
        exif = Image.Exif()
        exif[0x010E] = 'mi casa'
        response = self.send(self.photo(exif=exif))
        self.assertEqual(response.status_code, 200, response.data)
        self.assertTrue(response.data['avatar'].startswith('http://testserver/media/avatars/'))
        self.ana.refresh_from_db()
        with Image.open(self.ana.avatar) as image:
            self.assertEqual((image.format, image.size, len(image.getexif())), ('JPEG', (512, 512), 0))

    def test_changing_or_removing_it_deletes_the_file(self):
        storage = User.avatar.field.storage
        self.send(self.photo())
        self.ana.refresh_from_db()
        first = self.ana.avatar.name
        self.send(self.photo(image_format='PNG'))
        self.ana.refresh_from_db()
        second = self.ana.avatar.name
        self.assertEqual((storage.exists(first), storage.exists(second)), (False, True))
        self.assertIsNone(self.as_ana.delete(self.url).data['avatar'])
        self.assertFalse(storage.exists(second))

    def test_only_photos(self):
        self.assertEqual(self.send(SimpleUploadedFile('foto.jpg', b'<svg/>')).status_code, 400)
        self.assertEqual(self.as_ana.post(self.url, {}, format='multipart').status_code, 400)
        self.assertEqual(self.as_anonymous.post(self.url).status_code, 401)
        with mock.patch('api.avatars.MAX_PIXELS', 100):
            self.assertEqual(self.send(self.photo()).status_code, 400)
        # Nor through the rest of the profile, which would keep the file as it is
        self.as_ana.put('/api/accounts/profile/', {'avatar': self.photo()}, format='multipart')
        self.ana.refresh_from_db()
        self.assertFalse(self.ana.avatar)


class BannerTests(AvatarTests):
    """The same rules as the photo, with another shape"""
    url = '/api/accounts/banner/'

    def send(self, photo):
        return self.as_ana.post(self.url, {'banner': photo}, format='multipart')

    def test_the_photo_is_drawn_again_without_its_details(self):
        exif = Image.Exif()
        exif[0x010E] = 'mi casa'
        response = self.send(self.photo(exif=exif))
        self.assertTrue(response.data['banner'].startswith('http://testserver/media/banners/'))
        self.ana.refresh_from_db()
        with Image.open(self.ana.banner) as image:
            self.assertEqual((image.format, image.size, len(image.getexif())), ('JPEG', (1200, 480), 0))

    def test_changing_or_removing_it_deletes_the_file(self):
        storage = User.banner.field.storage
        names = []
        for _ in range(2):
            self.send(self.photo())
            self.ana.refresh_from_db()
            names.append(self.ana.banner.name)
        self.assertEqual([storage.exists(name) for name in names], [False, True])
        self.assertIsNone(self.as_ana.delete(self.url).data['banner'])
        self.assertFalse(storage.exists(names[1]))


class ProfilePageTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.caro = self.create_user('caro')
        self.as_caro = self.client_for(self.caro)
        Friendship.objects.create(from_user=self.ana, to_user=self.beto, accepted=True)
        self.url = f'/api/accounts/{self.ana.pk}/pinned/'

    def pin(self, **data):
        return self.as_ana.put('/api/accounts/pinned/', data, format='json')

    def test_pinned_books_reach_only_who_was_chosen(self):
        first, second = self.create_document(), self.create_document(is_public=True)
        response = self.pin(documents=[str(second.pk), str(first.pk)])
        self.assertEqual(response.data['visibility'], 'friends')
        self.assertEqual([book['id'] for book in response.data['books']], [str(second.pk), str(first.pk)])
        for visibility, seen in (('everyone', (2, 2)), ('friends', (2, 0)), ('private', (0, 0))):
            self.assertEqual(len(self.pin(visibility=visibility).data['books']), 2)
            self.assertEqual(tuple(len(client.get(self.url).data['books']) for client in (self.as_beto, self.as_caro)), seen)
        self.assertEqual(self.as_caro.get(self.url).data, {'books': []})
        self.assertEqual(self.as_anonymous.get(self.url).status_code, 401)

    def test_a_pinned_book_does_not_give_access_to_it(self):
        document = self.create_document()
        self.pin(documents=[str(document.pk)], visibility='everyone')
        book = self.as_caro.get(self.url).data['books'][0]
        self.assertEqual((book['name'], book['id'], book['cover_url']), ('Libro', None, None))

    def test_only_books_they_can_open_and_no_more_than_five(self):
        document = self.create_document()
        self.assertEqual(self.as_beto.put('/api/accounts/pinned/', {'documents': [str(document.pk)]}, format='json').status_code, 400)
        self.assertEqual(self.pin(documents=[str(self.create_document().pk) for _ in range(6)]).status_code, 400)
        self.assertEqual(len(self.pin(documents=[str(document.pk)] * 2).data['books']), 1)
        self.assertEqual(self.pin(documents=[]).data['books'], [])

    def test_posts_reach_only_who_was_chosen(self):
        ids = {
            visibility: self.as_ana.post('/api/posts/', {'content': 'hola', 'visibility': visibility}, format='json').data['id']
            for visibility in ('everyone', 'friends', 'private')
        }
        for client, count in ((self.as_ana, 3), (self.as_beto, 2), (self.as_caro, 1), (self.as_anonymous, 1)):
            self.assertEqual(len(client.get('/api/posts/').data), count)
        for post in ids.values():
            self.as_ana.post('/api/comments/', {'post': post, 'content': 'algo'}, format='json')
        self.assertEqual(len(self.as_caro.get('/api/comments/').data), 1)
        self.assertEqual(self.as_caro.post(f"/api/posts/{ids['friends']}/like/").status_code, 404)
        comment = {'post': ids['friends'], 'content': 'algo'}
        self.assertEqual(self.as_caro.post('/api/comments/', comment, format='json').status_code, 400)
        self.assertEqual(self.as_beto.post('/api/comments/', comment, format='json').status_code, 201)

    def test_the_activity_of_one_person(self):
        for visibility in ('friends', 'private'):
            self.as_ana.post('/api/posts/', {'content': visibility, 'visibility': visibility}, format='json')
        url = f'/api/activity/?user={self.ana.pk}'
        self.assertEqual([event['text'] for event in self.as_ana.get(url).data], ['private', 'friends'])
        self.assertEqual([event['text'] for event in self.as_beto.get(url).data], ['friends'])
        self.assertEqual(self.as_caro.get(url).status_code, 404)
        self.assertEqual(self.as_ana.get('/api/activity/?user=x').status_code, 400)
        self.assertEqual(self.as_ana.get('/api/activity/').data, [])

    def test_the_favorite_author_is_on_the_profile(self):
        self.as_ana.put('/api/accounts/profile/', {'favorite_author': 'C. S. Lewis'}, format='json')
        person = self.as_caro.get(f'/api/accounts/{self.ana.pk}/').data
        self.assertEqual(person['favorite_author'], 'C. S. Lewis')
        self.assertNotIn('email', person)


class FriendReadingTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.today = timezone.now().date()
        self.url = f'/api/accounts/{self.ana.id}/reading/'

    def read(self, client):
        return client.get(self.url, {'today': self.today})

    def befriend(self):
        self.as_ana.post('/api/friends/', {'username': 'beto'}, format='json')
        self.assertEqual(self.read(self.as_beto).status_code, 404)  # Not accepted yet
        self.as_beto.post('/api/friends/', {'username': 'ana'}, format='json')

    def test_only_friends_see_it(self):
        group = ReadingGroup.objects.create(name='Grupo', owner=self.ana)
        group.members.add(self.ana, self.beto)
        self.assertEqual(self.read(self.as_beto).status_code, 404)
        self.assertEqual(self.read(self.as_anonymous).status_code, 401)
        self.befriend()
        ReadingDay.objects.create(user=self.ana, date=self.today, seconds=600, goal_minutes=10)
        self.assertEqual(self.read(self.as_beto).data, {'streak': 1, 'books': []})

    def test_books_do_not_give_access_to_them(self):
        self.befriend()
        private = self.create_document(cover='covers/a.jpg')
        shared = self.create_document(cover='covers/b.jpg', is_public=True)
        unread = self.create_document()
        letter = Document.objects.create(name='Carta', owner=self.ana, file='a.pdf', file_type='pdf', file_size=1)
        for document in (private, shared, letter):
            ReadingProgress.objects.create(user=self.ana, document_id=str(document.pk), read_percentage=40)
        response = self.read(self.as_beto)
        books = {book['id']: book for book in response.data['books']}
        self.assertEqual(set(books), {None, str(shared.pk)})
        self.assertIsNone(books[None]['cover_url'])
        self.assertIn('document-covers', books[str(shared.pk)]['cover_url'])
        self.assertEqual((books[None]['status'], books[None]['percentage']), ('reading', 40))
        for document in (private, unread, letter):
            self.assertNotContains(response, str(document.pk))
        self.assertNotContains(response, 'Carta')


class DocumentFileTests(FilesTestCase):
    def test_the_link_gives_the_file_without_revealing_where_it_is(self):
        document = self.upload()
        self.assertNotIn('/media/', document['file'])
        response, content = self.read(document['file'])
        self.assertEqual(content, b'contenido')
        self.assertIn('no-store', response['Cache-Control'])

    def test_the_reader_can_ask_for_the_text_only(self):
        original = io.BytesIO()
        with zipfile.ZipFile(original, 'w') as book:
            book.writestr('text/one.xhtml', '<p>Hola</p>')
            book.writestr('images/BIG.JPG', b'x' * 5000)
        document = self.upload(content=original.getvalue())
        _, content = self.read(document['file'] + '?content=text')
        with zipfile.ZipFile(io.BytesIO(content)) as book:
            self.assertEqual(book.namelist(), ['text/one.xhtml'])
            self.assertEqual(book.read('text/one.xhtml'), b'<p>Hola</p>')
        self.assertEqual(self.read(document['file'])[1], original.getvalue())
        # A book that is too big once open, or a damaged one, is sent as it is
        with mock.patch('api.epub.MAX_TEXT_BYTES', 5):
            self.assertEqual(self.read(document['file'] + '?content=text')[1], original.getvalue())
        self.assertEqual(self.read(self.upload()['file'] + '?content=text')[1], b'contenido')

    def test_links_expire_and_cannot_be_made_up(self):
        document = self.upload()
        other = self.upload('otro.epub')
        signature = document['file'].rstrip('/').split('/')[-1]
        fake = signature.replace(document['id'], other['id'])
        for value in (fake, document['id'], signature + 'x'):
            self.assertEqual(self.as_anonymous.get(f'/api/document-files/{value}/').status_code, 403)
        with mock.patch('django.core.signing.time.time', return_value=timezone.now().timestamp() + 3700):
            self.assertEqual(self.as_anonymous.get(document['file']).status_code, 403)

    def test_uploaded_pages_are_never_shown_as_a_website(self):
        response, _ = self.read(self.upload('pagina.html', b'<script>alert(1)</script>')['file'])
        self.assertTrue(response['Content-Type'].startswith('text/plain'))
        self.assertTrue(response['Content-Disposition'].startswith('attachment'))
        self.assertEqual(response['X-Content-Type-Options'], 'nosniff')

    def test_a_missing_file_is_not_found(self):
        document = self.create_document()
        url = self.as_ana.get(f'/api/documents/{document.id}/').data['file']
        self.assertEqual(self.as_anonymous.get(url).status_code, 404)


def make_epub(cover=None, version=3, description=''):
    """A small EPUB with its title, two authors and, maybe, a cover"""
    if cover is None:
        image = io.BytesIO()
        Image.new('RGBA', (900, 1350), 'red').save(image, 'PNG')
        cover = image.getvalue()
    item = (
        '<item id="img" href="im%C3%A1genes/uno.png" media-type="image/png" properties="cover-image"/>' if version == 3
        else '<item id="img" href="im%C3%A1genes/uno.png" media-type="image/png"/>'
    )
    book = io.BytesIO()
    with zipfile.ZipFile(book, 'w') as file:
        file.writestr('META-INF/container.xml', (
            '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
            '<rootfile full-path="OEBPS/content.opf"/></rootfiles></container>'
        ))
        file.writestr('OEBPS/content.opf', (
            '<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>'
            '<dc:title> El  título </dc:title><dc:creator>Marta Ruiz</dc:creator><dc:creator>Luis Gil</dc:creator>'
            f'<dc:description>{escape(description)}</dc:description>'
            f'<meta name="cover" content="img"/></metadata><manifest>{item}</manifest></package>'
        ))
        file.writestr('OEBPS/imágenes/uno.png', cover)
    return book.getvalue()


class BookDetailsTests(FilesTestCase):
    def upload_book(self, name='libro.epub', **kwargs):
        file = SimpleUploadedFile('libro.epub', make_epub(**kwargs))
        return self.as_ana.post('/api/documents/', {'name': name, 'file': file}).data

    def test_title_author_and_cover_come_from_the_book(self):
        for version in (2, 3):
            data = self.upload_book(version=version)
            self.assertEqual((data['name'], data['author']), ('El título', 'Marta Ruiz, Luis Gil'))
            response, content = self.read(data['cover_url'])
            self.assertEqual(response['Content-Type'], 'image/jpeg')
            with Image.open(io.BytesIO(content)) as cover:
                self.assertEqual((cover.format, cover.size), ('JPEG', (480, 720)))
            self.assertEqual(self.read(data['file'])[1][:2], b'PK')

    def test_the_description_keeps_only_its_words(self):
        data = self.upload_book(description='<p>Fe &amp; <b>obras</b></p><p>Otra   línea</p><script></script>')
        self.assertEqual(data['description'], 'Fe & obras\nOtra línea')
        self.assertEqual(self.upload_book()['description'], '')

    def test_a_chosen_name_is_kept_and_only_the_owner_edits_it(self):
        data = self.upload_book(name='Mi libro')
        self.assertEqual(data['name'], 'Mi libro')
        url = f"/api/documents/{data['id']}/"
        self.assertEqual(self.as_ana.patch(url, {'author': 'Otra'}, format='json').data['author'], 'Otra')
        Document.objects.get().collaborators.add(self.beto)
        self.assertEqual(self.as_beto.patch(url, {'author': 'No'}, format='json').status_code, 403)

    def test_a_wrong_cover_does_not_stop_the_upload(self):
        data = self.upload_book(cover=b'<svg onload="alert(1)"/>')
        self.assertEqual((data['name'], data['cover_url']), ('El título', None))

    def test_cover_links_expire_and_cannot_be_made_up(self):
        url = self.upload_book()['cover_url']
        self.assertEqual(self.as_anonymous.get('/api/document-covers/x.1:abc/').status_code, 403)
        later = timezone.now().timestamp() + 3 * 24 * 60 * 60
        with mock.patch('api.document_links.time.time', return_value=later):
            self.assertEqual(self.as_anonymous.get(url).status_code, 403)

    def test_books_uploaded_before_get_their_details(self):
        self.upload_book()
        Document.objects.update(name='libro.epub', author='', cover='')
        missing = self.create_document()
        importlib.import_module('api.migrations.0015_details_of_uploaded_books').read_details(apps, None)
        document = Document.objects.exclude(pk=missing.pk).get()
        self.assertEqual((document.name, document.author), ('El título', 'Marta Ruiz, Luis Gil'))
        self.assertTrue(document.cover)


class LibraryTests(PermissionsTestCase):
    def setUp(self):
        super().setUp()
        self.book = self.create_document()
        self.url = f'/api/library/{self.book.id}/'

    def read_until(self, percentage):
        self.as_ana.post('/api/reading-progress/', {
            'document_id': str(self.book.id), 'total_chapters': 9, 'read_percentage': percentage,
        }, format='json')

    def get_status(self):
        return self.as_ana.get('/api/library/').data[0]['status']

    def test_status_follows_the_reading(self):
        self.assertEqual(self.get_status(), '')
        self.read_until(0)
        self.assertEqual(self.get_status(), '')
        self.read_until(40)
        self.assertEqual(self.as_ana.get('/api/library/').data[0]['percentage'], 40)
        self.assertEqual(self.get_status(), 'reading')
        self.read_until(100)
        self.assertEqual(self.get_status(), 'finished')

    def test_a_chosen_status_only_moves_forward(self):
        self.read_until(40)
        self.as_ana.patch(self.url, {'status': 'want'}, format='json')
        self.assertEqual(self.get_status(), 'want')
        self.read_until(41)
        self.assertEqual(self.get_status(), 'reading')
        self.as_ana.patch(self.url, {'status': 'finished'}, format='json')
        self.read_until(5)
        self.assertEqual(self.get_status(), 'finished')
        self.assertEqual(self.as_ana.patch(self.url, {'status': ''}, format='json').data['status'], 'reading')

    def test_only_books_the_user_can_open(self):
        self.assertEqual(self.as_beto.get('/api/library/').data, [])
        self.assertEqual(self.as_beto.patch(self.url, {'status': 'want'}, format='json').status_code, 404)
        self.assertEqual(self.as_ana.patch(self.url, {'status': 'x'}, format='json').status_code, 400)
        self.assertEqual(self.as_ana.patch(self.url, {}, format='json').status_code, 400)
        self.assertEqual(self.as_anonymous.get('/api/library/').status_code, 401)

    def test_shelves_are_private(self):
        shelf = self.as_ana.post('/api/shelves/', {'name': 'Verano', 'icon': 'sun'}, format='json').data
        self.assertEqual(shelf['icon'], 'sun')
        self.assertEqual(self.as_ana.post('/api/shelves/', {'name': 'x', 'icon': 'y'}, format='json').status_code, 400)
        url = f"/api/shelves/{shelf['id']}/"
        book = {'document': str(self.book.id)}
        self.assertEqual(self.as_ana.post(f'{url}add_book/', book, format='json').data['books'], [str(self.book.id)])
        self.assertEqual(self.as_beto.get('/api/shelves/').data, [])
        self.assertEqual(self.as_beto.delete(url).status_code, 404)
        self.assertEqual(self.as_ana.patch(url, {'name': 'Otoño'}, format='json').data['name'], 'Otoño')
        self.assertEqual(self.as_ana.post(f'{url}remove_book/', book, format='json').data['books'], [])
        self.assertEqual(self.as_ana.delete(url).status_code, 204)
        self.assertTrue(Document.objects.filter(pk=self.book.pk).exists())

    def test_shelves_only_take_books_the_user_can_open(self):
        shelf = Shelf.objects.create(user=self.beto, name='Mío')
        url = f'/api/shelves/{shelf.id}/'
        book = {'document': str(self.book.id)}
        self.assertEqual(self.as_beto.post(f'{url}add_book/', book, format='json').status_code, 404)
        self.book.collaborators.add(self.beto)
        self.assertEqual(len(self.as_beto.post(f'{url}add_book/', book, format='json').data['books']), 1)
        self.book.collaborators.remove(self.beto)
        self.assertEqual(self.as_beto.get(url).data['books'], [])


class BookmarkTests(PermissionsTestCase):
    url = '/api/bookmarks/'

    def setUp(self):
        super().setUp()
        self.book = self.create_document()
        self.place = {'document': str(self.book.id), 'chapter_number': 3, 'position': 450, 'label': 'Capítulo 3', 'text': 'Una frase'}
        self.passage = {'bible_id': 'abc', 'chapter_id': 'JHN.3', 'label': 'Juan 3'}

    def save(self, data, client=None):
        return (client or self.as_ana).post(self.url, data, format='json')

    def test_books_and_the_bible(self):
        self.assertEqual(self.save(self.place).status_code, 201)
        self.assertEqual(self.save(self.passage).status_code, 201)
        saved = self.as_ana.get(self.url).data
        self.assertEqual([item['label'] for item in saved], ['Juan 3', 'Capítulo 3'])
        self.assertEqual((saved[1]['chapter_number'], saved[1]['position'], saved[1]['text']), (3, 450, 'Una frase'))

    def test_the_same_place_is_saved_once(self):
        first = self.save(self.place).data['id']
        self.assertEqual(self.save(self.place).data['id'], first)
        self.assertNotEqual(self.save({**self.place, 'position': 451}).data['id'], first)
        passage = self.save(self.passage).data['id']
        self.assertEqual(self.save({**self.passage, 'bible_id': 'other'}).data['id'], passage)
        self.assertEqual(len(self.as_ana.get(self.url).data), 3)

    def test_they_are_private(self):
        url = f"{self.url}{self.save(self.passage).data['id']}/"
        self.assertEqual(self.as_beto.get(self.url).data, [])
        self.assertEqual(self.as_beto.delete(url).status_code, 404)
        self.assertEqual(self.save(self.passage, self.as_beto).status_code, 201)
        self.assertEqual(self.as_anonymous.get(self.url).status_code, 401)
        self.assertEqual(self.as_ana.delete(url).status_code, 204)
        self.assertEqual(self.as_ana.get(self.url).data, [])

    def test_only_in_books_the_user_can_open(self):
        self.assertEqual(self.save(self.place, self.as_beto).status_code, 400)
        self.book.collaborators.add(self.beto)
        self.assertEqual(self.save(self.place, self.as_beto).status_code, 201)
        self.book.collaborators.remove(self.beto)
        self.assertEqual(self.as_beto.get(self.url).data, [])

    def test_needs_one_valid_place(self):
        for data in ({'label': 'x'}, {**self.place, **self.passage}, {**self.place, 'position': 1001}, {'bible_id': 'abc', 'label': 'x'}):
            self.assertEqual(self.save(data).status_code, 400)


class TranslationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username='lector', email='lector@example.test', password='test-pass')
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def fake_answer(self, translated, quota_finished=False):
        response = mock.MagicMock()
        response.read.return_value = json.dumps({
            'responseStatus': 200, 'quotaFinished': quota_finished, 'responseData': {'translatedText': 'No, en serio.'},
            'matches': [{'translation': 'No, en serio.', 'created-by': 'Public_Corpora'}, {'translation': translated, 'created-by': 'MT!'}],
        }).encode()
        response.__enter__.return_value = response
        return response

    def test_translates_once_and_keeps_spaces(self):
        with mock.patch('api.translation.urllib.request.urlopen', return_value=self.fake_answer('por lo cual')) as urlopen:
            first = self.client.post('/api/translate/', {'texts': [' for which cause ', 'G1352', '']}, format='json')
            second = self.client.post('/api/translate/', {'texts': ['for which cause']}, format='json')
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.data['translations'], [' por lo cual ', 'G1352', ''])
        self.assertEqual(second.data['translations'], ['por lo cual'])
        self.assertEqual(urlopen.call_count, 1)

    def test_long_texts_are_split(self):
        from api.translation import split_text
        text = ' '.join(['A sentence that is not short at all.'] * 40)
        pieces = split_text(text)
        self.assertGreater(len(pieces), 1)
        self.assertTrue(all(len(piece) <= 400 for piece in pieces))
        self.assertEqual(' '.join(pieces), text)

    def test_quota_and_limits(self):
        with mock.patch('api.translation.urllib.request.urlopen', return_value=self.fake_answer('', quota_finished=True)):
            response = self.client.post('/api/translate/', {'texts': ['hello there']}, format='json')
        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.client.post('/api/translate/', {'texts': 'hello'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/translate/', {'texts': ['x' * 9000]}, format='json').status_code, 400)
        self.client.force_authenticate(None)
        self.assertEqual(self.client.post('/api/translate/', {'texts': ['hello']}, format='json').status_code, 401)


@override_settings(EMAIL_HOST='smtp.example.test', DEFAULT_FROM_EMAIL='Strahan <avisos@example.test>', APP_URL='https://strahan.test')
class EmailNoticesTests(PermissionsTestCase):
    """Ana leads the group. Beto and Caro are in it"""
    def setUp(self):
        super().setUp()
        self.group = ReadingGroup.objects.create(name='Juntas\nlos jueves', owner=self.ana)
        self.group.members.add(self.ana, self.beto, self.create_user('caro'))
        self.create_user('dani')
        self.now = timezone.now()

    def create(self, starts_in, announced_ago=timedelta(hours=1), **kwargs):
        return Meeting.objects.create(
            group=self.group, starts_at=self.now + starts_in, announced_at=self.now - announced_ago, **kwargs
        )

    def run_command(self):
        """Who got an email, with its subject"""
        mail.outbox = []
        call_command('send_notices', stdout=io.StringIO())
        return sorted((message.to[0].split('@')[0], message.subject) for message in mail.outbox)

    def test_members_get_each_meeting_once(self):
        self.create(timedelta(days=5), place='Casa de Ana', reading='Juan 3')
        news = [('beto', 'Reunión de Juntas los jueves'), ('caro', 'Reunión de Juntas los jueves')]
        self.assertEqual(self.run_command(), news)
        for text in ('Casa de Ana', 'Juan 3', f'https://strahan.test/groups/{self.group.pk}#reunion'):
            self.assertIn(text, mail.outbox[0].body)
        self.assertEqual(self.run_command(), [])
        # A new place is news, once there was time to correct it
        Meeting.objects.update(announced_at=self.now)
        self.assertEqual(self.run_command(), [])
        Meeting.objects.update(announced_at=self.now - timedelta(minutes=10))
        self.assertEqual(self.run_command(), news)

    def test_they_are_reminded_the_day_before(self):
        meeting = self.create(timedelta(days=5), timedelta(days=3))
        self.run_command()
        Meeting.objects.update(starts_at=self.now + timedelta(hours=20))
        self.assertEqual({subject for _, subject in self.run_command()}, {'Recordatorio: reunión de Juntas los jueves'})
        self.assertEqual(self.run_command(), [])
        meeting.delete()
        self.create(timedelta(hours=20), timedelta(days=3))  # Never emailed: one is enough
        self.assertEqual({subject for _, subject in self.run_command()}, {'Reunión de Juntas los jueves'})
        self.assertEqual(self.run_command(), [])
        self.create(-timedelta(hours=1), timedelta(days=3))
        self.assertEqual(self.run_command(), [])

    def test_whoever_turned_them_off_gets_none(self):
        self.assertTrue(self.as_beto.get('/api/accounts/profile/').data['email_notices'])
        self.assertEqual(self.as_beto.put('/api/accounts/profile/', {'email_notices': False}, format='json').status_code, 200)
        self.assertNotIn('email_notices', self.as_ana.get(f'/api/accounts/{self.beto.pk}/').data)
        self.create(timedelta(days=5))
        self.assertEqual([name for name, _ in self.run_command()], ['caro'])

    def test_the_time_is_the_one_of_who_leads(self):
        response = self.as_ana.post('/api/meetings/', {
            'group': str(self.group.pk), 'starts_at': '2099-01-03T00:30:00Z', 'time_zone': 'America/Bogota',
        }, format='json')
        self.assertEqual(response.status_code, 201, response.data)
        for zone, text in (
            ('America/Bogota', 'viernes 2 de enero, 19:30 (hora de Bogota)'),
            ('Nowhere/../x', 'sábado 3 de enero, 00:30 (hora de UTC)'), ('', 'sábado 3 de enero, 00:30 (hora de UTC)'),
        ):
            if zone != 'America/Bogota':
                Meeting.objects.update(time_zone=zone)
            Meeting.objects.update(emailed_for=None, announced_at=self.now - timedelta(hours=1))
            self.run_command()
            self.assertIn(text, mail.outbox[0].body)

    def test_a_failure_is_tried_again(self):
        self.create(timedelta(days=5))
        with mock.patch('django.core.mail.backends.locmem.EmailBackend.open', side_effect=OSError):
            self.assertRaises(OSError, self.run_command)
        with mock.patch('django.core.mail.EmailMessage.send', side_effect=OSError), self.assertLogs('api', 'ERROR'):
            self.assertEqual(self.run_command(), [])
        self.assertEqual(len(self.run_command()), 2)

    def test_it_needs_its_settings(self):
        self.create(timedelta(days=5))
        with override_settings(EMAIL_HOST=''):
            self.assertEqual(self.run_command(), [])
        with override_settings(DEFAULT_FROM_EMAIL=''):
            self.assertRaises(CommandError, self.run_command)


@override_settings(EMAIL_HOST='smtp.example.test', DEFAULT_FROM_EMAIL='Strahan <avisos@example.test>', APP_URL='https://strahan.test')
class PasswordResetTests(PermissionsTestCase):
    NEW_PASSWORD = 'otra-clave-larga'

    def setUp(self):
        super().setUp()
        cache.clear()  # It counts the requests
        # Sends at once instead of in the background
        thread = mock.patch('api.password_reset.Thread', lambda target, args: mock.Mock(start=lambda: target(*args)))
        thread.start()
        self.addCleanup(thread.stop)

    def request(self, email='ana@example.test'):
        return self.as_anonymous.post('/api/auth/password-reset/', {'email': email}, format='json')

    def get_link(self):
        self.assertEqual(self.request().status_code, 204)
        uid, token = re.search(r'https://strahan.test/reset-password#(.+)/(.+)', mail.outbox[-1].body).groups()
        return {'uid': uid, 'token': token}

    def confirm(self, link, password=NEW_PASSWORD):
        return self.as_anonymous.post('/api/auth/password-reset/confirm/', {**link, 'password': password}, format='json').status_code

    def login(self, password):
        return self.as_anonymous.post('/api/auth/login/', {'email': 'ana@example.test', 'password': password}, format='json')

    def test_the_link_changes_the_password_once(self):
        link = self.get_link()
        self.assertEqual(mail.outbox[0].to, ['ana@example.test'])
        for password in ('corta', '1234567890123', 'password', ''):
            self.assertEqual(self.confirm(link, password), 400)
        self.assertEqual(self.confirm(link), 204)
        self.assertEqual(self.confirm(link), 410)
        self.assertEqual(self.login(self.NEW_PASSWORD).status_code, 200)
        self.assertEqual(self.login('test-pass').status_code, 401)
        self.beto.refresh_from_db()
        self.assertTrue(self.beto.check_password('test-pass'))

    def test_a_new_password_signs_out_every_device(self):
        tokens, device = self.login('test-pass').data, APIClient()
        device.credentials(HTTP_AUTHORIZATION=f"Bearer {tokens['access']}")
        self.assertEqual(device.get('/api/meetings/').status_code, 200)
        self.confirm(self.get_link())
        self.assertEqual(device.get('/api/meetings/').status_code, 401)
        renewed = device.post('/api/auth/refresh/', {'refresh': tokens['refresh']}, format='json')
        if renewed.status_code == 200:
            device.credentials(HTTP_AUTHORIZATION=f"Bearer {renewed.data['access']}")
            self.assertEqual(device.get('/api/meetings/').status_code, 401)

    def test_other_links_do_not_work(self):
        link = self.get_link()
        other = urlsafe_base64_encode(force_bytes(self.beto.pk))
        for wrong in ({**link, 'token': 'x'}, {**link, 'uid': other}, {**link, 'uid': '%%'}, {**link, 'uid': 'eA'}, {}):
            self.assertEqual(self.confirm(wrong), 410)
        with mock.patch.object(default_token_generator, '_now', return_value=datetime.now() + timedelta(minutes=61)):
            self.assertEqual(self.confirm(link), 410)
        self.assertEqual(self.confirm(link), 204)

    def test_it_does_not_tell_who_has_an_account(self):
        User.objects.filter(pk=self.beto.pk).update(is_active=False)
        for email in ('nadie@example.test', 'beto@example.test'):
            self.assertEqual(self.request(email).status_code, 204)
        self.assertEqual(mail.outbox, [])
        self.assertEqual(self.request('no es un correo').status_code, 400)
        self.assertEqual(self.request('ANA@example.test').status_code, 204)
        self.assertEqual(len(mail.outbox), 1)

    def test_nobody_can_flood_an_inbox(self):
        codes = [self.request(email).status_code for email in ('ana@example.test', 'Ana@example.test', 'ana@example.test ', 'ana@example.test')]
        self.assertEqual(codes, [204, 204, 204, 429])
        self.assertEqual(self.request('nadie@example.test').status_code, 204)

    def test_it_needs_the_email_settings(self):
        with override_settings(EMAIL_HOST=''):
            self.assertEqual(self.request().status_code, 503)
