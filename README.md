# HTTPS Webpage Hosting Service

A secure HTTPS webpage hosting service with authentication, metrics, and Docker deployment.

## Features

- HTTPS with HTTP/2 support via Nginx
- HTTP Basic Authentication
- IP-based access control (192.168.15.0/24, 192.168.16.0/24, 192.168.24.0/24)
- User-isolated webpage hosting
- Prometheus-compatible metrics
- 3-layer self-signed certificates (CA → Intermediate → Leaf)
- TypeScript application running on Bun

## Quick Start

### Prerequisites

- Docker and Docker Compose
- Users file at `/opt/svc/users.txt` (format: `username:password`)

### Build and Run

```bash
cd /opt/svc
sudo docker compose up -d --build
```

### Check Logs

```bash
docker-compose logs -f pages
```

### Stop Service

```bash
docker-compose down
```

## API Usage

### Upload a Webpage

Upload a .tar.xz archive containing your static website:

```bash
# Create a sample website
mkdir -p mysite
echo '<h1>Hello World</h1>' > mysite/index.html
tar -cJf mysite.tar.xz -C mysite .

# Base64 encode
WEBSITE_B64=$(base64 -w 0 mysite.tar.xz)

# Upload
curl -k -X POST https://pages.111704011.cs.nycu/ \
  -u "user1:password1" \
  -H "Content-Type: application/json" \
  -d "{\"route\": \"/myapp\", \"website\": \"$WEBSITE_B64\"}"
```

### Access Your Webpage

```bash
curl -k https://pages.111704011.cs.nycu/myapp/ \
  -u "user1:password1"
```

### View Metrics

```bash
curl -k https://pages.111704011.cs.nycu/metrics \
  -u "user1:password1"
```

## Metrics

The service exposes Prometheus-compatible metrics at `/metrics`:

- `pages_upload_total{user="username"}` - Number of uploads per user
- `pages_upload_bytes_total{user="username"}` - Total bytes uploaded per user

## Certificates

The service automatically generates a 3-layer certificate chain on startup:

- **CA Certificate**: `/root/ca.crt` (10-year validity)
- **Intermediate Certificate**: `/root/intermediate.crt` (5-year validity)
- **Leaf Certificate**: `/certs/leaf.crt` (1-year validity)

To trust the CA certificate:

```bash
# Extract CA from container
docker cp pages-service:/root/ca.crt .

# On Linux
sudo cp ca.crt /usr/local/share/ca-certificates/
sudo update-ca-certificates

# On macOS
sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain ca.crt
```

## Configuration

### Users File

Edit `/opt/svc/users.txt` to add or modify users:

```
username:password
admin:admin123
user1:password1
```

Restart the service after changes:

```bash
docker-compose restart
```

### IP Restrictions

Modify `nginx/nginx.conf` to change allowed IP ranges:

```nginx
geo $allowed_ip {
    default 0;
    192.168.15.0/24 1;
    192.168.16.0/24 1;
    192.168.24.0/24 1;
}
```

## Architecture

```
┌─────────────────────────────────────┐
│         Docker Container            │
│                                     │
│  ┌──────────────────────────────┐  │
│  │  Nginx (HTTPS/HTTP2) - Port 443 │  │
│  │  - TLS termination           │  │
│  │  - IP filtering              │  │
│  └────────────┬─────────────────┘  │
│               │                     │
│  ┌────────────▼─────────────────┐  │
│  │  Bun App - Port 3000         │  │
│  │  - Authentication            │  │
│  │  - Upload handling           │  │
│  │  - Page serving              │  │
│  │  - Metrics                   │  │
│  └──────────────────────────────┘  │
│                                     │
│  /data/pages/<user>/<route>/       │
│  /data/metrics.json                 │
└─────────────────────────────────────┘
```

## Directory Structure

```
/opt/svc/
├── Dockerfile
├── docker-compose.yaml
├── package.json
├── tsconfig.json
├── users.txt
├── src/
│   ├── index.ts              # Main application
│   ├── auth.ts               # Authentication
│   ├── upload-handler.ts     # Upload processing
│   ├── page-server.ts        # Static file serving
│   ├── metrics.ts            # Metrics collection
│   └── types.ts              # TypeScript types
├── nginx/
│   └── nginx.conf            # Nginx configuration
└── scripts/
    ├── generate-certs.sh     # Certificate generation
    └── init.sh               # Container initialization
```

## Security Features

1. **Authentication**: HTTP Basic Auth required for all endpoints
2. **IP Filtering**: Only specified IP ranges can access the service
3. **User Isolation**: Users can only access their own uploaded pages
4. **Path Traversal Protection**: Routes are sanitized to prevent directory traversal
5. **Archive Validation**: Symlinks and absolute paths are rejected during extraction
6. **TLS Encryption**: All traffic encrypted with TLS 1.2+

## Troubleshooting

### Certificate Issues

If you encounter certificate errors, regenerate them:

```bash
docker-compose exec pages /app/scripts/generate-certs.sh
docker-compose restart
```

### Upload Fails

Check the logs for errors:

```bash
docker-compose logs pages
```

Ensure your .tar.xz file is valid:

```bash
tar -tJf mysite.tar.xz
```

### Cannot Access Service

Verify your IP is in the allowed range:

```bash
# Check your IP
curl ifconfig.me

# Ensure it matches one of: 192.168.15.0/24, 192.168.16.0/24, 192.168.24.0/24
```

### Metrics Not Updating

Metrics are persisted to `/data/metrics.json`. Check the file exists:

```bash
docker-compose exec pages cat /data/metrics.json
```

## Development

### Local Development

```bash
# Install dependencies
bun install

# Run locally (requires users.txt)
USERS_FILE=./users.txt bun run src/index.ts
```

### Testing HTTPS/HTTP2

Test the service using curl:

```bash
# Test metrics endpoint
curl -k https://pages.111704011.cs.nycu/metrics -u "user1:password1"

# Check protocol in response headers (should show HTTP/2.0)
curl -k -I https://pages.111704011.cs.nycu/ -u "user1:password1"
```

## License

Proprietary
