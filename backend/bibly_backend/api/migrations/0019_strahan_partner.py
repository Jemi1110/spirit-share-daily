from django.db import migrations


def create_strahan(apps, schema_editor):
    apps.get_model('api', 'Partner').objects.get_or_create(
        name='Strahan', defaults={'about': 'Lecturas y devocionales del equipo de Strahan, para leer en compañía.'}
    )


class Migration(migrations.Migration):
    dependencies = [('api', '0018_partners_and_series')]

    operations = [migrations.RunPython(create_strahan, migrations.RunPython.noop)]
