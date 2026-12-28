import uuid

from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from .bible_canon import CHAPTERS
from .document_links import get_audio_link, get_cover_link, get_document_link
from .models import (
    Audience, BiblePlan, Meeting, MeetingAnswer, MeetingQuestion, BibleHighlight, BibleHighlightComment, BibleVersion, Bookmark, PinnedBook, Verse, Highlight, Devotional, StudyMaterial, Document,
    PrayerRequest, Post, Comment, Blog, BookHighlight, BookHighlightComment,
    Partner, ReadingDay, ReadingGroup, ReadingPlan, ReadingProgress, Series, SeriesDay, Shelf
)

User = get_user_model()

class UserSerializer(serializers.ModelSerializer):
    followers_count = serializers.SerializerMethodField()
    following_count = serializers.SerializerMethodField()
    
    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'email_notices', 'bio', 'avatar', 'banner', 'favorite_author',
            'followers_count', 'following_count'
        ]
        read_only_fields = ['id', 'avatar', 'banner']  # The pictures have their own endpoints, which draw them again
    
    def get_followers_count(self, obj):
        return obj.followers.count()
    
    def get_following_count(self, obj):
        return obj.following.count()

class PublicUserSerializer(UserSerializer):
    """What goes with everything a user shares. Never the email"""
    class Meta(UserSerializer.Meta):
        fields = [field for field in UserSerializer.Meta.fields if field not in ('email', 'email_notices', 'banner', 'favorite_author')]

class PublicProfileSerializer(UserSerializer):
    """What other people see on someone's profile: everything except the email"""
    class Meta(UserSerializer.Meta):
        fields = [field for field in UserSerializer.Meta.fields if field not in ('email', 'email_notices')]

class PinnedBooksSerializer(serializers.Serializer):
    documents = serializers.ListField(child=serializers.UUIDField(), max_length=PinnedBook.MAX_BOOKS, required=False)
    visibility = serializers.ChoiceField(choices=Audience.choices, required=False)

class UserRegistrationSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True)
    
    class Meta:
        model = User
        fields = ['username', 'email', 'password']
    
    def create(self, validated_data):
        user = User.objects.create_user(**validated_data)
        return user

class BibleVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = BibleVersion
        fields = '__all__'
        read_only_fields = ['id', 'owner', 'created_at']

class VerseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Verse
        fields = '__all__'
        read_only_fields = ['id']
    
    def validate_bible_version(self, bible_version):
        if bible_version.owner != self.context['request'].user:
            raise serializers.ValidationError('Only the owner can add verses to this Bible version.')
        return bible_version

class HighlightSerializer(serializers.ModelSerializer):
    verse_text = serializers.CharField(source='verse.text', read_only=True)
    
    class Meta:
        model = Highlight
        fields = '__all__'
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']

def includes_reader(serializer, people):
    """Whether whoever is asking is one of those people"""
    request = serializer.context.get('request')
    return bool(request and request.user.is_authenticated and request.user in people.all())

class PartnerSerializer(serializers.ModelSerializer):
    can_publish = serializers.SerializerMethodField()

    class Meta:
        model = Partner
        fields = ['id', 'name', 'about', 'website', 'logo', 'can_publish']

    def get_can_publish(self, obj):
        return includes_reader(self, obj.members)

class SeriesSerializer(serializers.ModelSerializer):
    partner = PartnerSerializer(read_only=True)
    day_count = serializers.SerializerMethodField()
    read_count = serializers.SerializerMethodField()

    class Meta:
        model = Series
        fields = ['id', 'title', 'description', 'cover', 'partner', 'day_count', 'read_count']

    def get_day_count(self, obj):
        return len(obj.days.all())

    def get_read_count(self, obj):
        return sum(day.pk in self.context['read_days'] for day in obj.days.all())

class SeriesDaySerializer(serializers.ModelSerializer):
    is_read = serializers.SerializerMethodField()

    class Meta:
        model = SeriesDay
        fields = ['number', 'title', 'book', 'chapter', 'verses', 'content', 'is_read']

    def get_is_read(self, obj):
        return obj.pk in self.context['read_days']

