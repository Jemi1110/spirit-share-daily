import secrets
from datetime import timedelta

from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator, RegexValidator
from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone
import uuid

from .bible_books import BOOK_CHOICES, CHAPTER_COUNTS

class Audience(models.TextChoices):
    """Who can see something people put on their profile"""
    EVERYONE = 'everyone', 'Everyone'
    FRIENDS = 'friends', 'Only friends'
    PRIVATE = 'private', 'Only me'

class User(AbstractUser):
    """Extended User model"""
    bio = models.TextField(max_length=500, blank=True)
    avatar = models.ImageField(upload_to='avatars/', null=True, blank=True)
    banner = models.ImageField(upload_to='banners/', blank=True)  # The wide picture behind the photo
    favorite_author = models.CharField(max_length=120, blank=True)
    pinned_visibility = models.CharField(max_length=10, choices=Audience.choices, default=Audience.FRIENDS)
    daily_goal_minutes = models.PositiveSmallIntegerField(default=10)
    email_notices = models.BooleanField(default=True)  # Emails about the meetings of their groups
    followers = models.ManyToManyField('self', symmetrical=False, related_name='following', blank=True)
    
    USERNAME_FIELD = 'email'  # Use email for authentication
    REQUIRED_FIELDS = ['username']  # Username is still required but not for login
    
    # Override email to make it unique
    email = models.EmailField(unique=True)
    
    def __str__(self):
        return self.username

class BibleVersion(models.Model):
    """Bible version uploads"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    abbreviation = models.CharField(max_length=10)
    language = models.CharField(max_length=50, default='English')
    file = models.FileField(upload_to='bibles/', null=True, blank=True)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bible_versions')
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.name} ({self.abbreviation})"

class Verse(models.Model):
    """Individual Bible verses"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    bible_version = models.ForeignKey(BibleVersion, on_delete=models.CASCADE, related_name='verses')
    book = models.CharField(max_length=50)
    chapter = models.IntegerField()
    verse_number = models.IntegerField()
    text = models.TextField()
    
    class Meta:
        ordering = ['book', 'chapter', 'verse_number']
        unique_together = ['bible_version', 'book', 'chapter', 'verse_number']
    
    def __str__(self):
        return f"{self.book} {self.chapter}:{self.verse_number}"

