# Publicar Strahan en un VPS

Todo corre con Docker en un solo servidor:

- **Caddy** sirve la app, saca y renueva solo el certificado HTTPS y pasa `/api` y `/admin` a Django.
- **Django** corre con gunicorn. La base de datos (SQLite), los libros subidos y las notas de voz viven en el volumen `strahan-data`, que sobrevive a cada actualización.

## Lo que necesitas

- Un **VPS con Ubuntu 24.04**: 1 CPU y 2 GB de RAM alcanzan para empezar (Hetzner, DigitalOcean, Contabo, Azure con crédito de estudiante…).
- Un **dominio** o subdominio, por ejemplo `strahan.tudominio.com`.
- Tu clave de **API.Bible**.

## 1. Apuntar el dominio al servidor

En el panel de tu dominio crea un registro **A** con el nombre que quieras (por ejemplo `strahan`) y la **IP del VPS**. Puede tardar unos minutos en propagarse; compruébalo con:

```bash
ping strahan.tudominio.com
```

## 2. Preparar el servidor (una sola vez)

Entra por SSH (`ssh root@IP-DEL-VPS`) y ejecuta:

```bash
# Docker
curl -fsSL https://get.docker.com | sh

# Firewall: solo SSH y la web
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw --force enable
```

## 3. Bajar el proyecto y configurarlo

```bash
git clone https://github.com/Jemi1110/spirit-share-daily.git strahan
cd strahan
cp .env.example .env
nano .env
```

Rellena las tres variables:

```
BIBLE_API_KEY=tu-clave-de-api-bible
DOMAIN=strahan.tudominio.com
DJANGO_SECRET_KEY=...
```

Para la `DJANGO_SECRET_KEY`, genera una con este comando y pégala:

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(60))"
```

## 4. Arrancar

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

La primera vez tarda unos minutos. Después abre `https://strahan.tudominio.com`.

Para entrar al panel de administración (`/admin`), crea tu usuario:

```bash
docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser
```

### Publicar contenido para todos

En `/admin`:

1. **Aliados**: crea la organización con su logo y su página. «Strahan» ya existe, para lo que publiquen ustedes.
   En «quiénes publican en su nombre» añade las cuentas que podrán elegir ese aliado al escribir en Comunidad.
2. **Planes devocionales**: elige el aliado, escribe un texto por día y marca «publicado» cuando esté listo.

Publica solo textos e imágenes que el aliado les haya autorizado a usar.

## Actualizar a una versión nueva

```bash
cd strahan
git pull
docker compose -f docker-compose.prod.yml up -d --build
```

Las migraciones se aplican solas al arrancar. Las cuentas y los archivos se mantienen.

## Copias de seguridad

Todo lo importante está en el volumen `strahan-data`. Esto guarda una copia con fecha en `~/backups`:

```bash
mkdir -p ~/backups
docker run --rm -v strahan_strahan-data:/data -v ~/backups:/backup alpine \
  tar czf /backup/strahan-$(date +%F).tar.gz -C /data .
```

Para hacerlo cada noche, agrégalo con `crontab -e`. Y de vez en cuando baja una copia a tu PC: si el servidor se pierde, la copia de adentro también.

> El nombre del volumen lleva delante el de la carpeta (`strahan_`). Si clonaste en otra carpeta, revísalo con `docker volume ls`.

## Con un panel (Dokploy, Coolify…)

El panel ya ocupa los puertos 80 y 443 con su propio proxy y saca él mismo el certificado HTTPS. Por eso, si usas `docker-compose.prod.yml`, falla con *«Bind for 0.0.0.0:80 failed: port is already allocated»*. Usa `docker-compose.panel.yml`, que no pide puertos al servidor:

1. Crea la app como **Docker Compose** desde el repositorio y pon como archivo `docker-compose.panel.yml`.
2. En sus variables de entorno pon `BIBLE_API_KEY`, `DOMAIN` y `DJANGO_SECRET_KEY` (igual que en el paso 3).
3. En **Domains**, agrega tu dominio para el servicio `web`, puerto `80`, con HTTPS activado.
4. Despliega.

Aquí Caddy solo sirve HTTP dentro de la red de Docker. El HTTPS lo pone el panel.

El servicio `web` está en dos redes: la de Dokploy (`dokploy-network`), para que Traefik le llegue, y la del proyecto, para encontrar a `backend`. Si la página carga pero `/api` da **502** con *«lookup backend … server misbehaving»* en el log de `web`, falta una de las dos. En Coolify cambia `dokploy-network` por `coolify`.

## Si algo falla

```bash
# Ver qué pasa en cada parte
docker compose -f docker-compose.prod.yml logs backend --tail 50
docker compose -f docker-compose.prod.yml logs web --tail 50
```

- **No hay HTTPS**: casi siempre el dominio aún no apunta a la IP o los puertos 80/443 están cerrados. Caddy lo reintenta solo.
- **«Bad Request (400)»**: el `DOMAIN` del `.env` no coincide con la dirección que abriste.
- **La Biblia no carga**: revisa `BIBLE_API_KEY` y vuelve a arrancar con el mismo comando del paso 4.