class SeriesDetailSerializer(SeriesSerializer):
    days = SeriesDaySerializer(many=True, read_only=True)

    class Meta(SeriesSerializer.Meta):
        fields = SeriesSerializer.Meta.fields + ['days']

class WritingSerializer(serializers.ModelSerializer):
    """What devotionals and articles have in common. Says how many people said amen, but not who"""
    amen_count = serializers.SerializerMethodField()
    has_amen = serializers.SerializerMethodField()
    comment_count = serializers.SerializerMethodField()
    partner = serializers.SerializerMethodField()
    # In whose name it's published. Without it, in the name of the person
    partner_id = serializers.PrimaryKeyRelatedField(
        source='partner', queryset=Partner.objects.filter(is_active=True), write_only=True, required=False, allow_null=True,
        pk_field=serializers.UUIDField()
    )

    def get_partner(self, obj):
        if obj.partner and obj.partner.is_active:
            return PartnerSerializer(obj.partner, context=self.context).data

    def validate_partner_id(self, partner):
        if partner and not includes_reader(self, partner.members):
            raise serializers.ValidationError('You cannot publish for this partner.')
        return partner

    def get_amen_count(self, obj):
        return len(obj.amen_by.all())

    def get_has_amen(self, obj):
        return includes_reader(self, obj.amen_by)

    def get_comment_count(self, obj):
        return len(obj.comments.all())

class DevotionalSerializer(WritingSerializer):
    user = PublicUserSerializer(read_only=True)
    verses = VerseSerializer(many=True, read_only=True)
    
    class Meta:
        model = Devotional
        exclude = ['amen_by']
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']

class StudyMaterialSerializer(serializers.ModelSerializer):
    class Meta:
        model = StudyMaterial
        fields = '__all__'
        read_only_fields = ['id', 'user', 'created_at']

class PrayerRequestSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)
    prayer_count = serializers.SerializerMethodField()
    has_prayed = serializers.SerializerMethodField()
    group_name = serializers.CharField(source='group.name', read_only=True, default=None)
    
    class Meta:
        model = PrayerRequest
        exclude = ['prayed_by']  # How many is enough: who did is theirs to tell
        read_only_fields = ['id', 'user', 'answered_at', 'created_at']
        extra_kwargs = {'description': {'required': False, 'allow_blank': True}}
    
    def validate(self, data):
        if not data.keys() & {'visibility', 'group'}:
            return data
        value = lambda field, default=None: data.get(field, getattr(self.instance, field, default))
        visibility = value('visibility', Audience.EVERYONE)
        group = value('group') if visibility == PrayerRequest.GROUP else None
        if visibility == PrayerRequest.GROUP and (
            not group or not group.members.filter(pk=self.context['request'].user.pk).exists()
        ):
            raise serializers.ValidationError({'group': 'Choose one of your groups.'})
        return {**data, 'visibility': visibility, 'group': group}
    
    def get_prayer_count(self, obj):
        return len(obj.prayed_by.all())

    def get_has_prayed(self, obj):
        return includes_reader(self, obj.prayed_by)

class CommentSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)
    
    class Meta:
        model = Comment
        fields = '__all__'
        read_only_fields = ['id', 'user', 'devotional', 'blog', 'created_at']
        extra_kwargs = {'content': {'max_length': 2000}}
    
    def validate_post(self, post):
        if post and not Post.objects.visible_to(self.context['request'].user).filter(pk=post.pk).exists():
            raise serializers.ValidationError('This post does not exist.')
        return post

class PostSerializer(serializers.ModelSerializer):
    user = PublicUserSerializer(read_only=True)
    likes_count = serializers.SerializerMethodField()
    comments_count = serializers.SerializerMethodField()
    comments = CommentSerializer(many=True, read_only=True)
    
    class Meta:
        model = Post
        fields = '__all__'
        read_only_fields = ['id', 'user', 'likes', 'created_at']
        extra_kwargs = {'content': {'max_length': 2000}}
    
    def get_likes_count(self, obj):
        return obj.likes.count()
    
    def get_comments_count(self, obj):
        return obj.comments.count()

