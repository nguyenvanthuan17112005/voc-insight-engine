# Bước 1: build giao diện React
FROM node:20-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Bước 2: server Python (thư viện ngoài duy nhất là numpy, cho mô hình phân loại)
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONPATH=/app/src \
    VOC_LOCAL_MODEL_ENABLED=true
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY src/ ./src/
COPY configs/ ./configs/
COPY docs/compliance-matrix.csv ./docs/compliance-matrix.csv
COPY data/sample/ ./data/sample/
COPY data/seed/ ./data/seed/
COPY scripts/start_web.py scripts/train_local_model.py ./scripts/
COPY data/training/*.jsonl data/training/self_labeled.csv ./data/training/
# Thư mục models/ không nằm trong Git, nên mô hình được huấn luyện ngay khi đóng gói (vài giây).
RUN python scripts/train_local_model.py --evidence-dir /tmp/evidence && rm -rf /tmp/evidence
COPY --from=web /app/frontend/dist ./frontend/dist
RUN useradd --create-home appuser && mkdir -p /app/data/runtime && chown -R appuser /app/data /app/configs /app/models
USER appuser
ENV PORT=8000
EXPOSE 8000
CMD ["python", "scripts/start_web.py"]