class Highlight(models.Model):
    """User highlights and notes"""
    COLOR_CHOICES = [
        ('yellow', 'Yellow'),
        ('blue', 'Blue'),
        ('green', 'Green'),
        ('pink', 'Pink'),
        ('orange', 'Orange'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='highlights')
    verse = models.ForeignKey(Verse, on_delete=models.CASCADE, related_name='highlights')
    color = models.CharField(max_length=20, choices=COLOR_CHOICES, default='yellow')
    note = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"{self.user.username} - {self.verse}"

class Partner(models.Model):
    """An organization that publishes for everyone. Strahan itself is one, made by a migration"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField('nombre', max_length=100, unique=True)
    about = models.TextField('quiénes son', blank=True)
    website = models.URLField('página web', blank=True)
    logo = models.ImageField(upload_to='partners/', blank=True, help_text='Cuadrado, de 400 píxeles o más.')
    members = models.ManyToManyField(
        User, related_name='partners', blank=True, verbose_name='quiénes publican en su nombre',
        help_text='Al escribir en Comunidad podrán elegir publicar como este aliado.'
    )
    is_active = models.BooleanField('activo', default=True, help_text='Al desactivarlo se ocultan su página y sus planes.')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['name']
        verbose_name = 'aliado'
        verbose_name_plural = 'aliados'

    def __str__(self):
        return self.name

class SeriesQuerySet(models.QuerySet):
    def published(self):
        return self.filter(is_published=True, partner__is_active=True, days__isnull=False).distinct()

class Series(models.Model):
    """A devotional that lasts several days, made by a partner"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    partner = models.ForeignKey(Partner, on_delete=models.CASCADE, related_name='series', verbose_name='aliado')
    title = models.CharField('título', max_length=150)
    description = models.TextField('descripción', blank=True)
    cover = models.ImageField('portada', upload_to='series/', blank=True, help_text='Horizontal, de 1200 × 675 píxeles.')
    is_published = models.BooleanField('publicado', default=False, help_text='Mientras no lo marques, nadie más lo ve.')
    created_at = models.DateTimeField(auto_now_add=True)

    objects = SeriesQuerySet.as_manager()

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'plan devocional'
        verbose_name_plural = 'planes devocionales'

    def __str__(self):
        return self.title

class SeriesDay(models.Model):
    series = models.ForeignKey(Series, on_delete=models.CASCADE, related_name='days')
    number = models.PositiveSmallIntegerField('día', validators=[MinValueValidator(1)])
    title = models.CharField('título', max_length=150)
    book = models.CharField('libro de la Biblia', max_length=3, choices=BOOK_CHOICES, blank=True)
    chapter = models.PositiveSmallIntegerField('capítulo', null=True, blank=True)
    verses = models.CharField(
        'versículos', max_length=7, blank=True, help_text='Uno (16) o varios (1-6). Vacío, todo el capítulo.',
        validators=[RegexValidator(r'^\d{1,3}(-\d{1,3})?$', 'Escribe 16 o 1-6.')]
    )
    content = models.TextField('texto')
    read_by = models.ManyToManyField(User, related_name='series_days_read', blank=True, editable=False)

    class Meta:
        ordering = ['number']
        constraints = [models.UniqueConstraint(fields=['series', 'number'], name='one_text_per_series_day')]
        verbose_name = 'día'
        verbose_name_plural = 'días'

    def __str__(self):
        return f'Día {self.number}: {self.title}'

    def clean(self):
        if not self.book:
            if self.chapter or self.verses:
                raise ValidationError({'book': 'Elige el libro.'})
        elif not self.chapter:
            raise ValidationError({'chapter': 'Escribe el capítulo.'})
        elif self.chapter > CHAPTER_COUNTS[self.book]:
            raise ValidationError({'chapter': f'{self.get_book_display()} tiene {CHAPTER_COUNTS[self.book]} capítulos.'})

class Devotional(models.Model):
    """User-created devotionals"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    content = models.TextField()
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='devotionals')
    verses = models.ManyToManyField(Verse, related_name='devotionals', blank=True)
    amen_by = models.ManyToManyField(User, related_name='amen_devotionals', blank=True)
    partner = models.ForeignKey(Partner, on_delete=models.SET_NULL, related_name='devotionals', null=True, blank=True, verbose_name='aliado')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return self.title

class StudyMaterial(models.Model):
    """Uploaded study materials"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    file = models.FileField(upload_to='materials/', null=True, blank=True)
    link = models.URLField(blank=True)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='materials')
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return self.title

class DocumentQuerySet(models.QuerySet):
    def accessible_to(self, user):
        """Public documents, plus the ones the user owns, collaborates on or reads in a group"""
        if not user.is_authenticated:
            return self.filter(is_public=True)
        return self.filter(
            models.Q(owner=user) | models.Q(collaborators=user) | models.Q(is_public=True)
            | models.Q(reading_groups__members=user)
        ).distinct()

