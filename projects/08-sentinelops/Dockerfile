FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY engine.py scenarios.py governance.py cli.py collect.py evaluate.py ./
RUN useradd --create-home --uid 10001 lab
USER 10001
ENTRYPOINT ["python","cli.py"]
CMD ["demo"]
