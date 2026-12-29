import uuid
from datetime import timedelta

from rest_framework import mixins, viewsets, status, filters, serializers
from rest_framework.decorators import action
from rest_framework.response import Response

from rest_framework.permissions import SAFE_METHODS, IsAuthenticated, IsAuthenticatedOrReadOnly, AllowAny
from django.contrib.auth import get_user_model, authenticate
from django.core.files.base import ContentFile
from django.db import transaction
from django.db.models import Count, Exists, F, Max, OuterRef, Q
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework_simplejwt.views import TokenObtainPairView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from .avatars import AVATAR_SIZE, BANNER_SIZE, draw_photo, get_avatar_url
from .bible_canon import is_chapter
from .document_links import get_cover_link
from .epub import read_epub
from .permissions import IsCommentOwnerOrReadOnly, IsOwnerOrReadOnly

from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator

@method_decorator(csrf_exempt, name='dispatch')
class CustomTokenObtainPairView(TokenObtainPairView):
    permission_classes = [AllowAny]

from django.http import HttpResponse

def home(request):
    return HttpResponse("Welcome to the Strahan backend!")

from .models import (
    Audience, BibleVersion, Verse, Highlight, Devotional, StudyMaterial, Document,
    BiblePlan, BiblePlanChapter, Meeting, MeetingQuestion, PinnedBook, PrayerRequest, Post, Comment, Blog, BookHighlight, BookHighlightComment,
    ReadingDay, ReadingGroup, ReadingPlan, ReadingProgress,
    BibleChapterRead, BibleHighlight, BibleHighlightComment, Bookmark, BookStatus, DevotionalDay, Friendship, Nudge, Partner, Series, Shelf
)
from .serializers import (
    BibleHighlightCommentSerializer,
    BibleHighlightSerializer,
    BiblePlanSerializer, MeetingAnswerSerializer, MeetingSerializer, PinnedBooksSerializer, PublicProfileSerializer, UserSerializer, PublicUserSerializer, UserRegistrationSerializer, BibleVersionSerializer,
    VerseSerializer, HighlightSerializer, DevotionalSerializer,
    StudyMaterialSerializer, DocumentSerializer, PrayerRequestSerializer, 
    PostSerializer, CommentSerializer, BlogSerializer, BookHighlightSerializer,
    BookHighlightCommentSerializer, BookmarkSerializer, GroupInvitationSerializer, ReadingDaySerializer,
    ReadingGroupSerializer, ReadingPlanSerializer, ReadingProgressSerializer,
    PartnerSerializer, SeriesDetailSerializer, SeriesSerializer, ShelfSerializer
)

User = get_user_model()

class UserViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """
    Public profiles are read-only and never include the email.
    Users edit their own account through the `profile` action.
    """
    queryset = User.objects.all()
    serializer_class = PublicUserSerializer
    permission_classes = [IsAuthenticated]

    SEARCH_RESULTS = 10

    def get_serializer_class(self):
        return PublicProfileSerializer if self.action == 'retrieve' else super().get_serializer_class()

    def get_queryset(self):
        """`?search=` finds people by their user name, to add them as friends"""
        search = self.request.query_params.get('search', '').strip()
        if self.action != 'list' or not search:
            return User.objects.all()
        return User.objects.filter(username__icontains=search).exclude(pk=self.request.user.pk)[:self.SEARCH_RESULTS]
    
    @action(detail=False, methods=['post'], permission_classes=[AllowAny])
    def register(self, request):
        serializer = UserRegistrationSerializer(data=request.data)
        if serializer.is_valid():
            serializer.save()
            return Response(serializer.data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['get', 'put'], permission_classes=[AllowAny], serializer_class=UserSerializer)
    def profile(self, request):
        # Return a default profile for anonymous users
        if not request.user.is_authenticated:
            return Response({
                'id': 0,
                'username': 'Anonymous',
                'email': 'anonymous@example.com',
                'first_name': 'Anonymous',
                'last_name': 'User',
                'is_anonymous': True
            })
            
        if request.method == 'GET':
            serializer = self.get_serializer(request.user)
            return Response(serializer.data)
        elif request.method == 'PUT':
            serializer = self.get_serializer(request.user, data=request.data, partial=True)
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
    
    @action(detail=False, methods=['post', 'delete'], serializer_class=UserSerializer)
    def avatar(self, request):
        """POST changes the user's photo, DELETE takes it off"""
        return self.change_picture('avatar', AVATAR_SIZE)

    @action(detail=False, methods=['post', 'delete'], serializer_class=UserSerializer)
    def banner(self, request):
        """The same for the picture behind the photo"""
        return self.change_picture('banner', BANNER_SIZE)

    def change_picture(self, field, size):
        request, user = self.request, self.request.user
        photo = None
        if request.method == 'POST':
            file = request.FILES.get(field)
            photo = draw_photo(file, size) if file else None
            if not photo:
                raise serializers.ValidationError({field: 'Not a valid photo.'})
        picture = getattr(user, field)
        storage, previous = picture.storage, picture.name
        if photo:
            picture.save(f'{uuid.uuid4().hex}.jpg', photo, save=False)
        else:
            setattr(user, field, '')
        user.save(update_fields=[field])
        if previous:
            storage.delete(previous)
        return Response(self.get_serializer(user).data)

    def describe_book(self, document, can_open):
        # Whoever knows the id of a document can open it, and the link to the cover includes it
        is_shared = document.pk in can_open
        return {
            'id': str(document.pk) if is_shared else None,
            'name': document.name,
            'author': document.author,
            'cover_url': get_cover_link(document, self.request) if is_shared and document.cover else None,
        }

    def describe_pinned(self, person):
        """The books on someone's profile. None for those who can't see them, without saying there are some"""
        user, visibility = self.request.user, person.pinned_visibility
        is_own = person == user
        can_see = is_own or visibility == Audience.EVERYONE or (
            visibility == Audience.FRIENDS and Friendship.friends_of(user).filter(pk=person.pk).exists()
        )
        books = []
        if can_see:
            # They may have lost the access to a book after pinning it
            still_open = Document.objects.accessible_to(person)
            can_open = set(Document.objects.accessible_to(user).values_list('pk', flat=True))
            pinned = person.pinned_books.filter(document__in=still_open).select_related('document')
            books = [self.describe_book(item.document, can_open) for item in pinned]
        return Response({'books': books, **({'visibility': visibility} if is_own else {})})

    @action(detail=True, url_path='pinned', url_name='pinned')
    def person_pinned(self, request, pk=None):
        return self.describe_pinned(self.get_object())

    @action(detail=False, methods=['get', 'put'])
    def pinned(self, request):
        """The books on the user's own profile. PUT changes which ones, in order, and who sees them"""
        user = request.user
        if request.method == 'PUT':
            serializer = PinnedBooksSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            data = serializer.validated_data
            with transaction.atomic():
                if 'documents' in data:
                    ids = list(dict.fromkeys(data['documents']))
                    if Document.objects.accessible_to(user).filter(pk__in=ids).count() != len(ids):
                        raise serializers.ValidationError({'documents': 'Some of these books do not exist.'})
                    user.pinned_books.all().delete()
                    PinnedBook.objects.bulk_create(
                        PinnedBook(user=user, document_id=pk, order=order) for order, pk in enumerate(ids)
                    )
                if 'visibility' in data:
                    user.pinned_visibility = data['visibility']
                    user.save(update_fields=['pinned_visibility'])
        return self.describe_pinned(user)

    @action(detail=True)
    def reading(self, request, pk=None):
        """The streak and the books of a friend. Nobody else can see them"""
        person = get_object_or_404(Friendship.friends_of(request.user), pk=pk)
        today = get_today(request.query_params.get('today'))
        progresses = {progress.document_id: progress for progress in person.reading_progress.all()}
        statuses = {item.document_id: item for item in person.book_statuses.all()}
        can_open = set(Document.objects.accessible_to(request.user).values_list('pk', flat=True))
        books = []
        # Only books: the other files people upload can be personal
        for document in Document.objects.accessible_to(person).filter(file_type='epub', is_bible=False):
            chosen, progress = statuses.get(document.pk), progresses.get(str(document.pk))
            book_status = BookStatus.resolve(chosen, progress)
            if book_status not in (BookStatus.READING, BookStatus.FINISHED):
                continue
            books.append({
                **self.describe_book(document, can_open),
                'status': book_status,
                'percentage': round(progress.progress_percentage) if progress else 0,
                'last_at': max(item for item in (
                    progress and progress.last_read_at, chosen and chosen.updated_at
                ) if item),
            })
        books.sort(key=lambda book: book['last_at'], reverse=True)
        return Response({'streak': ReadingDay.streak(person, today), 'books': books})

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def follow(self, request, pk=None):
        user_to_follow = self.get_object()
        request.user.following.add(user_to_follow)
        return Response({'status': 'following'})
    
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def unfollow(self, request, pk=None):
        user_to_unfollow = self.get_object()
        request.user.following.remove(user_to_unfollow)
        return Response({'status': 'unfollowed'})

