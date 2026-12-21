FROM python:3.12-slim

WORKDIR /app

# docker-compose.yml turns it on for development
ENV DJANGO_DEBUG=false

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY bibly_backend/ .

EXPOSE 8000

CMD ["sh", "-c", "python manage.py migrate && python manage.py runserver 0.0.0.0:8000"]