class BlogSerializer(WritingSerializer):
    user = PublicUserSerializer(read_only=True)
    
    class Meta:
        model = Blog
        exclude = ['amen_by']
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']
class CoverSerializer(serializers.ModelSerializer):
    cover_url = serializers.SerializerMethodField()
    
    def get_cover_url(self, document):
        request = self.context.get('request')
        return get_cover_link(document, request) if document.cover and request else None

class DocumentSerializer(CoverSerializer):
    owner = PublicUserSerializer(read_only=True)
    collaborators = PublicUserSerializer(many=True, read_only=True)
    file_size_mb = serializers.ReadOnlyField()
    
    class Meta:
        model = Document
        fields = [
            'id', 'name', 'author', 'cover_url', 'description', 'file', 'file_type', 'file_size', 
            'file_size_mb', 'is_bible', 'is_public', 'owner', 'collaborators',
            'tags', 'parsed_content', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'file_type', 'file_size', 'is_bible', 'parsed_content', 'created_at', 'updated_at']
    
    def to_representation(self, document):
        data = super().to_representation(document)
        data['file'] = get_document_link(document, self.context['request']) if document.file else None
        return data

class MemberSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'avatar']

class GroupBookSerializer(CoverSerializer):
    owner = MemberSerializer(read_only=True)
    
    class Meta:
        model = Document
        fields = ['id', 'name', 'author', 'cover_url', 'owner']

class ShelfSerializer(serializers.ModelSerializer):
    books = serializers.SerializerMethodField()
    
    class Meta:
        model = Shelf
        fields = ['id', 'name', 'icon', 'books']
    
    def get_books(self, shelf):
        """Only the ones they can still open: they may have left the group that shared one"""
        accessible = Document.objects.accessible_to(self.context['request'].user)
        return [str(pk) for pk in accessible.filter(shelves=shelf).values_list('pk', flat=True)]

class BookmarkSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bookmark
        fields = [
            'id', 'document', 'chapter_number', 'position', 'bible_id', 'chapter_id', 'label', 'text', 'created_at'
        ]
        read_only_fields = ['id', 'created_at']
    
    def validate_document(self, document):
        if document and not Document.objects.accessible_to(self.context['request'].user).filter(pk=document.pk).exists():
            raise serializers.ValidationError('You cannot open this book.')
        return document
    
    def validate(self, data):
        is_in_bible = bool(data.get('bible_id') and data.get('chapter_id'))
        if data.get('document'):
            if data.get('bible_id') or data.get('chapter_id'):
                raise serializers.ValidationError('A bookmark is in a book or in the Bible, not in both.')
        elif not is_in_bible:
            raise serializers.ValidationError('Say the book, or the version and chapter of the Bible.')
        return data

class ReadingGroupSerializer(serializers.ModelSerializer):
    owner = MemberSerializer(read_only=True)
    members = MemberSerializer(many=True, read_only=True)
    books = GroupBookSerializer(many=True, read_only=True)
    
    class Meta:
        model = ReadingGroup
        fields = ['id', 'name', 'description', 'owner', 'members', 'books', 'invite_code', 'created_at']
        read_only_fields = ['id', 'invite_code', 'created_at']

class MeetingQuestionSerializer(serializers.ModelSerializer):
    id = serializers.UUIDField(required=False)  # Says which one is being changed
    answers = serializers.SerializerMethodField()
    
    class Meta:
        model = MeetingQuestion
        fields = ['id', 'text', 'answers']
    
    def get_answers(self, question):
        """The user's own and the shared ones. Who leads the group sees them all"""
        user, group = self.context['request'].user, question.meeting.group
        members = {member.pk for member in group.members.all()}
        return [
            MeetingAnswerSerializer(answer, context=self.context).data for answer in question.answers.all()
            if answer.user_id in members and (answer.user_id == user.pk or answer.is_shared or group.owner_id == user.pk)
        ]

class MeetingAnswerSerializer(serializers.ModelSerializer):
    user = MemberSerializer(read_only=True)
    
    class Meta:
        model = MeetingAnswer
        fields = ['user', 'text', 'is_shared']

