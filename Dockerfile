# Bước 1: build giao diện React
FROM node:20-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Bước 2: server Python (chỉ dùng thư viện chuẩn)
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app/src
WORKDIR /app
COPY src/ ./src/
COPY configs/ ./configs/
COPY docs/compliance-matrix.csv ./docs/compliance-matrix.csv
COPY data/sample/ ./data/sample/
COPY data/seed/ ./data/seed/
COPY scripts/start_web.py ./scripts/start_web.py
COPY --from=web /app/frontend/dist ./frontend/dist
RUN useradd --create-home appuser && mkdir -p /app/data/runtime && chown -R appuser /app/data
USER appuser
ENV PORT=8000
EXPOSE 8000
CMD ["python", "scripts/start_web.py"]