class BibleVersionViewSet(viewsets.ModelViewSet):
    queryset = BibleVersion.objects.all()
    serializer_class = BibleVersionSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]
    
    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

class VerseViewSet(viewsets.ModelViewSet):
    queryset = Verse.objects.all()
    serializer_class = VerseSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    filter_backends = [filters.SearchFilter]
    search_fields = ['text', 'book']
    
    def get_queryset(self):
        queryset = Verse.objects.all()
        book = self.request.query_params.get('book', None)
        chapter = self.request.query_params.get('chapter', None)
        verse = self.request.query_params.get('verse', None)
        
        if book:
            queryset = queryset.filter(book__icontains=book)
        if chapter:
            queryset = queryset.filter(chapter=chapter)
        if verse:
            queryset = queryset.filter(verse_number=verse)
        
        return queryset

class HighlightViewSet(viewsets.ModelViewSet):
    queryset = Highlight.objects.all()
    serializer_class = HighlightSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return Highlight.objects.filter(user=self.request.user)
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class BibleHighlightViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.DestroyModelMixin,
    viewsets.GenericViewSet
):
    """
    The user's highlights in the Bible. With `?bible_id=&chapter_id=` it lists instead the highlights
    of that chapter the user can see: their own and those shared with them.
    Only the author changes or deletes a highlight; whoever sees it can add notes.
    """
    serializer_class = BibleHighlightSerializer
    permission_classes = [IsAuthenticated]
    UPDATABLE = {'color', 'category', 'visibility', 'group'}

    def get_queryset(self):
        user = self.request.user
        params = self.request.query_params
        related = ('user', 'group')
        if self.action == 'list' and params.get('chapter_id'):
            return BibleHighlight.objects.visible_to(user).filter(
                bible_id=params.get('bible_id', ''), chapter_id=params['chapter_id']
            ).select_related(*related).prefetch_related('comments__user')
        if self.action == 'add_comment':
            return BibleHighlight.objects.visible_to(user)
        return user.bible_highlights.select_related(*related).prefetch_related('comments__user')

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def update(self, request, *args, **kwargs):
        """Its place and text stay as they were"""
        data = {field: value for field, value in request.data.items() if field in self.UPDATABLE}
        serializer = self.get_serializer(self.get_object(), data=data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=True, methods=['post'])
    def add_comment(self, request, pk=None):
        serializer = BibleHighlightCommentSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save(highlight=self.get_object(), user=request.user)
        return Response(serializer.data, status=status.HTTP_201_CREATED)