class MeetingSerializer(serializers.ModelSerializer):
    group_name = serializers.CharField(source='group.name', read_only=True)
    questions = MeetingQuestionSerializer(many=True, required=False)
    
    class Meta:
        model = Meeting
        fields = ['id', 'group', 'group_name', 'starts_at', 'time_zone', 'place', 'reading', 'questions']
        read_only_fields = ['id']
        extra_kwargs = {'time_zone': {'write_only': True}}
    
    def validate_group(self, group):
        if self.instance and group != self.instance.group:
            raise serializers.ValidationError('A meeting cannot move to another group.')
        if group.owner != self.context['request'].user:
            raise serializers.ValidationError('Only who leads the group can do this.')
        return group
    
    def validate_questions(self, questions):
        if len(questions) > MeetingQuestion.MAX_QUESTIONS:
            raise serializers.ValidationError('Too many questions.')
        ids = [question['id'] for question in questions if 'id' in question]
        known = set(self.instance.questions.values_list('pk', flat=True)) if self.instance else set()
        if len(ids) != len(set(ids)) or not known.issuperset(ids):
            raise serializers.ValidationError('Unknown question.')
        return questions
    
    def save_questions(self, meeting, questions):
        """The ones that stay keep their answers"""
        meeting.questions.exclude(pk__in=[question['id'] for question in questions if 'id' in question]).delete()
        for order, question in enumerate(questions):
            if 'id' in question:
                meeting.questions.filter(pk=question['id']).update(text=question['text'], order=order)
            else:
                meeting.questions.create(text=question['text'], order=order)
    
    @transaction.atomic
    def create(self, data):
        questions = data.pop('questions', [])
        meeting = super().create(data)
        self.save_questions(meeting, questions)
        return meeting
    
    @transaction.atomic
    def update(self, meeting, data):
        questions = data.pop('questions', None)
        if any(field in data and data[field] != getattr(meeting, field) for field in ('starts_at', 'place')):
            data['announced_at'] = timezone.now()
        meeting = super().update(meeting, data)
        if questions is not None:
            self.save_questions(meeting, questions)
        return meeting

class GroupInvitationSerializer(serializers.ModelSerializer):
    """What someone with the invitation link can see before joining"""
    owner = MemberSerializer(read_only=True)
    member_count = serializers.IntegerField(source='members.count', read_only=True)
    is_member = serializers.SerializerMethodField()
    
    class Meta:
        model = ReadingGroup
        fields = ['id', 'name', 'description', 'owner', 'member_count', 'is_member']
    
    def get_is_member(self, group):
        return group.members.filter(pk=self.context['request'].user.pk).exists()

class BookHighlightCommentSerializer(serializers.ModelSerializer):
    MAX_AUDIO_BYTES = 5 * 1024 * 1024  # About 5 minutes

    audio = serializers.FileField(write_only=True, required=False)
    audio_url = serializers.SerializerMethodField()

    class Meta:
        model = BookHighlightComment
        fields = ['id', 'user', 'user_name', 'text', 'audio', 'audio_url', 'created_at']
        read_only_fields = ['id', 'user', 'user_name']

    def get_audio_url(self, comment):
        request = self.context.get('request')
        return get_audio_link(comment, request) if comment.audio and request else None

    def validate_audio(self, audio):
        if not (audio.content_type or '').startswith('audio/'):
            raise serializers.ValidationError('Only audio files.')
        if audio.size > self.MAX_AUDIO_BYTES:
            raise serializers.ValidationError('The voice note is too long.')
        return audio

    def validate(self, data):
        if not data.get('text', '').strip() and not data.get('audio') and not self.instance:
            raise serializers.ValidationError('Write something or record a voice note.')
        return data

class BibleHighlightCommentSerializer(BookHighlightCommentSerializer):
    user_name = serializers.CharField(source='user.username', read_only=True)

    class Meta:
        model = BibleHighlightComment
        fields = ['id', 'user', 'user_name', 'text', 'audio', 'audio_url', 'created_at']
        read_only_fields = ['id', 'user', 'user_name']

