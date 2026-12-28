import logging
from datetime import timedelta
from zoneinfo import ZoneInfo

from django.conf import settings
from django.core.mail import EmailMessage, get_connection
from django.core.management.base import BaseCommand, CommandError
from django.db.models import F, Q
from django.utils import timezone, translation
from django.utils.formats import date_format

from api.models import Meeting

logger = logging.getLogger(__name__)

# Time to correct a mistake before everyone hears of it
WAIT = timedelta(minutes=5)


def format_start(meeting):
    """'sábado 2 de enero, 19:30 (hora de Bogota)', in the time zone of who leads the group"""
    try:
        zone = ZoneInfo(meeting.time_zone or 'UTC')
    except (OSError, KeyError, ValueError):  # Not one that this computer knows
        zone = ZoneInfo('UTC')
    with translation.override('es'):
        start = date_format(meeting.starts_at.astimezone(zone), r'l j \d\e F, H:i')
    return f"{start} (hora de {zone.key.split('/')[-1].replace('_', ' ')})"


def write_email(meeting, user, is_reminder):
    group = ' '.join(meeting.group.name.split())  # A line break is not valid in a subject
    title = f'Recordatorio: reunión de {group}' if is_reminder else f'Reunión de {group}'
    lines = [f'Hola, {user.username}:', '', f'{title}.', '', f'Cuándo: {format_start(meeting)}']
    if meeting.place:
        lines.append(f'Dónde: {meeting.place}')
    if meeting.reading:
        lines.append(f'Qué leer antes: {meeting.reading}')
    lines += [
        '', f'Ver la reunión y sus preguntas: {settings.APP_URL}/groups/{meeting.group_id}#reunion',
        '', '--', f'Para no recibir estos correos, apágalos en Editar perfil: {settings.APP_URL}/profile?editar=1',
    ]
    return title, '\n'.join(lines)


class Command(BaseCommand):
    help = 'Emails the members of each group about its new meetings and, the day before, reminds them. Run it every few minutes.'

    def handle(self, *args, **options):
        if not settings.EMAIL_HOST:
            self.stdout.write('EMAIL_HOST is not set: no emails are sent.')
            return
        if not settings.DEFAULT_FROM_EMAIL:
            raise CommandError('Set EMAIL_FROM to an address verified at your email provider.')

        now = timezone.now()
        coming = Meeting.objects.filter(starts_at__gt=now, announced_at__lte=now - WAIT).select_related('group')
        not_yet = lambda field: Q(**{f'{field}__isnull': True}) | ~Q(**{field: F('announced_at')})
        new = list(coming.filter(not_yet('emailed_for')))
        # Whoever hears of it on the last day needs no reminder
        soon = list(coming.filter(
            not_yet('reminded_for'), starts_at__lte=now + Meeting.REMINDER, announced_at__lt=F('starts_at') - Meeting.REMINDER
        ).exclude(pk__in=[meeting.pk for meeting in new]))
        if not new and not soon:
            return

        # Fails here if the server or the password are wrong. Nothing is marked, so the next run tries again
        with get_connection() as connection:
            for meeting in new:
                # An announcement that comes out this late is the reminder too
                fields = ['emailed_for', 'reminded_for'] if meeting.starts_at <= now + Meeting.REMINDER else ['emailed_for']
                self.send(connection, meeting, fields, is_reminder=False)
            for meeting in soon:
                self.send(connection, meeting, ['reminded_for'], is_reminder=True)

    def send(self, connection, meeting, fields, is_reminder):
        # Marked first: if this stops halfway, better a missing email than the same one every five minutes
        previous = {field: getattr(meeting, field) for field in fields}
        Meeting.objects.filter(pk=meeting.pk).update(**{field: meeting.announced_at for field in fields})
        sent = failed = 0
        people = meeting.group.members.filter(is_active=True, email_notices=True).exclude(pk=meeting.group.owner_id)
        for user in people:
            subject, body = write_email(meeting, user, is_reminder)
            try:
                EmailMessage(subject, body, to=[user.email], connection=connection).send()
                sent += 1
            except Exception:
                logger.exception('Could not email user %s about meeting %s', user.pk, meeting.pk)
                failed += 1
        if failed and not sent:
            Meeting.objects.filter(pk=meeting.pk).update(**previous)
        self.stdout.write(f'Meeting {meeting.pk}: {sent} sent, {failed} failed.')
