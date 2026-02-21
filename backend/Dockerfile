FROM python:3.11-slim

# Install system dependencies and Nuclei
RUN apt-get update && apt-get install -y \
    git \
    wget \
    unzip \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Nuclei (updated to v3.3.7 for better compatibility)
RUN wget https://github.com/projectdiscovery/nuclei/releases/download/v3.3.7/nuclei_3.3.7_linux_amd64.zip \
    && unzip nuclei_3.3.7_linux_amd64.zip \
    && mv nuclei /usr/local/bin/ \
    && rm nuclei_3.3.7_linux_amd64.zip

# Run nuclei -update-templates to properly install templates with metadata
# This mirrors the local setup that works correctly
RUN nuclei -update-templates \
    && echo "Nuclei templates installed. Listing templates:" \
    && nuclei -tl | wc -l \
    && echo "=== Verifying Nuclei templates directory ===" \
    && ls -la /root/nuclei-templates/ | head -20 \
    && echo "=== Testing Nuclei with a simple scan (build-time test) ===" \
    && nuclei -version \
    && echo "Nuclei build-time verification complete"

# Install Katana (web crawler for DAST URL discovery)
RUN wget https://github.com/projectdiscovery/katana/releases/download/v1.1.0/katana_1.1.0_linux_amd64.zip \
    && unzip -o katana_1.1.0_linux_amd64.zip \
    && mv katana /usr/local/bin/ \
    && rm -f katana_1.1.0_linux_amd64.zip LICENSE.md README.md \
    && katana -version

# Install Gitleaks for secret detection
RUN wget https://github.com/gitleaks/gitleaks/releases/download/v8.30.0/gitleaks_8.30.0_linux_x64.tar.gz \
    && tar -xzf gitleaks_8.30.0_linux_x64.tar.gz \
    && mv gitleaks /usr/local/bin/ \
    && rm -f gitleaks_8.30.0_linux_x64.tar.gz LICENSE README.md \
    && gitleaks version

# Set working directory
WORKDIR /app

# Copy requirements first for better caching
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY app/ ./app/

# Create scan output directory
RUN mkdir -p /tmp/trust_scans

# Environment variables
ENV PORT=8080
ENV PYTHONUNBUFFERED=1
ENV SCAN_OUTPUT_DIR=/tmp/trust_scans
ENV NUCLEI_TEMPLATES_DIR=/root/nuclei-templates

# Expose port
EXPOSE 8080

# Run the application
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080"]