class BibleHighlightSerializer(serializers.ModelSerializer):
    comments = BibleHighlightCommentSerializer(many=True, read_only=True)
    user_name = serializers.CharField(source='user.username', read_only=True)
    group_name = serializers.CharField(source='group.name', read_only=True, default=None)

    class Meta:
        model = BibleHighlight
        fields = [
            'id', 'user', 'user_name', 'bible_id', 'chapter_id', 'reference', 'text', 'color', 'category',
            'start_offset', 'end_offset', 'visibility', 'group', 'group_name', 'created_at', 'comments',
        ]
        read_only_fields = ['user', 'user_name']

    def validate(self, data):
        highlight = self.instance

        def value(field, default=None):
            return data.get(field, getattr(highlight, field, default))

        if value('end_offset') <= value('start_offset'):
            raise serializers.ValidationError({'end_offset': 'Must be after start_offset.'})
        visibility = value('visibility', BookHighlight.PRIVATE)
        group = value('group') if visibility == BookHighlight.GROUP else None
        data['group'] = group
        user = self.context['request'].user
        if visibility == BookHighlight.GROUP and (not group or not group.members.filter(pk=user.pk).exists()):
            raise serializers.ValidationError({'group': 'You are not a member of this group.'})
        return data

class BookHighlightSerializer(serializers.ModelSerializer):
    comments = BookHighlightCommentSerializer(many=True, read_only=True)
    group_name = serializers.CharField(source='group.name', read_only=True, default=None)
    
    class Meta:
        model = BookHighlight
        fields = [
            'id', 'user', 'user_name', 'document_id', 'document_title',
            'chapter_number', 'chapter_title', 'highlighted_text', 
            'color', 'start_offset', 'end_offset', 'visibility', 'group', 'group_name',
            'created_at', 'updated_at', 'comments'
        ]
        read_only_fields = ['user', 'user_name']
    
    def validate_document_id(self, document_id):
        try:
            document = Document.objects.filter(pk=uuid.UUID(document_id))
        except ValueError:
            return document_id  # Not a stored document
        user = self.context['request'].user
        if document.exists() and not document.accessible_to(user).exists():
            raise serializers.ValidationError('You do not have access to this document.')
        return document_id

    def validate(self, data):
        highlight = self.instance
        if highlight and not data.keys() & {'visibility', 'group', 'document_id'}:
            return data
        
        def value(field, default=None):
            return data.get(field, getattr(highlight, field, default))
        
        user = self.context['request'].user
        visibility = value('visibility', BookHighlight.EVERYONE)
        group = value('group') if visibility == BookHighlight.GROUP else None
        data['group'] = group
        
        if visibility == BookHighlight.GROUP:
            if not group or not group.members.filter(pk=user.pk).exists():
                raise serializers.ValidationError({'group': 'You are not a member of this group.'})
            if value('document_id') not in [str(pk) for pk in group.books.values_list('pk', flat=True)]:
                raise serializers.ValidationError({'group': 'The group is not reading this book.'})
        
        # Other people wrote their comments for the audience the highlight had
        if highlight and (visibility, group) != (highlight.visibility, highlight.group):
            if highlight.comments.exclude(user=user).exists():
                raise serializers.ValidationError({'visibility': 'Other people have already commented.'})
        return data

class ReadingDaySerializer(serializers.ModelSerializer):
    class Meta:
        model = ReadingDay
        fields = ['date', 'seconds', 'is_goal_met']

class ReadingPlanSerializer(serializers.ModelSerializer):
    document_name = serializers.CharField(source='document.name', read_only=True)
    group_name = serializers.CharField(source='group.name', read_only=True, default=None)
    progress = serializers.SerializerMethodField()
    
    MAX_DAYS = 366
    
    class Meta:
        model = ReadingPlan
        fields = [
            'id', 'document', 'document_name', 'group', 'group_name',
            'start_date', 'end_date', 'start_percentage', 'progress'
        ]
        extra_kwargs = {'start_percentage': {'max_value': 99}}
        validators = []  # A new plan replaces the previous one instead of failing
    
    def get_progress(self, plan):
        """How much of the book the person asking has read"""
        progress = ReadingProgress.objects.filter(
            user=self.context['request'].user, document_id=str(plan.document_id)
        ).first()
        return progress.progress_percentage if progress else 0
    
    def validate(self, data):
        user = self.context['request'].user
        group = data.get('group')
        if group:
            if group.owner != user:
                raise serializers.ValidationError({'group': 'Only the owner can plan for the group.'})
            if not group.books.filter(pk=data['document'].pk).exists():
                raise serializers.ValidationError({'document': 'The group is not reading this book.'})
            data['start_percentage'] = 0  # Each member is at a different place
        elif not Document.objects.accessible_to(user).filter(pk=data['document'].pk).exists():
            raise serializers.ValidationError({'document': 'You do not have access to this document.'})
        
        days = (data['end_date'] - data['start_date']).days
        if not 0 <= days <= self.MAX_DAYS:
            raise serializers.ValidationError({'end_date': 'The plan has to last between a day and a year.'})
        return data

