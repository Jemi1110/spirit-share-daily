"""
URL configuration for bibly_backend project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from api.bible_proxy import bible_api
from api.document_links import document_cover, document_file, note_audio
from api.translation import translate_texts
from api.views import home, get_csrf_token  # Import the home view and csrf token

urlpatterns = [
    path('', home, name='home'),  # Add this for the root path
    path('admin/', admin.site.urls),
    path('api/document-files/<str:signature>/', document_file, name='document-file'),
    path('api/document-covers/<str:signature>/', document_cover, name='document-cover'),
    path('api/note-audio/<str:signature>/', note_audio, name='note-audio'),
    path('api/bible-api/<path:path>', bible_api, name='bible-api'),
    path('api/translate/', translate_texts, name='translate'),
    path('api/', include('api.urls')),
    path('panel/api/', include('api.urls')),  # Panel API route (avoids admin middleware)
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
]

if settings.DEBUG:
    # Only images and posts: the documents are private, see api/document_links.py
    for folder in ('avatars', 'banners', 'posts', 'blogs', 'partners', 'series'):
        urlpatterns += static(f'{settings.MEDIA_URL}{folder}/', document_root=settings.MEDIA_ROOT / folder)
