from django.db import migrations

TITLE = 'Cerca, aunque estemos lejos'
DESCRIPTION = (
    'Cinco días para leer la Biblia en compañía. Cada día tiene un pasaje corto, una reflexión y algo pequeño para '
    'hacer con otra persona. Puedes leerlo solo, pero está pensado para dos.'
)

# (title, book, chapter, verses, text)
DAYS = [
    ('Ganas de verse', 'ROM', 1, '11-12', '''Pablo le escribe a una comunidad que todavía no ha visitado. Podría empezar por lo que piensa enseñarles, pero antes les dice algo más sencillo: tiene muchas ganas de verlos.

Y explica para qué. Quiere darles ánimo, y enseguida añade que también espera recibirlo. El ánimo irá en las dos direcciones: la fe de ellos le hará bien a él, y la de él a ellos.

Llama la atención que lo diga Pablo. Había viajado, enseñado y sufrido mucho, y aun así no se presenta como alguien que solo tiene cosas para dar. Necesita a los demás, y lo escribe sin vergüenza.

A veces creemos que para acompañar a alguien en la fe hay que saber mucho o estar en un buen momento. Este pasaje sugiere otra cosa: basta con acercarse con lo que uno tiene y dejar que el otro también dé.

PARA HOY
Piensa en una persona con la que te gustaría leer estos días. Escríbele e invítala. No hace falta explicar mucho: «¿Leemos esto juntos?» es suficiente.

ORACIÓN
Señor, gracias por las personas que me han dado ánimo sin saberlo. Enséñame a dar y también a recibir. Amén.'''),
    ('Dos es mejor que uno', 'ECC', 4, '9-12', '''Eclesiastés no es un libro que adorne las cosas. Mira de frente el cansancio, la injusticia y lo poco que duran muchos esfuerzos. Por eso pesa tanto que, en medio de todo eso, se detenga a decir que es mejor ser dos que uno.

Sus razones son muy concretas. Si uno cae, el otro lo levanta. Si hace frío, se dan calor. Si alguien los ataca, resisten mejor. No habla de grandes amistades de película, sino de tener a alguien cerca cuando el camino se pone difícil.

El texto no dice que quien va acompañado no se cae. Da por hecho que habrá caídas. La diferencia está en quién se da cuenta y extiende la mano.

La distancia complica algunas de estas cosas, pero no todas. Una llamada a tiempo levanta. Un mensaje que dice «hoy oré por ti» da calor, aunque llegue desde otra ciudad.

PARA HOY
Pregúntale a alguien cómo está de verdad, y espera la respuesta. Si quien se ha caído eres tú, cuéntaselo a una persona de confianza.

ORACIÓN
Dios, tú sabes quién camina hoy sin compañía. Ayúdame a verlo y a acercarme. Y cuando me toque a mí, dame humildad para dejarme levantar. Amén.'''),
    ('¿Entiendes lo que lees?', 'ACT', 8, '26-35', '''Un funcionario etíope vuelve a casa desde Jerusalén. Va sentado en su carro, leyendo al profeta Isaías en voz alta. Felipe se acerca, lo oye y le pregunta si entiende lo que está leyendo.

La respuesta es preciosa por lo honesta: ¿cómo voy a entenderlo, si nadie me lo explica? Era una persona importante, con un cargo alto. Pudo haber fingido. En cambio, invitó a Felipe a subir y sentarse a su lado.

Lo que sigue es una conversación. El etíope pregunta y Felipe empieza por ahí, justo por el pasaje que el otro tenía delante, y desde ese lugar le habla de Jesús. No le cambia el tema ni le reprocha lo que no sabe.

Leer acompañados se parece a eso: alguien se anima a decir «no entiendo», y alguien se sienta al lado. Unos días nos toca ser quien pregunta, y otros, quien acompaña.

PARA HOY
Busca en el pasaje una frase que no entiendas o que te sorprenda. Subráyala y deja tu pregunta en una nota para que otra persona la vea. No hace falta tener la respuesta.

ORACIÓN
Señor, quítame el miedo a decir que no entiendo. Pon a mi lado a quien me ayude, y hazme buena compañía para quien pregunta. Amén.'''),
    ('Una palabra que vive en casa', 'COL', 3, '16', '''Pablo les pide a los colosenses que la palabra de Cristo habite entre ellos con abundancia. El verbo es de casa: no habla de una visita rápida, sino de alguien que se instala y vive ahí.

Después dice cómo ocurre. Se enseñan y se aconsejan unos a otros, con sabiduría, y cantan con gratitud. Es algo que pasa entre varios. Cada quien pone algo: uno trae una enseñanza, otro un consejo, otro una canción.

Eso quita un peso de encima. No tienes que sacarle todo a un pasaje por tu cuenta. Quizá la frase que tú pasaste por alto es la que más le habló a otra persona, y al leer su nota la descubres también.

Y hay un detalle que conviene no perder: la gratitud. Se puede hablar mucho de la Biblia para tener razón. Pablo imagina otra clase de conversación, una en la que se aprende dando gracias.

PARA HOY
Comparte con alguien una frase de la Biblia que te haya hecho bien, y cuéntale por qué en dos líneas. Luego pregúntale por la suya.

ORACIÓN
Jesús, que tu palabra no esté de paso en mi vida. Que viva en mi casa, en mis conversaciones y en mi manera de tratar a los demás. Amén.'''),
    ('Más que papel y tinta', '2JN', 1, '12', '''La segunda carta de Juan es muy corta; se lee en un par de minutos. Casi al final, el autor confiesa que tiene mucho más que decir, pero que prefiere no hacerlo con papel y tinta. Espera ir a verlos y hablar cara a cara, para que la alegría sea completa.

Es una despedida que cualquiera que tenga lejos a alguien querido entiende enseguida. Escribir ayuda, y mucho: por eso escribió. Pero no reemplaza el abrazo ni la mesa compartida.

Las dos cosas caben en el mismo versículo. La carta no estorba al encuentro, lo prepara. Mientras tanto, mantiene vivo el cariño.

Las notas que dejas al margen de un libro son algo así. Le dicen al otro: pasé por aquí y pensé en ti. Son buenas, y a la vez apuntan a algo mejor, que es verse.

PARA HOY
Llama a la persona con la que has leído estos días, o ponle fecha a un encuentro. Cuéntense qué pasaje se queda con cada uno, y elijan qué leer después.

ORACIÓN
Padre, gracias por quienes están cerca aunque vivan lejos. Cuida nuestros afectos, y danos pronto la alegría de vernos. Amén.'''),
]


def create_series(apps, schema_editor):
    """A draft: it's reviewed, changed and published in the admin"""
    partner = apps.get_model('api', 'Partner').objects.filter(name='Strahan').first()
    if not partner:
        return
    SeriesDay = apps.get_model('api', 'SeriesDay')
    series = apps.get_model('api', 'Series').objects.create(
        partner=partner, title=TITLE, description=DESCRIPTION, is_published=False
    )
    SeriesDay.objects.bulk_create(
        SeriesDay(series=series, number=number, title=title, book=book, chapter=chapter, verses=verses, content=content)
        for number, (title, book, chapter, verses, content) in enumerate(DAYS, start=1)
    )


class Migration(migrations.Migration):
    dependencies = [('api', '0019_strahan_partner')]

    operations = [migrations.RunPython(create_series, migrations.RunPython.noop)]
