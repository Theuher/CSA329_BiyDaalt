FROM python:3.11-slim

WORKDIR /app

# Install runtime deps
RUN pip install --no-cache-dir --upgrade pip

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY . ./

ENV PORT=5001
EXPOSE 5001

CMD ["gunicorn", "-b", "0.0.0.0:5001", "app:app"]

