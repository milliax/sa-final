FROM macbre/nginx-http3:latest

# Switch to root user for installation
USER root

# Install bun and runtime dependencies
RUN apk add --no-cache \
    curl \
    unzip \
    bash \
    ca-certificates \
    libstdc++ \
    libgcc \
    openssl \
    xz \
    && export BUN_INSTALL="/usr/local/bun" \
    && curl -fsSL https://bun.sh/install | bash \
    && ln -s /usr/local/bun/bin/bun /usr/local/bin/bun

# Create directories
RUN mkdir -p /app /data/pages /data/uploads /certs /var/log/nginx /var/cache/nginx /run

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json ./
RUN bun install

# Copy application code
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY tsconfig.json ./
COPY nginx/nginx.conf /etc/nginx/nginx.conf

# Make scripts executable
RUN chmod +x /app/scripts/*.sh

# Expose ports
EXPOSE 80 443/tcp 443/udp

# Run initialization script
CMD ["/app/scripts/init.sh"]