class Document(models.Model):
    """User uploaded documents (PDFs, EPUBs, XMLs, etc.)"""
    DOCUMENT_TYPES = [
        ('pdf', 'PDF Document'),
        ('epub', 'EPUB Book'),
        ('xml', 'XML Bible'),
        ('json', 'JSON Bible'),
        ('txt', 'Text File'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=255)
    author = models.CharField(max_length=255, blank=True)
    description = models.TextField(blank=True)
    file = models.FileField(upload_to='documents/%Y/%m/')
    cover = models.ImageField(upload_to='covers/', blank=True)  # Taken from the EPUB
    file_type = models.CharField(max_length=10, choices=DOCUMENT_TYPES)
    file_size = models.BigIntegerField()  # Size in bytes
    is_bible = models.BooleanField(default=False)
    is_public = models.BooleanField(default=False)
    
    # Collaboration
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='owned_documents')
    collaborators = models.ManyToManyField(User, related_name='shared_documents', blank=True)
    
    # Metadata
    tags = models.JSONField(default=list, blank=True)
    parsed_content = models.JSONField(null=True, blank=True)  # For Bible content
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    objects = DocumentQuerySet.as_manager()
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return self.name
    
    @property
    def file_size_mb(self):
        return round(self.file_size / (1024 * 1024), 2)

def new_invite_code():
    return secrets.token_urlsafe(16)

class ReadingGroup(models.Model):
    """People who read books together. The owner is always one of the members."""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=100)
    description = models.TextField(max_length=500, blank=True)
    owner = models.ForeignKey(User, on_delete=models.CASCADE, related_name='owned_reading_groups')
    members = models.ManyToManyField(User, related_name='reading_groups')
    books = models.ManyToManyField(Document, related_name='reading_groups', blank=True)
    invite_code = models.CharField(max_length=32, unique=True, default=new_invite_code, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return self.name
    
    def remove_member(self, user):
        """Their books go with them: nobody else could stop sharing them"""
        self.members.remove(user)
        self.remove_books(*self.books.filter(owner=user))
    
    def remove_books(self, *books):
        self.plans.filter(document__in=books).delete()
        self.books.remove(*books)
    
    def reset_invite_code(self):
        """Makes the previous invitation link stop working"""
        self.invite_code = new_invite_code()
        self.save(update_fields=['invite_code'])

class Meeting(models.Model):
    """When a reading group gets together, what to read before and what to think about"""
    REMINDER = timedelta(days=1)

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    group = models.ForeignKey(ReadingGroup, on_delete=models.CASCADE, related_name='meetings')
    starts_at = models.DateTimeField()
    place = models.CharField(max_length=300, blank=True)  # An address, or the link of a video call
    reading = models.CharField(max_length=200, blank=True)
    announced_at = models.DateTimeField(default=timezone.now)  # When its time or place last changed
    time_zone = models.CharField(max_length=64, blank=True)  # Of who leads, to write the time in the emails
    # The `announced_at` that was already emailed, so a new time or place is emailed again
    emailed_for = models.DateTimeField(null=True, editable=False)
    reminded_for = models.DateTimeField(null=True, editable=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['starts_at']

    def __str__(self):
        return f'{self.group} - {self.starts_at}'

class MeetingQuestion(models.Model):
    MAX_QUESTIONS = 10

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    meeting = models.ForeignKey(Meeting, on_delete=models.CASCADE, related_name='questions')
    text = models.CharField(max_length=300)
    order = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ['order']

    def __str__(self):
        return self.text

class MeetingAnswer(models.Model):
    """What a member thinks before the meeting. Only for who leads the group, unless it's shared"""
    question = models.ForeignKey(MeetingQuestion, on_delete=models.CASCADE, related_name='answers')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='meeting_answers')
    text = models.TextField(max_length=2000)
    is_shared = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']
        constraints = [models.UniqueConstraint(fields=['question', 'user'], name='one_answer_per_question')]

    def __str__(self):
        return f'{self.user} - {self.question}'

class BiblePlan(models.Model):
    """Some books of the Bible that a group reads between two dates, some chapters every day"""
    group = models.OneToOneField(ReadingGroup, on_delete=models.CASCADE, related_name='bible_plan')
    books = models.JSONField()  # In the order they're read, like ["MAT", "MRK"]
    start_date = models.DateField()
    end_date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['end_date']

    def __str__(self):
        return f'{self.group} - {self.end_date}'

class BiblePlanChapter(models.Model):
    """A chapter someone has read for a plan. Apart from BibleChapterRead, so what was read before can be read again"""
    plan = models.ForeignKey(BiblePlan, on_delete=models.CASCADE, related_name='chapters_read')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='plan_chapters_read')
    chapter_id = models.CharField(max_length=10)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['plan', 'user', 'chapter_id'], name='plan_chapter_once')]

    def __str__(self):
        return f'{self.user} - {self.chapter_id}'

