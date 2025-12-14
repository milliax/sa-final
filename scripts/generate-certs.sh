#!/bin/bash
set -e

CERT_DIR="/certs"
DOMAIN="pages.111704011.cs.nycu"

echo "Generating 3-layer certificate chain..."

# Create cert directory
mkdir -p "$CERT_DIR"
cd "$CERT_DIR"

# 1. Use existing CA certificate and key from /root or generate new one
if [ -f /root/ca.crt ] && [ -f /root/ca.key ]; then
  echo "Using existing CA certificate and key from /root..."
  cp /root/ca.crt ca.crt
  cp /root/ca.key ca.key
  echo "CA certificate copied from /root"
else
  echo "Generating CA certificate..."
  openssl genrsa -out ca.key 4096
  openssl req -new -x509 -days 3650 -key ca.key -out ca.crt \
    -subj "/C=TW/ST=Hsinchu/O=NYCU/CN=NYCU Root CA"
  echo "CA certificate generated: ca.crt"
fi

# 2. Use existing Intermediate certificate and key from /root or generate new one
if [ -f /root/intermediate.crt ] && [ -f /root/intermediate.key ]; then
  echo "Using existing Intermediate certificate and key from /root..."
  cp /root/intermediate.crt intermediate.crt
  cp /root/intermediate.key intermediate.key
  echo "Intermediate certificate copied from /root"
else
  echo "Generating Intermediate certificate..."
  openssl genrsa -out intermediate.key 4096
  openssl req -new -key intermediate.key -out intermediate.csr \
    -subj "/C=TW/ST=Hsinchu/O=NYCU/CN=NYCU Intermediate CA"

  # Create CA extensions file
  cat > ca_ext.cnf <<EOF
basicConstraints = critical,CA:TRUE,pathlen:0
keyUsage = critical,keyCertSign,cRLSign
EOF

  openssl x509 -req -days 1825 -in intermediate.csr \
    -CA ca.crt -CAkey ca.key -CAcreateserial \
    -out intermediate.crt -extfile ca_ext.cnf
  echo "Intermediate certificate generated: intermediate.crt"
fi

# 3. Generate Leaf Certificate
echo "Generating Leaf certificate for $DOMAIN..."
openssl genrsa -out leaf.key 4096

# Create SAN configuration
cat > san.cnf <<EOF
[req]
distinguished_name = req_distinguished_name
req_extensions = v3_req

[req_distinguished_name]

[v3_req]
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[alt_names]
DNS.1 = $DOMAIN
DNS.2 = *.$DOMAIN
EOF

# Generate CSR for leaf certificate
openssl req -new -key leaf.key -out leaf.csr \
  -subj "/C=TW/ST=Hsinchu/O=NYCU/CN=$DOMAIN" \
  -config san.cnf

# Sign the leaf certificate with intermediate CA
openssl x509 -req -days 365 -in leaf.csr \
  -CA intermediate.crt -CAkey intermediate.key -CAcreateserial \
  -out leaf.crt -extensions v3_req -extfile san.cnf

echo "Leaf certificate generated: leaf.crt"

# 4. Create full chain for Nginx (leaf + intermediate + ca)
cat leaf.crt intermediate.crt ca.crt > fullchain.crt
echo "Full chain created: fullchain.crt"

# 5. Copy CA and intermediate to /root/ (only if they don't exist)
if [ ! -f /root/ca.crt ]; then
  echo "Copying CA certificate and key to /root/..."
  cp ca.crt /root/ca.crt
  cp ca.key /root/ca.key
fi
if [ ! -f /root/intermediate.crt ]; then
  echo "Copying Intermediate certificate and key to /root/..."
  cp intermediate.crt /root/intermediate.crt
  cp intermediate.key /root/intermediate.key
fi

# Set permissions
chmod 644 ca.crt intermediate.crt leaf.crt fullchain.crt
chmod 600 ca.key intermediate.key leaf.key

echo "Certificate generation complete!"
echo "CA: /root/ca.crt"
echo "Intermediate: /root/intermediate.crt"
echo "Leaf: $CERT_DIR/leaf.crt"
echo "Full chain: $CERT_DIR/fullchain.crt"

# Display certificate information
echo ""
echo "Certificate chain created successfully!"
echo "Note: Leaf certificate is self-signed for local use"
openssl x509 -in leaf.crt -noout -subject -issuer -dates
