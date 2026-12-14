FROM python:3.13-slim
WORKDIR /game
COPY server /game/server
COPY www /game/www
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 BB_ACCELERATION=python
EXPOSE 19083
CMD ["python", "server/app.py", "--bind", "0.0.0.0", "--port", "19083", "--html5-local", "--native-port", "49119", "--log-level", "WARNING"]