class PrayerRequestQuerySet(models.QuerySet):
    def visible_to(self, user):
        shared = models.Q(visibility=Audience.EVERYONE)
        if not user.is_authenticated:
            return self.filter(shared)
        return self.filter(
            shared | models.Q(user=user)
            | models.Q(visibility=Audience.FRIENDS, user__in=Friendship.friends_of(user))
            # What someone asked a group for goes with them when they leave it
            | models.Q(visibility=PrayerRequest.GROUP, pk__in=PrayerRequest.objects.filter(
                group__in=user.reading_groups.all(), group__members=models.F('user')
            ))
        )

class PrayerRequest(models.Model):
    """Prayer requests"""
    GROUP = 'group'
    VISIBILITY_CHOICES = [*Audience.choices, (GROUP, 'One group')]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    description = models.TextField()
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='prayer_requests', null=True, blank=True)
    prayed_by = models.ManyToManyField(User, related_name='prayers_given', blank=True)
    visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default=Audience.EVERYONE)
    # If the group is deleted, only who asked keeps seeing it
    group = models.ForeignKey(
        ReadingGroup, on_delete=models.SET_NULL, related_name='prayer_requests', null=True, blank=True
    )
    is_answered = models.BooleanField(default=False)
    answered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    objects = PrayerRequestQuerySet.as_manager()
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return self.title

class PostQuerySet(models.QuerySet):
    def visible_to(self, user):
        shared = models.Q(visibility=Audience.EVERYONE)
        if not user.is_authenticated:
            return self.filter(shared)
        return self.filter(
            shared | models.Q(user=user) | models.Q(visibility=Audience.FRIENDS, user__in=Friendship.friends_of(user))
        )

class Post(models.Model):
    """Social media posts"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='posts', null=True, blank=True)
    content = models.TextField()
    image = models.ImageField(upload_to='posts/', null=True, blank=True)
    audio = models.FileField(upload_to='posts/audio/', null=True, blank=True)
    video = models.FileField(upload_to='posts/video/', null=True, blank=True)
    likes = models.ManyToManyField(User, related_name='liked_posts', blank=True)
    visibility = models.CharField(max_length=10, choices=Audience.choices, default=Audience.EVERYONE)
    created_at = models.DateTimeField(auto_now_add=True)
    
    objects = PostQuerySet.as_manager()
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.user.username} - {self.created_at}"

class Comment(models.Model):
    """Comments on posts, verses, devotionals or articles"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='comments')
    post = models.ForeignKey(Post, on_delete=models.CASCADE, related_name='comments', null=True, blank=True)
    verse = models.ForeignKey(Verse, on_delete=models.CASCADE, related_name='comments', null=True, blank=True)
    devotional = models.ForeignKey(Devotional, on_delete=models.CASCADE, related_name='comments', null=True, blank=True)
    blog = models.ForeignKey('Blog', on_delete=models.CASCADE, related_name='comments', null=True, blank=True)
    content = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['created_at']
    
    def __str__(self):
        return f"{self.user.username} - Comment"

