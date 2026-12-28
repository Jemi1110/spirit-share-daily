"""Choosing a new password through a link sent by email."""
import hashlib
import logging
from threading import Thread

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_decode, urlsafe_base64_encode
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

logger = logging.getLogger(__name__)
User = get_user_model()


class PerEmailThrottle(SimpleRateThrottle):
    """So nobody fills someone's inbox. Each server process counts its own"""
    rate = '3/hour'

    def get_cache_key(self, request, view):
        email = str(request.data.get('email', '')).strip().lower()
        return f'password-reset-{hashlib.sha256(email.encode()).hexdigest()}'


def send_link(user_pk, username, email, link):
    try:
        send_mail('Elige una contraseña nueva', '\n'.join([
            f'Hola, {username}:', '', 'Abre este enlace para elegir una contraseña nueva en Strahan:', '', link, '',
            'Funciona una sola vez, durante una hora. Si no lo pediste tú, ignora este correo: tu contraseña sigue igual.',
        ]), None, [email])
    except Exception:
        logger.exception('Could not email the password link to user %s', user_pk)


class PasswordResetView(APIView):
    """Emails the link. The answer is the same whether or not there is an account with that email"""
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [PerEmailThrottle]

    def post(self, request):
        if not settings.EMAIL_HOST or not settings.DEFAULT_FROM_EMAIL:
            return Response({'detail': 'This server cannot send emails.'}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        email = serializers.EmailField().run_validation(request.data.get('email'))
        for user in User.objects.filter(email__iexact=email, is_active=True):
            uid, token = urlsafe_base64_encode(force_bytes(user.pk)), default_token_generator.make_token(user)
            # After the #, so it stays out of the logs of the web server
            link = f'{settings.APP_URL}/reset-password#{uid}/{token}'
            # In the background: waiting for the email would tell that the account exists
            Thread(target=send_link, args=(user.pk, user.username, user.email, link)).start()
        return Response(status=status.HTTP_204_NO_CONTENT)


class PasswordResetConfirmView(APIView):
    """410 if the link no longer works, 400 if the password is too weak"""
    authentication_classes = []
    permission_classes = [AllowAny]

    def get_user(self, uid, token):
        try:
            user = User.objects.get(pk=urlsafe_base64_decode(str(uid)).decode(), is_active=True)
        except (User.DoesNotExist, ValueError, OverflowError):
            return None
        return user if default_token_generator.check_token(user, str(token)) else None

    def post(self, request):
        user = self.get_user(request.data.get('uid'), request.data.get('token'))
        if not user:
            return Response({'detail': 'This link no longer works.'}, status=status.HTTP_410_GONE)
        password = str(request.data.get('password') or '')
        try:
            validate_password(password, user)
        except ValidationError as error:
            raise serializers.ValidationError({'password': error.messages})
        user.set_password(password)
        user.save(update_fields=['password'])
        return Response(status=status.HTTP_204_NO_CONTENT)