class BiblePlanSerializer(serializers.ModelSerializer):
    group_name = serializers.CharField(source='group.name', read_only=True)
    books = serializers.ListField(child=serializers.ChoiceField(choices=list(CHAPTERS)), allow_empty=False)
    read = serializers.SerializerMethodField()
    progress = serializers.SerializerMethodField()
    
    class Meta:
        model = BiblePlan
        fields = ['id', 'group', 'group_name', 'books', 'start_date', 'end_date', 'read', 'progress']
    
    def get_read(self, plan):
        """The chapters the person asking has read for this plan"""
        return list(plan.chapters_read.filter(user=self.context['request'].user).values_list('chapter_id', flat=True))
    
    def get_progress(self, plan):
        """How many chapters each member has read. Those who haven't begun aren't here"""
        rows = plan.chapters_read.filter(user__in=plan.group.members.all()).values('user').annotate(count=Count('pk'))
        return [{'user': row['user'], 'count': row['count']} for row in rows.order_by('user')]
    
    def validate_group(self, group):
        if self.instance and group != self.instance.group:
            raise serializers.ValidationError('A plan cannot move to another group.')
        if group.owner != self.context['request'].user:
            raise serializers.ValidationError('Only who leads the group can do this.')
        return group
    
    def validate_books(self, books):
        if len(books) != len(set(books)):
            raise serializers.ValidationError('A book is repeated.')
        return books
    
    def validate(self, data):
        start, end = (data.get(field) or getattr(self.instance, field) for field in ('start_date', 'end_date'))
        if not 0 <= (end - start).days <= ReadingPlanSerializer.MAX_DAYS:
            raise serializers.ValidationError({'end_date': 'The plan has to last between a day and a year.'})
        return data
    
    @transaction.atomic
    def update(self, plan, data):
        plan = super().update(plan, data)
        # What was read of the books that are no longer in the plan
        kept = Q()
        for book in plan.books:
            kept |= Q(chapter_id__startswith=f'{book}.')
        plan.chapters_read.exclude(kept).delete()
        return plan

class ReadingProgressSerializer(serializers.ModelSerializer):
    progress_percentage = serializers.ReadOnlyField()
    
    # Map frontend camelCase to backend snake_case
    documentId = serializers.CharField(source='document_id', write_only=True, required=False)
    userId = serializers.CharField(write_only=True, required=False)
    currentChapter = serializers.IntegerField(source='current_chapter', write_only=True, required=False)
    scrollPosition = serializers.IntegerField(source='scroll_position', write_only=True, required=False)
    totalChapters = serializers.IntegerField(source='total_chapters', write_only=True, required=False)
    readingTimeMinutes = serializers.IntegerField(source='reading_time_minutes', write_only=True, required=False)
    lastReadAt = serializers.DateTimeField(source='last_read_at', write_only=True, required=False)
    
    class Meta:
        model = ReadingProgress
        fields = [
            'id', 'document_id', 'current_chapter', 'scroll_position', 
            'total_chapters', 'reading_time_minutes', 'read_percentage', 'progress_percentage',
            'last_read_at', 'created_at', 'updated_at',
            # Frontend camelCase fields
            'documentId', 'userId', 'currentChapter', 'scrollPosition',
            'totalChapters', 'readingTimeMinutes', 'lastReadAt'
        ]
    
    def create(self, validated_data):
        # Handle both authenticated and anonymous users
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            validated_data['user'] = request.user
        else:
            # Use session key for anonymous users
            if request and hasattr(request, 'session'):
                if not request.session.session_key:
                    request.session.create()
                validated_data['session_key'] = request.session.session_key
        
        return super().create(validated_data)