class Blog(models.Model):
    """Long-form blog articles"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=200)
    content = models.TextField()
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='blogs', null=True, blank=True)
    image = models.ImageField(upload_to='blogs/', null=True, blank=True)
    amen_by = models.ManyToManyField(User, related_name='amen_blogs', blank=True)
    partner = models.ForeignKey(Partner, on_delete=models.SET_NULL, related_name='blogs', null=True, blank=True, verbose_name='aliado')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        ordering = ['-created_at']
    
    def __str__(self):
        return self.title

class BookHighlightQuerySet(models.QuerySet):
    def visible_to(self, user):
        """
        The user's own highlights, plus those on documents they can open that
        were shared with everyone or with one of their groups
        """
        # document_id is free text, so the UUIDs are compared as strings
        document_ids = [
            str(pk) for pk in Document.objects.accessible_to(user).values_list('pk', flat=True)
        ]
        shared = models.Q(visibility=BookHighlight.EVERYONE)
        if not user.is_authenticated:
            return self.filter(shared, document_id__in=document_ids)
        shared |= models.Q(visibility=BookHighlight.GROUP, group__in=user.reading_groups.all())
        return self.filter(models.Q(user=user) | (models.Q(document_id__in=document_ids) & shared))
    
    def shared_in(self, group):
        """What the members have shared, with the group or with everyone, about the group's books"""
        document_ids = [str(pk) for pk in group.books.values_list('pk', flat=True)]
        return self.filter(
            models.Q(visibility=BookHighlight.EVERYONE) | models.Q(visibility=BookHighlight.GROUP, group=group),
            document_id__in=document_ids,
            user__in=group.members.all(),
        )

class BookHighlight(models.Model):
    """Highlights for books/documents (separate from Bible highlights)"""
    COLOR_CHOICES = [
        ('yellow', 'Yellow'),
        ('blue', 'Blue'),
        ('green', 'Green'),
        ('pink', 'Pink'),
        ('orange', 'Orange'),
        ('purple', 'Purple'),
    ]
    
    EVERYONE = 'everyone'
    GROUP = 'group'
    PRIVATE = 'private'
    VISIBILITY_CHOICES = [
        (EVERYONE, 'Everyone who can open the book'),
        (GROUP, 'Members of a reading group'),
        (PRIVATE, 'Only the author'),
    ]
    
    id = models.CharField(max_length=255, primary_key=True)  # To match frontend IDs
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='book_highlights')
    user_name = models.CharField(max_length=255)  # Denormalized for performance
    
    # Document/Book info
    document_id = models.CharField(max_length=255, default='epub-book')
    document_title = models.CharField(max_length=500, default='EPUB Book')
    
    # Chapter/Location info
    chapter_number = models.IntegerField()
    chapter_title = models.CharField(max_length=500, blank=True)
    
    # Highlight content
    highlighted_text = models.TextField()
    color = models.CharField(max_length=20, choices=COLOR_CHOICES, default='yellow')
    
    # Who can see it, along with its comments. Without its group, only the author can
    visibility = models.CharField(max_length=10, choices=VISIBILITY_CHOICES, default=EVERYONE)
    group = models.ForeignKey(
        ReadingGroup, on_delete=models.SET_NULL, related_name='highlights', null=True, blank=True
    )
    
    # Position info (for precise location)
    start_offset = models.IntegerField(default=0)
    end_offset = models.IntegerField(default=0)
    
    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    objects = BookHighlightQuerySet.as_manager()
    
    class Meta:
        indexes = [
            models.Index(fields=['user', 'document_id']),
            models.Index(fields=['document_id', 'chapter_number']),
            models.Index(fields=['created_at']),
        ]
        ordering = ['-created_at']
    
    def __str__(self):
        return f"{self.user_name} - {self.document_title} Ch.{self.chapter_number}: {self.highlighted_text[:50]}..."

class BibleHighlightQuerySet(models.QuerySet):
    def visible_to(self, user):
        """The user's own highlights, those shared with everyone and those shared with their groups"""
        return self.filter(
            models.Q(user=user)
            | models.Q(visibility=BookHighlight.EVERYONE)
            | models.Q(visibility=BookHighlight.GROUP, group__in=user.reading_groups.all())
        )