class BibleHighlightCommentViewSet(mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """People edit and delete their own notes"""
    serializer_class = BibleHighlightCommentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.request.user.bible_highlight_comments.all()

class BibleChapterReadViewSet(viewsets.ViewSet):
    """The chapters of the Bible the user has read. PUT marks one as read, DELETE takes it back."""
    permission_classes = [IsAuthenticated]
    lookup_value_regex = '[A-Za-z0-9.]{1,100}'

    def list(self, request):
        return Response(request.user.bible_chapters_read.values_list('chapter_id', flat=True))

    def get_plans(self, chapter_id):
        """The plans of the user's groups with that chapter"""
        if not is_chapter(chapter_id):
            return []
        book = chapter_id.split('.')[0]
        plans = BiblePlan.objects.filter(group__in=self.request.user.reading_groups.all())
        return [plan for plan in plans if book in plan.books]

    @transaction.atomic
    def update(self, request, pk):
        request.user.bible_chapters_read.get_or_create(chapter_id=pk)
        for plan in self.get_plans(pk):
            plan.chapters_read.get_or_create(user=request.user, chapter_id=pk)
        return Response({'chapter_id': pk})

    @transaction.atomic
    def destroy(self, request, pk):
        marks = BiblePlanChapter.objects.filter(user=request.user, chapter_id=pk, plan__in=self.get_plans(pk))
        # Read before the plan, and again for it: only the second time is taken back
        first_plan = marks.order_by('plan__created_at').select_related('plan').first()
        read = request.user.bible_chapters_read.filter(chapter_id=pk)
        if first_plan:
            read = read.filter(read_at__gte=first_plan.plan.created_at)
        read.delete()
        marks.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

def get_today(value):
    """The reader's date, which may not be the server's. Any time zone is at most a day away from UTC."""
    today = serializers.DateField().run_validation(value)
    if abs((today - timezone.now().date()).days) > 1:
        raise serializers.ValidationError({'today': 'This is not the current date.'})
    return today

class FriendshipViewSet(mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Friend requests. DELETE cancels one, declines it or ends the friendship."""
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        return Friendship.objects.filter(Q(from_user=user) | Q(to_user=user)).select_related('from_user', 'to_user')

    def person(self, friendship):
        other = friendship.to_user if friendship.from_user == self.request.user else friendship.from_user
        return {'id': friendship.id, 'user': PublicUserSerializer(other, context={'request': self.request}).data}

    def list(self, request):
        friendships = self.get_queryset()
        return Response({
            'friends': [self.person(item) for item in friendships if item.accepted],
            'received': [self.person(item) for item in friendships if not item.accepted and item.to_user == request.user],
            'sent': [self.person(item) for item in friendships if not item.accepted and item.from_user == request.user],
        })

    def create(self, request):
        """Sends a request. If that person had already sent one, both become friends."""
        other = get_object_or_404(User, username=request.data.get('username', ''))
        if other == request.user:
            raise serializers.ValidationError({'username': 'You cannot add yourself.'})
        reverse = Friendship.objects.filter(from_user=other, to_user=request.user).first()
        if reverse:
            reverse.accepted = True
            reverse.save(update_fields=['accepted'])
            return Response(self.person(reverse))
        friendship, _ = Friendship.objects.get_or_create(from_user=request.user, to_user=other)
        return Response(self.person(friendship), status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'])
    def accept(self, request, pk=None):
        friendship = get_object_or_404(Friendship, pk=pk, to_user=request.user)
        friendship.accepted = True
        friendship.save(update_fields=['accepted'])
        return Response(self.person(friendship))

class DevotionalDayViewSet(viewsets.ViewSet):
    """Who did their devotional and who read today, among the user and the people they read with"""
    permission_classes = [IsAuthenticated]

    # Opening a book by mistake is not reading
    MIN_READING_SECONDS = 60

    def summary(self, today):
        request = self.request
        user = request.user
        companions = Friendship.companions_of(user).order_by('username')
        done = set(DevotionalDay.objects.filter(date=today, user__in=[user, *companions]).values_list('user_id', flat=True))
        read = set(ReadingDay.objects.filter(
            date=today, user__in=companions, seconds__gte=self.MIN_READING_SECONDS
        ).values_list('user_id', flat=True))
        nudged = set(user.nudges_sent.filter(date=today).values_list('to_user_id', 'kind'))
        nudged_by = lambda kind: list(user.nudges_received.filter(date=today, kind=kind).values_list('from_user__username', flat=True))
        return Response({
            'done': user.pk in done,
            'people': [
                {
                    'user': PublicUserSerializer(person, context={'request': request}).data,
                    'done': person.pk in done, 'nudged': (person.pk, Nudge.Kind.DEVOTIONAL) in nudged,
                    'read': person.pk in read, 'read_nudged': (person.pk, Nudge.Kind.READING) in nudged,
                }
                for person in companions
            ],
            'nudged_by': nudged_by(Nudge.Kind.DEVOTIONAL),
            'read_nudged_by': nudged_by(Nudge.Kind.READING),
        })

    def list(self, request):
        return self.summary(get_today(request.query_params.get('today')))

    def create(self, request):
        today = get_today(request.data.get('today'))
        if request.data.get('done', True):
            DevotionalDay.objects.get_or_create(user=request.user, date=today)
        else:
            request.user.devotional_days.filter(date=today).delete()
        return self.summary(today)

    @action(detail=False, methods=['post'])
    def nudge(self, request):
        today = get_today(request.data.get('today'))
        other = get_object_or_404(Friendship.companions_of(request.user), pk=request.data.get('user'))
        kind = serializers.ChoiceField(Nudge.Kind.choices).run_validation(request.data.get('kind', Nudge.Kind.DEVOTIONAL))
        Nudge.objects.get_or_create(from_user=request.user, to_user=other, date=today, kind=kind)
        return self.summary(today)

def describe_person(user, request):
    return {'id': user.pk, 'username': user.username, 'avatar': get_avatar_url(user, request)}

class ActivityViewSet(viewsets.ViewSet):
    """
    What friends and the people of the user's groups have been doing lately.
    With `?user=`, only what one of them, or the user, has done, from further back.
    """
    permission_classes = [IsAuthenticated]

    DAYS = 14
    PERSON_DAYS = 365
    SIZE = 40

    def list(self, request):
        user = request.user
        people, days = Friendship.companions_of(user), self.DAYS
        if 'user' in request.query_params:
            pk = serializers.IntegerField().run_validation(request.query_params['user'])
            if pk != user.pk:
                get_object_or_404(people, pk=pk)
            people, days = User.objects.filter(pk=pk), self.PERSON_DAYS
        since = timezone.now() - timedelta(days=days)
        # No more than what fits in the answer
        latest = lambda items, field='created_at': items.order_by(f'-{field}')[:self.SIZE]
        person = lambda item: describe_person(item.user, request)
        events = []

        for day in latest(DevotionalDay.objects.filter(user__in=people, created_at__gte=since).select_related('user')):
            events.append({'type': 'devotional_day', 'user': person(day), 'created_at': day.created_at})
        for chapter in latest(BibleChapterRead.objects.filter(user__in=people, read_at__gte=since).select_related('user'), 'read_at'):
            events.append({'type': 'chapter', 'user': person(chapter), 'created_at': chapter.read_at, 'chapter_id': chapter.chapter_id})
        visible = BookHighlight.objects.visible_to(user)
        for highlight in latest(visible.filter(user__in=people, created_at__gte=since).select_related('user')):
            events.append({
                'type': 'highlight', 'user': person(highlight), 'created_at': highlight.created_at,
                'id': highlight.id, 'document_id': highlight.document_id, 'document_title': highlight.document_title,
                'text': highlight.highlighted_text, 'color': highlight.color,
            })
        notes = BookHighlightComment.objects.filter(highlight__in=visible, user__in=people, created_at__gte=since)
        for note in latest(notes.select_related('user', 'highlight')):
            events.append({
                'type': 'note', 'user': person(note), 'created_at': note.created_at, 'id': note.highlight_id,
                'document_id': note.highlight.document_id, 'document_title': note.highlight.document_title,
                'text': note.text, 'has_audio': bool(note.audio),
            })
        bible_visible = BibleHighlight.objects.visible_to(user)
        for highlight in latest(bible_visible.filter(user__in=people, created_at__gte=since).select_related('user')):
            events.append({
                'type': 'bible_highlight', 'user': person(highlight), 'created_at': highlight.created_at, 'id': str(highlight.id),
                'bible_id': highlight.bible_id, 'chapter_id': highlight.chapter_id, 'reference': highlight.reference,
                'text': highlight.text, 'color': highlight.color,
            })
        bible_notes = BibleHighlightComment.objects.filter(highlight__in=bible_visible, user__in=people, created_at__gte=since)
        for note in latest(bible_notes.select_related('user', 'highlight')):
            events.append({
                'type': 'bible_note', 'user': person(note), 'created_at': note.created_at, 'id': str(note.highlight_id),
                'bible_id': note.highlight.bible_id, 'chapter_id': note.highlight.chapter_id,
                'reference': note.highlight.reference, 'text': note.text, 'has_audio': bool(note.audio),
            })
        for kind, model in (('devotional', Devotional), ('blog', Blog)):
            for writing in latest(model.objects.filter(user__in=people, created_at__gte=since).select_related('user')):
                events.append({'type': kind, 'user': person(writing), 'created_at': writing.created_at, 'id': writing.id, 'text': writing.title})
        posts = Post.objects.visible_to(user).filter(user__in=people, created_at__gte=since)
        for post in latest(posts.select_related('user')):
            events.append({
                'type': 'post', 'user': person(post), 'created_at': post.created_at, 'id': str(post.pk),
                'text': post.content, 'visibility': post.visibility,
            })
        for prayer in latest(PrayerRequest.objects.visible_to(user).filter(user__in=people, created_at__gte=since).select_related('user')):
            events.append({'type': 'prayer', 'user': person(prayer), 'created_at': prayer.created_at, 'text': prayer.title})

        events.sort(key=lambda event: event['created_at'], reverse=True)
        return Response(events[:self.SIZE])

class NotificationViewSet(viewsets.ViewSet):
    """
    What others did for the user lately: friend requests, reminders, notes on their highlights,
    the meetings of their groups and the answers to what they prayed for.
    Whether they were seen is kept by each device.
    """
    permission_classes = [IsAuthenticated]

    DAYS = 30
    SIZE = 30
    MEETING_REMINDER = Meeting.REMINDER

    def list(self, request):
        user = request.user
        since = timezone.now() - timedelta(days=self.DAYS)
        person = lambda item, field='user': describe_person(getattr(item, field), request)
        items = []

        for friendship in user.friend_requests_received.filter(accepted=False).select_related('from_user'):
            items.append({'type': 'friend_request', 'user': person(friendship, 'from_user'), 'created_at': friendship.created_at})
        for nudge in user.nudges_received.filter(created_at__gte=since).select_related('from_user'):
            items.append({'type': 'nudge', 'user': person(nudge, 'from_user'), 'created_at': nudge.created_at, 'kind': nudge.kind})
        book_notes = BookHighlightComment.objects.filter(highlight__user=user, created_at__gte=since).exclude(user=user)
        for note in book_notes.select_related('user', 'highlight'):
            items.append({
                'type': 'note', 'user': person(note), 'created_at': note.created_at, 'id': note.highlight_id,
                'document_id': note.highlight.document_id, 'document_title': note.highlight.document_title,
                'text': note.text, 'has_audio': bool(note.audio),
            })
        bible_notes = BibleHighlightComment.objects.filter(highlight__user=user, created_at__gte=since).exclude(user=user)
        for note in bible_notes.select_related('user', 'highlight'):
            items.append({
                'type': 'bible_note', 'user': person(note), 'created_at': note.created_at, 'id': str(note.highlight_id),
                'bible_id': note.highlight.bible_id, 'chapter_id': note.highlight.chapter_id,
                'reference': note.highlight.reference, 'text': note.text, 'has_audio': bool(note.audio),
            })

        now = timezone.now()
        meetings = Meeting.objects.filter(group__in=user.reading_groups.all(), starts_at__gte=now).exclude(group__owner=user)
        for meeting in meetings.select_related('group__owner'):
            details = {
                'user': person(meeting.group, 'owner'), 'id': str(meeting.pk), 'group_id': str(meeting.group_id),
                'group_name': meeting.group.name, 'starts_at': meeting.starts_at,
            }
            if meeting.announced_at >= since:
                items.append({'type': 'meeting', 'created_at': meeting.announced_at, **details})
            reminder_at = meeting.starts_at - self.MEETING_REMINDER
            if meeting.announced_at < reminder_at <= now:
                items.append({'type': 'meeting_soon', 'created_at': reminder_at, **details})
        answered = PrayerRequest.objects.visible_to(user).filter(
            pk__in=user.prayers_given.all(), is_answered=True, answered_at__gte=since
        ).exclude(user=user)
        for prayer in answered.select_related('user'):
            items.append({
                'type': 'prayer_answered', 'user': person(prayer), 'created_at': prayer.answered_at, 'id': str(prayer.pk),
                'group_id': prayer.group_id and str(prayer.group_id), 'text': prayer.title,
            })

        # On the user's texts, and what others answered after the user commented
        joined = Comment.objects.filter(
            Q(devotional=OuterRef('devotional')) | Q(blog=OuterRef('blog')), user=user, created_at__lt=OuterRef('created_at')
        )
        comments = Comment.objects.filter(
            Q(devotional__user=user) | Q(blog__user=user) | Exists(joined), created_at__gte=since
        ).exclude(user=user)
        for comment in comments.select_related('user', 'devotional', 'blog'):
            writing = comment.devotional or comment.blog
            items.append({
                'type': 'comment', 'user': person(comment), 'created_at': comment.created_at, 'id': str(writing.pk),
                'kind': 'devotionals' if comment.devotional else 'blog', 'document_title': writing.title,
                'is_author': writing.user_id == user.id, 'text': comment.content,
            })

        items.sort(key=lambda item: item['created_at'], reverse=True)
        return Response(items[:self.SIZE])

class PartnerViewSet(viewsets.ReadOnlyModelViewSet):
    """Who publishes for everyone. They are managed in the admin"""
    queryset = Partner.objects.filter(is_active=True).prefetch_related('members')
    serializer_class = PartnerSerializer

class SeriesViewSet(viewsets.ReadOnlyModelViewSet):
    """Devotionals of several days, for everyone. They are written in the admin"""
    queryset = Series.objects.published().select_related('partner').prefetch_related('partner__members', 'days')

    def get_serializer_class(self):
        return SeriesSerializer if self.action == 'list' else SeriesDetailSerializer

    def get_serializer_context(self):
        user = self.request.user
        read = set(user.series_days_read.values_list('pk', flat=True)) if user.is_authenticated else set()
        return {**super().get_serializer_context(), 'read_days': read}

    @action(detail=True, methods=['post', 'delete'], url_path=r'days/(?P<number>\d+)/read', permission_classes=[IsAuthenticated])
    def read(self, request, pk=None, number=None):
        """POST marks a day as read, DELETE unmarks it"""
        series = self.get_object()
        day = get_object_or_404(series.days, number=number)
        if request.method == 'POST':
            day.read_by.add(request.user)
        else:
            day.read_by.remove(request.user)
        return Response(self.get_serializer(series).data)

class WritingMixin:
    """What people can do with someone's devotional or article"""

    @action(detail=True, methods=['get', 'post'])
    def comments(self, request, pk=None):
        writing = self.get_object()
        if request.method == 'GET':
            comments = writing.comments.select_related('user')
            return Response(CommentSerializer(comments, many=True, context=self.get_serializer_context()).data)
        serializer = CommentSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        serializer.save(user=request.user, **{writing._meta.model_name: writing})
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post', 'delete'], permission_classes=[IsAuthenticated])
    def amen(self, request, pk=None):
        """POST says amen to a text, DELETE takes it back"""
        writing = self.get_object()
        if request.method == 'POST':
            writing.amen_by.add(request.user)
        else:
            writing.amen_by.remove(request.user)
        return Response(self.get_serializer(writing).data)

class DevotionalViewSet(WritingMixin, viewsets.ModelViewSet):
    queryset = Devotional.objects.select_related('user', 'partner').prefetch_related('verses', 'amen_by', 'comments', 'partner__members')
    serializer_class = DevotionalSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class StudyMaterialViewSet(viewsets.ModelViewSet):
    queryset = StudyMaterial.objects.all()
    serializer_class = StudyMaterialSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class PrayerRequestViewSet(viewsets.ModelViewSet):
    queryset = PrayerRequest.objects.select_related('user', 'group').prefetch_related('prayed_by')
    serializer_class = PrayerRequestSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        return super().get_queryset().visible_to(self.request.user)
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    def perform_update(self, serializer):
        was_answered = serializer.instance.is_answered
        prayer = serializer.save()
        if prayer.is_answered != was_answered:
            prayer.answered_at = timezone.now() if prayer.is_answered else None
            prayer.save(update_fields=['answered_at'])
    
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def pray(self, request, pk=None):
        prayer = self.get_object()
        prayer.prayed_by.add(request.user)
        return Response({'status': 'prayed'})

class PostViewSet(viewsets.ModelViewSet):
    queryset = Post.objects.all()
    serializer_class = PostSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        return Post.objects.visible_to(self.request.user)
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
    
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def like(self, request, pk=None):
        post = self.get_object()
        if request.user in post.likes.all():
            post.likes.remove(request.user)
            return Response({'status': 'unliked'})
        else:
            post.likes.add(request.user)
            return Response({'status': 'liked'})

class CommentViewSet(viewsets.ModelViewSet):
    queryset = Comment.objects.all()
    serializer_class = CommentSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsCommentOwnerOrReadOnly]
    
    def get_queryset(self):
        return Comment.objects.filter(Q(post=None) | Q(post__in=Post.objects.visible_to(self.request.user)))
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class BlogViewSet(WritingMixin, viewsets.ModelViewSet):
    queryset = Blog.objects.select_related('user', 'partner').prefetch_related('amen_by', 'comments', 'partner__members')
    serializer_class = BlogSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

class DocumentViewSet(viewsets.ModelViewSet):
    """ViewSet for managing user documents (PDFs, EPUBs, XMLs, etc.)"""
    queryset = Document.objects.all()
    serializer_class = DocumentSerializer
    
    def get_permissions(self):
        """Allow public documents to be viewed without authentication"""
        if self.action in ['list', 'retrieve'] and self.request.method == 'GET':
            return []  # No authentication required for viewing public documents
        return [IsAuthenticated(), IsOwnerOrReadOnly()]
    
    def get_queryset(self):
        return Document.objects.accessible_to(self.request.user)

    def retrieve(self, request, *args, **kwargs):
        """Override retrieve to allow access by specific UUID (capability link pattern) and auto-add collaborators"""
        try:
            # Bypass get_queryset filtering to fetch precisely by ID
            document = Document.objects.get(pk=kwargs['pk'])
            
            # Opening the link makes the user a collaborator, unless they can already read the
            # document: members of a group must lose access when they leave it
            if request.user.is_authenticated and not self.get_queryset().filter(pk=document.pk).exists():
                document.collaborators.add(request.user)
            
            serializer = self.get_serializer(document)
            return Response(serializer.data)
        except Document.DoesNotExist:
            return Response({'detail': 'Document not found.'}, status=status.HTTP_404_NOT_FOUND)
    
    def perform_create(self, serializer):
        # Auto-detect file type and Bible status
        file = self.request.FILES.get('file')
        if file:
            file_type = self.detect_file_type(file.name)
            is_bible = self.is_bible_file(file.name, file_type)
            
            # Parse content if it's a Bible
            parsed_content = None
            if is_bible:
                try:
                    parsed_content = self.parse_bible_content(file, file_type)
                except Exception as e:
                    print(f"Error parsing Bible content: {e}")
            
            details = {}
            if file_type == 'epub':
                epub = read_epub(file)
                # The app sends the name of the file, and the title of the book is better
                if epub.title and serializer.validated_data['name'] == file.name:
                    details['name'] = epub.title[:255]
                if epub.author and not serializer.validated_data.get('author'):
                    details['author'] = epub.author[:255]
                if epub.description and not serializer.validated_data.get('description'):
                    details['description'] = epub.description
                if epub.cover:
                    details['cover'] = ContentFile(epub.cover, name=f'{uuid.uuid4().hex}.jpg')
            
            serializer.save(
                **details,
                owner=self.request.user,
                file_type=file_type,
                file_size=file.size,
                is_bible=is_bible,
                parsed_content=parsed_content
            )
        else:
            serializer.save(owner=self.request.user)
    
    def detect_file_type(self, filename):
        """Detect file type from filename"""
        extension = filename.lower().split('.')[-1]
        type_mapping = {
            'pdf': 'pdf',
            'epub': 'epub',
            'xml': 'xml',
            'json': 'json',
            'txt': 'txt'
        }
        return type_mapping.get(extension, 'txt')
    
    def is_bible_file(self, filename, file_type):
        """Determine if file is a Bible"""
        filename_lower = filename.lower()
        return (
            'bible' in filename_lower or 
            'biblia' in filename_lower or
            file_type in ['json', 'xml']
        )
    
    def parse_bible_content(self, file, file_type):
        """Parse Bible content from uploaded file"""
        content = file.read().decode('utf-8')
        file.seek(0)  # Reset file pointer
        
        if file_type == 'json':
            import json
            return json.loads(content)
        elif file_type == 'xml':
            # Store the full XML content for frontend parsing
            # The frontend has a more robust XML parser
            return {
                'raw_xml': content,
                'content_length': len(content),
                'is_xml': True,
                'parsing_note': 'XML content stored for frontend parsing'
            }
        
        return None
    
    @action(detail=True, methods=['post'])
    def share(self, request, pk=None):
        """Share document with another user"""
        document = self.get_object()
        user_email = request.data.get('email')
        
        if document.owner != request.user:
            return Response(
                {'error': 'Only the owner can share documents'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        try:
            user_to_share = User.objects.get(email=user_email)
            document.collaborators.add(user_to_share)
            return Response({'status': 'shared', 'user': user_to_share.username})
        except User.DoesNotExist:
            return Response(
                {'error': 'User not found'}, 
                status=status.HTTP_404_NOT_FOUND
            )
    
    @action(detail=True, methods=['post'])
    def make_public(self, request, pk=None):
        """Make document public"""
        document = self.get_object()
        
        if document.owner != request.user:
            return Response(
                {'error': 'Only the owner can make documents public'}, 
                status=status.HTTP_403_FORBIDDEN
            )
        
        document.is_public = not document.is_public
        document.save()
        
        return Response({
            'status': 'public' if document.is_public else 'private',
            'is_public': document.is_public
        })

class LibraryViewSet(viewsets.ViewSet):
    """How far the user is with each of their books, and the status they gave it"""
    permission_classes = [IsAuthenticated]
    lookup_value_regex = '[0-9a-f-]{36}'
    
    def list(self, request):
        progresses = {progress.document_id: progress for progress in request.user.reading_progress.all()}
        statuses = {status.document_id: status for status in request.user.book_statuses.all()}
        documents = Document.objects.accessible_to(request.user).values_list('pk', flat=True)
        return Response([self.describe(pk, statuses.get(pk), progresses.get(str(pk))) for pk in documents])
    
    def partial_update(self, request, pk=None):
        """An empty status forgets the one they chose"""
        document = get_object_or_404(Document.objects.accessible_to(request.user), pk=pk)
        field = serializers.ChoiceField(choices=BookStatus.CHOICES, allow_blank=True)
        value = field.run_validation(request.data.get('status', serializers.empty))
        chosen = None
        if value:
            chosen, _ = BookStatus.objects.update_or_create(
                user=request.user, document=document, defaults={'status': value}
            )
        else:
            BookStatus.objects.filter(user=request.user, document=document).delete()
        progress = request.user.reading_progress.filter(document_id=str(document.pk)).first()
        return Response(self.describe(document.pk, chosen, progress))
    
    def describe(self, pk, chosen, progress):
        return {
            'document': str(pk),
            'status': BookStatus.resolve(chosen, progress),
            'percentage': round(progress.progress_percentage) if progress else 0,
            'last_read_at': progress.last_read_at if progress else None,
        }

class ShelfViewSet(viewsets.ModelViewSet):
    """The user's own shelves"""
    serializer_class = ShelfSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return self.request.user.shelves.all()
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user)
    
    def get_book(self, request):
        return get_object_or_404(
            Document.objects.accessible_to(request.user),
            pk=serializers.UUIDField().run_validation(request.data.get('document'))
        )
    
    @action(detail=True, methods=['post'])
    def add_book(self, request, pk=None):
        shelf = self.get_object()
        shelf.books.add(self.get_book(request))
        return Response(self.get_serializer(shelf).data)
    
    @action(detail=True, methods=['post'])
    def remove_book(self, request, pk=None):
        shelf = self.get_object()
        shelf.books.remove(self.get_book(request))
        return Response(self.get_serializer(shelf).data)

class BookmarkViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """The user's own bookmarks. Marking the same place twice keeps the first one"""
    serializer_class = BookmarkSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        bookmarks = self.request.user.bookmarks.all()
        if self.action != 'list':
            return bookmarks
        # They may have left the group that shared the book
        accessible = Document.objects.accessible_to(self.request.user)
        return bookmarks.filter(Q(document=None) | Q(document__in=accessible))
    
    def perform_create(self, serializer):
        data = dict(serializer.validated_data)
        if data.get('document'):
            place = {'document': data.pop('document'), 'chapter_number': data.pop('chapter_number', 0), 'position': data.pop('position', 0)}
        else:
            place = {'document': None, 'chapter_id': data.pop('chapter_id')}
        serializer.instance, _ = Bookmark.objects.get_or_create(user=self.request.user, **place, defaults=data)

class BookHighlightViewSet(viewsets.ModelViewSet):
    """ViewSet for managing book highlights (separate from Bible highlights)"""
    queryset = BookHighlight.objects.all()
    serializer_class = BookHighlightSerializer
    permission_classes = [IsAuthenticatedOrReadOnly, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        document_id = self.request.query_params.get('document_id')
        chapter_number = self.request.query_params.get('chapter_number')
        user_id = self.request.query_params.get('user_id')
        
        queryset = BookHighlight.objects.visible_to(self.request.user).select_related('group').prefetch_related('comments')
        
        if document_id:
            queryset = queryset.filter(document_id=document_id)
        
        if chapter_number:
            queryset = queryset.filter(chapter_number=chapter_number)
            
        if user_id:
            queryset = queryset.filter(user_id=user_id)
        
        return queryset.order_by('chapter_number', 'start_offset')
    
    def perform_create(self, serializer):
        serializer.save(user=self.request.user, user_name=self.request.user.username)
    
    @action(detail=True, methods=['post'])
    def add_comment(self, request, pk=None):
        """Add a comment to a book highlight"""
        highlight = self.get_object()
        
        serializer = BookHighlightCommentSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        serializer.save(
            id=f"comment_{uuid.uuid4().hex}",
            highlight=highlight,
            user=request.user,
            user_name=request.user.username
        )
        
        return Response(serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['get'])
    def comments(self, request, pk=None):
        """List all comments for a book highlight"""
        highlight = self.get_object()
        comments = highlight.comments.all().order_by('created_at')
        serializer = BookHighlightCommentSerializer(comments, many=True, context={'request': request})
        return Response(serializer.data)

class BookHighlightCommentViewSet(mixins.UpdateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    """Edit and delete comments. They are created through the highlight's `add_comment` action."""
    queryset = BookHighlightComment.objects.all()
    serializer_class = BookHighlightCommentSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        # People can always take back what they wrote, even if they lost access to the book
        return BookHighlightComment.objects.filter(
            Q(user=self.request.user) | Q(highlight__in=BookHighlight.objects.visible_to(self.request.user))
        )

class ReadingGroupViewSet(viewsets.ModelViewSet):
    """Reading groups. Only their members can see them; the owner manages them."""
    serializer_class = ReadingGroupSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]
    
    ACTIVITY_SIZE = 20
    
    def get_queryset(self):
        return self.request.user.reading_groups.select_related('owner').prefetch_related('members', 'books__owner')
    
    def perform_create(self, serializer):
        group = serializer.save(owner=self.request.user)
        group.members.add(self.request.user)
    
    def check_is_owner(self, group):
        if group.owner != self.request.user:
            self.permission_denied(self.request, message=IsOwnerOrReadOnly.message)
    
    def group_response(self):
        return Response(self.get_serializer(self.get_object()).data)
    
    @action(detail=False, methods=['get', 'post'], url_path='invite/(?P<code>[^/.]+)')
    def invite(self, request, code=None):
        """GET shows the group behind an invitation link. POST joins it."""
        group = get_object_or_404(ReadingGroup, invite_code=code)
        if request.method == 'POST':
            group.members.add(request.user)
        return Response(GroupInvitationSerializer(group, context=self.get_serializer_context()).data)
    
    @action(detail=True, methods=['post'])
    def reset_invite(self, request, pk=None):
        group = self.get_object()
        self.check_is_owner(group)
        group.reset_invite_code()
        return self.group_response()
    
    @action(detail=True, methods=['post'])
    def leave(self, request, pk=None):
        group = self.get_object()
        if group.owner == request.user:
            return Response({'detail': 'The owner cannot leave the group.'}, status=status.HTTP_400_BAD_REQUEST)
        group.remove_member(request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)
    
    # Routed as POST, because permissions would treat DELETE as deleting the group
    @action(detail=True, methods=['post'])
    def remove_member(self, request, pk=None):
        group = self.get_object()
        self.check_is_owner(group)
        member = get_object_or_404(group.members, pk=serializers.IntegerField().run_validation(request.data.get('user')))
        if member == group.owner:
            return Response({'detail': 'The owner cannot leave the group.'}, status=status.HTTP_400_BAD_REQUEST)
        group.remove_member(member)
        group.reset_invite_code()  # Or they could come back with the same link
        return self.group_response()
    
    @action(detail=True, methods=['post'])
    def add_book(self, request, pk=None):
        """Adding a book lets every member read it, so it has to be the user's own or public"""
        group = self.get_object()
        book = get_object_or_404(
            Document.objects.filter(Q(owner=request.user) | Q(is_public=True), file_type='epub'),
            pk=serializers.UUIDField().run_validation(request.data.get('document'))
        )
        group.books.add(book)
        return self.group_response()
    
    @action(detail=True, methods=['post'])
    def remove_book(self, request, pk=None):
        group = self.get_object()
        book = get_object_or_404(
            group.books, pk=serializers.UUIDField().run_validation(request.data.get('document'))
        )
        if book.owner != request.user:
            self.check_is_owner(group)
        group.remove_books(book)
        return self.group_response()
    
    @action(detail=True, methods=['get'])
    def activity(self, request, pk=None):
        """Latest shared highlights, and how each member is doing"""
        group = self.get_object()
        shared = BookHighlight.objects.shared_in(group)
        latest = shared.select_related('group').prefetch_related('comments').annotate(
            last_activity=Coalesce(Max('comments__created_at'), 'created_at')
        ).order_by('-last_activity')[:self.ACTIVITY_SIZE]
        counts = shared.order_by().values('user').annotate(total=Count('pk'))
        progress = ReadingProgress.objects.filter(
            user__in=group.members.all(),
            document_id__in=[str(book.pk) for book in group.books.all()]
        )
        return Response({
            'highlights': BookHighlightSerializer(latest, many=True, context=self.get_serializer_context()).data,
            'highlight_counts': {row['user']: row['total'] for row in counts},
            'progress': [
                {'user': p.user_id, 'document': p.document_id, 'percentage': p.progress_percentage} for p in progress
            ],
        })

class MeetingViewSet(viewsets.ModelViewSet):
    """
    The meetings of the user's groups, or of the one in `?group=`: those to come and the latest ones.
    Who leads the group manages them, and every member can answer their questions.
    """
    serializer_class = MeetingSerializer
    permission_classes = [IsAuthenticated]
    
    PAST_DAYS = 60
    
    def get_queryset(self):
        meetings = Meeting.objects.filter(group__in=self.request.user.reading_groups.all()).select_related('group')
        if self.action != 'list':
            return meetings
        if 'group' in self.request.query_params:
            meetings = meetings.filter(group=serializers.UUIDField().run_validation(self.request.query_params['group']))
        return meetings.filter(starts_at__gte=timezone.now() - timedelta(days=self.PAST_DAYS)).prefetch_related(
            'group__members', 'questions__answers__user', 'questions__meeting__group__members'
        )
    
    def check_object_permissions(self, request, meeting):
        super().check_object_permissions(request, meeting)
        if self.action in ('update', 'partial_update', 'destroy') and meeting.group.owner_id != request.user.pk:
            self.permission_denied(request, message=IsOwnerOrReadOnly.message)
    
    def perform_update(self, serializer):
        serializer.save()
        # Not the questions that were loaded before the change
        serializer.instance = self.get_queryset().get(pk=serializer.instance.pk)
    
    @action(detail=True, methods=['put'])
    def answer(self, request, pk=None):
        """The user's answer to a question. Without text, takes it off"""
        meeting = self.get_object()
        question = get_object_or_404(
            meeting.questions, pk=serializers.UUIDField().run_validation(request.data.get('question'))
        )
        if not str(request.data.get('text') or '').strip():
            question.answers.filter(user=request.user).delete()
        else:
            serializer = MeetingAnswerSerializer(data=request.data)
            serializer.is_valid(raise_exception=True)
            question.answers.update_or_create(user=request.user, defaults=serializer.validated_data)
        return Response(self.get_serializer(meeting).data)

class BiblePlanViewSet(viewsets.ModelViewSet):
    """
    The Bible reading plans of the user's groups, one for each. Who leads the group manages it.
    Chapters are marked in `/bible-chapters/`, which counts them in the plans too.
    """
    serializer_class = BiblePlanSerializer
    permission_classes = [IsAuthenticated]
    
    def get_queryset(self):
        return BiblePlan.objects.filter(group__in=self.request.user.reading_groups.all()).select_related('group')
    
    def check_object_permissions(self, request, plan):
        super().check_object_permissions(request, plan)
        if request.method not in SAFE_METHODS and plan.group.owner_id != request.user.pk:
            self.permission_denied(request, message=IsOwnerOrReadOnly.message)

class ReadingPlanViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet
):
    """Reading plans. Making a plan for a book that already had one replaces it."""
    serializer_class = ReadingPlanSerializer
    permission_classes = [IsAuthenticated, IsOwnerOrReadOnly]
    
    def get_queryset(self):
        return ReadingPlan.objects.visible_to(self.request.user).select_related('document', 'group')
    
    @transaction.atomic
    def perform_create(self, serializer):
        document, group = serializer.validated_data['document'], serializer.validated_data.get('group')
        ReadingPlan.objects.filter(user=self.request.user, document=document, group=group).delete()
        serializer.save(user=self.request.user)

class ReadingTimeViewSet(viewsets.ViewSet):
    """Time read each day, the daily goal and the streak. `today` is always the reader's own date."""
    permission_classes = [IsAuthenticated]
    
    DAYS_SHOWN = 7
    MAX_SECONDS_PER_LOG = 600
    MAX_GOAL_MINUTES = 240
    
    def get_today(self, value):
        today = serializers.DateField().run_validation(value)
        # Any time zone is at most a day away from UTC
        if abs((today - timezone.now().date()).days) > 1:
            raise serializers.ValidationError({'today': 'This is not the current date.'})
        return today
    
    def summary(self, today):
        user = self.request.user
        days = user.reading_days.filter(date__gt=today - timedelta(days=self.DAYS_SHOWN), date__lte=today)
        return Response({
            'goal_minutes': user.daily_goal_minutes,
            'streak': ReadingDay.streak(user, today),
            'days': ReadingDaySerializer(days, many=True).data,
        })
    
    def list(self, request):
        return self.summary(self.get_today(request.query_params.get('today')))
    
    def create(self, request):
        """Adds the seconds read since the last call"""
        today = self.get_today(request.data.get('today'))
        seconds = serializers.IntegerField(
            min_value=1, max_value=self.MAX_SECONDS_PER_LOG
        ).run_validation(request.data.get('seconds'))
        goal = request.user.daily_goal_minutes
        day, _ = ReadingDay.objects.get_or_create(user=request.user, date=today, defaults={'goal_minutes': goal})
        ReadingDay.objects.filter(pk=day.pk).update(seconds=F('seconds') + seconds)
        return self.summary(today)
    
    @action(detail=False)
    def stats(self, request):
        """Everything the stats page shows: all the days with some reading, and totals"""
        user = request.user
        today = self.get_today(request.query_params.get('today'))
        names = {str(pk): name for pk, name in Document.objects.accessible_to(user).values_list('pk', 'name')}
        return Response({
            'goal_minutes': user.daily_goal_minutes,
            'streak': ReadingDay.streak(user, today),
            'best_streak': ReadingDay.best_streak(user),
            'days': ReadingDaySerializer(user.reading_days.filter(date__lte=today), many=True).data,
            'book_highlights': user.book_highlights.count(),
            'bible_highlights': user.bible_highlights.count(),
            'notes': user.book_highlight_comments.count(),
            # Without the books that were deleted, or that the user can't open any more
            'books': [
                {'id': item.document_id, 'name': names[item.document_id], 'progress': item.progress_percentage}
                for item in user.reading_progress.order_by('-last_read_at') if item.document_id in names
            ],
        })

    @action(detail=False, methods=['post'])
    def goal(self, request):
        today = self.get_today(request.data.get('today'))
        user = request.user
        user.daily_goal_minutes = serializers.IntegerField(
            min_value=1, max_value=self.MAX_GOAL_MINUTES
        ).run_validation(request.data.get('minutes'))
        user.save(update_fields=['daily_goal_minutes'])
        user.reading_days.filter(date=today).update(goal_minutes=user.daily_goal_minutes)
        return self.summary(today)

class ReadingProgressViewSet(viewsets.ModelViewSet):
    """ViewSet for managing reading progress - supports both authenticated and anonymous users"""
    serializer_class = ReadingProgressSerializer
    permission_classes = [AllowAny]  # Allow both authenticated and anonymous users
    
    def get_queryset(self):
        document_id = self.request.query_params.get('document_id')
        
        # Handle both authenticated and anonymous users
        if self.request.user.is_authenticated:
            queryset = ReadingProgress.objects.filter(user=self.request.user)
        else:
            # Use session key for anonymous users
            session_key = self.request.session.session_key
            if not session_key:
                self.request.session.create()
                session_key = self.request.session.session_key
            queryset = ReadingProgress.objects.filter(session_key=session_key)
        
        if document_id:
            queryset = queryset.filter(document_id=document_id)
        
        return queryset.order_by('-last_read_at')
    
    def create(self, request, *args, **kwargs):
        # Update existing progress or create new one
        document_id = request.data.get('document_id')
        
        # The reader only knows it once the whole book has loaded
        percentage = {}
        if request.data.get('read_percentage') is not None:
            field = serializers.IntegerField(min_value=0, max_value=100)
            percentage = {'read_percentage': field.run_validation(request.data['read_percentage'])}
        
        if request.user.is_authenticated:
            # Authenticated user
            progress, created = ReadingProgress.objects.update_or_create(
                user=request.user,
                document_id=document_id,
                defaults={
                    'current_chapter': request.data.get('current_chapter', 1),
                    'scroll_position': request.data.get('scroll_position', 0),
                    'total_chapters': request.data.get('total_chapters', 1),
                    'reading_time_minutes': request.data.get('reading_time_minutes', 0),
                    **percentage,
                }
            )
        else:
            # Anonymous user - use session
            if not request.session.session_key:
                request.session.create()
            
            progress, created = ReadingProgress.objects.update_or_create(
                session_key=request.session.session_key,
                document_id=document_id,
                defaults={
                    'current_chapter': request.data.get('current_chapter', 1),
                    'scroll_position': request.data.get('scroll_position', 0),
                    'total_chapters': request.data.get('total_chapters', 1),
                    'reading_time_minutes': request.data.get('reading_time_minutes', 0),
                    **percentage,
                }
            )
        
        serializer = self.get_serializer(progress)
        status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        
        return Response(serializer.data, status=status_code)

# CSRF Token endpoint
from rest_framework.decorators import api_view, permission_classes
from django.http import JsonResponse
from django.middleware.csrf import get_token

@api_view(['GET'])
@permission_classes([AllowAny])
def get_csrf_token(request):
    """Provide CSRF token for frontend"""
    return JsonResponse({'csrfToken': get_token(request)})