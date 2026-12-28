from django.urls import path, include

from rest_framework.routers import DefaultRouter
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from .password_reset import PasswordResetConfirmView, PasswordResetView
from .views import (
    UserViewSet, ActivityViewSet, BibleChapterReadViewSet, BibleHighlightCommentViewSet, BibleHighlightViewSet, DevotionalDayViewSet, FriendshipViewSet, NotificationViewSet, BibleVersionViewSet, VerseViewSet, HighlightViewSet,
    DevotionalViewSet, StudyMaterialViewSet, DocumentViewSet, PrayerRequestViewSet,
    PostViewSet, CommentViewSet, BlogViewSet, CustomTokenObtainPairView,
    BookHighlightViewSet, BookHighlightCommentViewSet, BookmarkViewSet, BiblePlanViewSet, MeetingViewSet, ReadingGroupViewSet, ReadingPlanViewSet, ReadingTimeViewSet,
    ReadingProgressViewSet, LibraryViewSet, ShelfViewSet, PartnerViewSet, SeriesViewSet, get_csrf_token
)

router = DefaultRouter()
router.register(r'accounts', UserViewSet)  # Changed from 'users' to 'accounts'
router.register(r'bible/versions', BibleVersionViewSet)
router.register(r'verses', VerseViewSet)
router.register(r'highlights', HighlightViewSet)
router.register(r'bible-highlights', BibleHighlightViewSet, basename='bible-highlight')
router.register(r'bible-highlight-comments', BibleHighlightCommentViewSet, basename='bible-highlight-comment')
router.register(r'friends', FriendshipViewSet, basename='friend')
router.register(r'devotional-day', DevotionalDayViewSet, basename='devotional-day')
router.register(r'activity', ActivityViewSet, basename='activity')
router.register(r'notifications', NotificationViewSet, basename='notification')
router.register(r'bible-chapters', BibleChapterReadViewSet, basename='bible-chapter')
router.register(r'devotionals', DevotionalViewSet)
router.register(r'partners', PartnerViewSet)
router.register(r'series', SeriesViewSet)
router.register(r'materials', StudyMaterialViewSet)
router.register(r'documents', DocumentViewSet)
router.register(r'library', LibraryViewSet, basename='library')
router.register(r'shelves', ShelfViewSet, basename='shelf')
router.register(r'bookmarks', BookmarkViewSet, basename='bookmark')
router.register(r'prayers', PrayerRequestViewSet)
router.register(r'posts', PostViewSet)
router.register(r'comments', CommentViewSet)
router.register(r'blogs', BlogViewSet)
router.register(r'book-highlights', BookHighlightViewSet)
router.register(r'book-highlight-comments', BookHighlightCommentViewSet)
router.register(r'groups', ReadingGroupViewSet, basename='group')
router.register(r'meetings', MeetingViewSet, basename='meeting')
router.register(r'bible-plans', BiblePlanViewSet, basename='bible-plan')
router.register(r'plans', ReadingPlanViewSet, basename='plan')
router.register(r'reading-time', ReadingTimeViewSet, basename='reading-time')
router.register(r'reading-progress', ReadingProgressViewSet, basename='reading-progress')

urlpatterns = [
    path('auth/login/', CustomTokenObtainPairView.as_view(), name='token_obtain_pair'),
    path('auth/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('auth/password-reset/', PasswordResetView.as_view(), name='password-reset'),
    path('auth/password-reset/confirm/', PasswordResetConfirmView.as_view(), name='password-reset-confirm'),
    path('csrf/', get_csrf_token, name='csrf-token'),
    path('', include(router.urls)),
]