class BibleHighlight(models.Model):
    """
    A passage highlighted in the Bible. Private unless its author shares it with a group or everyone.

    The text comes from an outside API or from a file, not from Verse, so it's saved along with its place.
    """
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bible_highlights')
    bible_id = models.CharField(max_length=100)
    chapter_id = models.CharField(max_length=100)
    reference = models.CharField(max_length=200)
    text = models.TextField()
    color = models.CharField(max_length=20, choices=BookHighlight.COLOR_CHOICES, default='yellow')
    category = models.CharField(max_length=30, blank=True)
    # Characters from the start of the chapter
    start_offset = models.PositiveIntegerField()
    end_offset = models.PositiveIntegerField()
    visibility = models.CharField(max_length=10, choices=BookHighlight.VISIBILITY_CHOICES, default=BookHighlight.PRIVATE)
    group = models.ForeignKey(
        'ReadingGroup', on_delete=models.SET_NULL, related_name='bible_highlights', null=True, blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    objects = BibleHighlightQuerySet.as_manager()

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user} - {self.reference}: {self.text[:50]}"

class BibleHighlightComment(models.Model):
    """A note on a Bible highlight: text, an emoji or a voice note"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    highlight = models.ForeignKey(BibleHighlight, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bible_highlight_comments')
    text = models.TextField(blank=True)
    audio = models.FileField(upload_to='notes/%Y/%m/', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at']

class BibleChapterRead(models.Model):
    """A chapter of the Bible someone has read, in any version"""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bible_chapters_read')
    chapter_id = models.CharField(max_length=100)  # Like "GEN.1", the same in every version
    read_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'chapter_id'], name='read_chapter_once')]
        ordering = ['-read_at']

    def __str__(self):
        return f"{self.user} - {self.chapter_id}"

class Friendship(models.Model):
    """A friend request. Once accepted, both are friends."""
    from_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='friend_requests_sent')
    to_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='friend_requests_received')
    accepted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['from_user', 'to_user'], name='one_friend_request')]

    def __str__(self):
        return f"{self.from_user} -> {self.to_user}{'' if self.accepted else ' (pending)'}"

    @staticmethod
    def friends_of(user):
        return User.objects.filter(
            models.Q(friend_requests_sent__to_user=user, friend_requests_sent__accepted=True)
            | models.Q(friend_requests_received__from_user=user, friend_requests_received__accepted=True)
        ).distinct()

    @staticmethod
    def companions_of(user):
        """Friends and people in the same reading groups: those who see what the user does"""
        return User.objects.filter(
            models.Q(pk__in=Friendship.friends_of(user)) | models.Q(reading_groups__in=user.reading_groups.all())
        ).exclude(pk=user.pk).distinct()

class DevotionalDay(models.Model):
    """Someone said they did their devotional that day. The date is theirs, not the server's."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='devotional_days')
    date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'date'], name='one_devotional_per_day')]
        ordering = ['-date']

class Nudge(models.Model):
    """A reminder to do the devotional or to read, from a friend or someone of the group"""
    class Kind(models.TextChoices):
        DEVOTIONAL = 'devotional'
        READING = 'reading'

    from_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='nudges_sent')
    to_user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='nudges_received')
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.DEVOTIONAL)
    date = models.DateField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['from_user', 'to_user', 'kind', 'date'], name='one_nudge_of_each_kind_per_day')]

