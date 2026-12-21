import uuid

from django.core.files.base import ContentFile
from django.db import migrations

from api.epub import read_epub


def read_details(apps, schema_editor):
    """The books uploaded before get their title, author and cover too"""
    Document = apps.get_model('api', 'Document')
    for document in Document.objects.filter(file_type='epub', cover='').defer('parsed_content').iterator():
        try:
            with document.file.open('rb') as file:
                details = read_epub(file)
        except (OSError, ValueError):  # The file is gone
            continue
        # Only names that are still the name of the file
        if details.title and document.name.lower().endswith('.epub'):
            document.name = details.title[:255]
        document.author = document.author or details.author[:255]
        if details.cover:
            document.cover.save(f'{uuid.uuid4().hex}.jpg', ContentFile(details.cover), save=False)
        document.save(update_fields=['name', 'author', 'cover'])


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0014_library'),
    ]

    operations = [
        migrations.RunPython(read_details, migrations.RunPython.noop),
    ]
