#!/bin/bash
set -e

echo "Starting HTTP/3 Pages Service initialization..."

# Generate certificates if they don't exist
if [ ! -f /certs/fullchain.crt ]; then
  echo "Certificates not found, generating..."
  /app/scripts/generate-certs.sh
else
  echo "Certificates already exist, skipping generation"
fi

# Ensure data directories exist
echo "Creating data directories..."
mkdir -p /data/pages
mkdir -p /data/uploads

# Clean up old temp files
echo "Cleaning up old temporary files..."
rm -rf /tmp/upload-* /tmp/extract-* || true

# Start Bun application in background
echo "Starting Bun application..."
if command -v bun >/dev/null 2>&1; then
  bun run /app/src/index.ts &
  BUN_PID=$!
  echo "Bun application started with PID $BUN_PID"
else
  echo "Warning: bun not found, skipping application start"
fi

# Start Nginx in foreground
echo "Starting Nginx..."
nginx -t
exec nginx -g 'daemon off;'