class BookHighlightComment(models.Model):
    """Comments on book highlights"""
    id = models.CharField(max_length=255, primary_key=True)
    highlight = models.ForeignKey(BookHighlight, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='book_highlight_comments')
    user_name = models.CharField(max_length=255)
    text = models.TextField(blank=True)
    # A voice note, instead of or along with the text
    audio = models.FileField(upload_to='notes/%Y/%m/', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['created_at']
    
    def __str__(self):
        return f"Comment by {self.user_name} on {self.highlight.highlighted_text[:30]}..."

class ReadingProgress(models.Model):
    """Reading progress for documents - supports both authenticated and anonymous users"""
    # User identification (supports both authenticated and anonymous users)
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True, related_name='reading_progress')
    session_key = models.CharField(max_length=40, null=True, blank=True)
    
    # Progress data
    document_id = models.CharField(max_length=255)
    current_chapter = models.IntegerField(default=1)
    scroll_position = models.IntegerField(default=0)
    total_chapters = models.IntegerField(default=1)
    # Measured in words by the reader. Empty for progress saved before it existed
    read_percentage = models.PositiveSmallIntegerField(null=True, blank=True)
    reading_time_minutes = models.IntegerField(default=0)
    
    # Timestamps
    last_read_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        unique_together = [
            ['user', 'document_id'],
            ['session_key', 'document_id']
        ]
        indexes = [
            models.Index(fields=['user', 'document_id']),
            models.Index(fields=['session_key', 'document_id']),
            models.Index(fields=['last_read_at']),
        ]
        ordering = ['-last_read_at']
    
    def clean(self):
        from django.core.exceptions import ValidationError
        # Ensure either user or session_key is provided
        if not self.user and not self.session_key:
            raise ValidationError('Either user or session_key must be provided')
    
    def __str__(self):
        identifier = self.user.username if self.user else f"Session: {self.session_key[:8]}..."
        return f"{identifier} - {self.document_id} - Chapter {self.current_chapter}"

    @property
    def progress_percentage(self):
        if self.read_percentage is not None:
            return self.read_percentage
        if self.total_chapters == 0:
            return 0
        return round((self.current_chapter / self.total_chapters) * 100, 1)

class BookStatus(models.Model):
    """What someone said about a book. Without one, it comes from their reading progress"""
    WANT, READING, FINISHED = 'want', 'reading', 'finished'
    CHOICES = [(WANT, 'Want to read'), (READING, 'Reading'), (FINISHED, 'Finished')]
    ORDER = ['', WANT, READING, FINISHED]
    FINISHED_PERCENTAGE = 99  # The last pages are often credits
    
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='book_statuses')
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='statuses')
    status = models.CharField(max_length=10, choices=CHOICES)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'document'], name='one_status_per_book')]
    
    def __str__(self):
        return f'{self.user.username} - {self.document.name}: {self.status}'
    
    @classmethod
    def resolve(cls, chosen, progress):
        """Reading moves a book forward after they chose its status, but never back"""
        percentage = progress.progress_percentage if progress else 0
        read = cls.FINISHED if percentage >= cls.FINISHED_PERCENTAGE else cls.READING if percentage > 0 else ''
        if not chosen:
            return read
        has_read_since = progress is not None and progress.last_read_at > chosen.updated_at
        if has_read_since and cls.ORDER.index(read) > cls.ORDER.index(chosen.status):
            return read
        return chosen.status

class Shelf(models.Model):
    """A person's own way to sort their books. Nobody else sees it"""
    # Drawn by the app, in src/components/library/icons.ts
    ICONS = ['book', 'heart', 'star', 'sun', 'moon', 'coffee', 'sprout', 'flower', 'church', 'prayer', 'study', 'gift']
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='shelves')
    name = models.CharField(max_length=60)
    icon = models.CharField(max_length=20, choices=[(icon, icon) for icon in ICONS], default='book')
    books = models.ManyToManyField(Document, related_name='shelves', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['created_at']
    
    def __str__(self):
        return self.name

class PinnedBook(models.Model):
    """A book someone shows on their profile. `User.pinned_visibility` says to whom"""
    MAX_BOOKS = 5

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='pinned_books')
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='pinned_by')
    order = models.PositiveSmallIntegerField()

    class Meta:
        ordering = ['order']
        constraints = [models.UniqueConstraint(fields=['user', 'document'], name='pinned_once')]

    def __str__(self):
        return f'{self.user} - {self.document}'

class Bookmark(models.Model):
    """A place someone wants to go back to, in a book or in a chapter of the Bible. Nobody else sees it"""
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bookmarks')
    # In a book. The position goes from 0 to 1000, like the one in ReadingProgress
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='bookmarks', null=True, blank=True)
    chapter_number = models.PositiveIntegerField(default=0)
    position = models.PositiveSmallIntegerField(default=0, validators=[MaxValueValidator(1000)])
    # In the Bible
    bible_id = models.CharField(max_length=100, blank=True)
    chapter_id = models.CharField(max_length=100, blank=True)  # Like "GEN.1", the same in every version
    label = models.CharField(max_length=300)  # The title of the chapter, or "Juan 3"
    text = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'document', 'chapter_number', 'position'],
                condition=models.Q(document__isnull=False), name='one_bookmark_per_place',
            ),
            models.UniqueConstraint(
                fields=['user', 'chapter_id'],
                condition=models.Q(document__isnull=True), name='one_bookmark_per_bible_chapter',
            ),
        ]
    
    def __str__(self):
        return f'{self.user} - {self.label}'

class ReadingDay(models.Model):
    """How long someone read on a day. The date is the reader's, not the server's."""
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reading_days')
    date = models.DateField()
    seconds = models.PositiveIntegerField(default=0)
    # The goal they had that day, so changing it later doesn't rewrite the streak
    goal_minutes = models.PositiveSmallIntegerField()
    
    class Meta:
        constraints = [models.UniqueConstraint(fields=['user', 'date'], name='one_reading_day_per_date')]
        ordering = ['-date']
    
    def __str__(self):
        return f"{self.user} - {self.date}: {self.seconds // 60} min"
    
    @property
    def is_goal_met(self):
        return self.seconds >= self.goal_minutes * 60
    
    @classmethod
    def streak(cls, user, today):
        """Days in a row reaching the goal. Today only counts once it's reached, but doesn't break it."""
        met = {day.date for day in cls.objects.filter(user=user, date__lte=today) if day.is_goal_met}
        day = today if today in met else today - timedelta(days=1)
        count = 0
        while day in met:
            count += 1
            day -= timedelta(days=1)
        return count

    @classmethod
    def best_streak(cls, user):
        best = count = 0
        previous = None
        for day in cls.objects.filter(user=user).order_by('date'):
            if not day.is_goal_met:
                continue
            count = count + 1 if previous == day.date - timedelta(days=1) else 1
            previous = day.date
            best = max(best, count)
        return best

class ReadingPlanQuerySet(models.QuerySet):
    def visible_to(self, user):
        """The user's personal plans, and the plans of their groups"""
        return self.filter(
            models.Q(group=None, user=user, document__in=Document.objects.accessible_to(user))
            | models.Q(group__in=user.reading_groups.all())
        )

class ReadingPlan(models.Model):
    """Finish a book by a date, reading the same amount every day"""
    document = models.ForeignKey(Document, on_delete=models.CASCADE, related_name='plans')
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='reading_plans')
    group = models.ForeignKey(
        ReadingGroup, on_delete=models.CASCADE, related_name='plans', null=True, blank=True
    )  # Empty for personal plans
    start_date = models.DateField()
    end_date = models.DateField()
    # How much of the book was already read when the plan began
    start_percentage = models.PositiveSmallIntegerField(default=0)
    
    objects = ReadingPlanQuerySet.as_manager()
    
    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['group', 'document'], condition=models.Q(group__isnull=False), name='one_plan_per_group_book'
            ),
            models.UniqueConstraint(
                fields=['user', 'document'], condition=models.Q(group__isnull=True), name='one_personal_plan_per_book'
            ),
        ]
        ordering = ['end_date']
    
    def __str__(self):
        return f"{self.document} - {self.end_date}"


class Translation(models.Model):
    """A text translated automatically, kept so each one is asked for only once"""
    source_hash = models.CharField(max_length=64, primary_key=True)  # sha256 of language pair and text
    source = models.TextField()
    translated = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.source[:60]
