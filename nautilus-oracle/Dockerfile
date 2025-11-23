# Dockerfile for building Nautilus Oracle as AWS Nitro Enclave
# This creates a reproducible build for cryptographic verification

# Stage 1: Build the Rust application
FROM rust:1.75 as builder

# Install build dependencies (including musl-tools for# Install build dependencies (including musl-tools for static linking)
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    musl-tools \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy dependency manifests FIRST so rustup sees the toolchain file
COPY Cargo.toml rust-toolchain.toml ./

# Add musl target (this will now respect rust-toolchain.toml)
RUN rustup target add x86_64-unknown-linux-musl

# Create dummy source to cache dependencies
# Use static linking flags to ensure no dynamic dependencies
ENV RUSTFLAGS="-C target-feature=+crt-static"
RUN mkdir src && \
    echo "fn main() {}" > src/main.rs && \
    cargo build --release --target x86_64-unknown-linux-musl && \
    rm -rf src

# Copy actual source code
COPY src ./src

# Update timestamps to force rebuild and build the application statically
RUN touch src/main.rs && cargo build --release --target x86_64-unknown-linux-musl

# Stage 2: Create minimal runtime image for enclave
FROM amazonlinux:2023

# Install runtime dependencies
RUN yum update -y && \
    yum install -y \
    ca-certificates \
    socat \
    iproute \
    && yum clean all && \
    rm -rf /var/cache/yum

# Copy the built binary from builder (note the musl path)
COPY --from=builder /app/target/x86_64-unknown-linux-musl/release/nautilus-oracle /usr/local/bin/oracle

# Copy init script (for proper enclave initialization)
COPY run.sh /run.sh
RUN chmod +x /run.sh

# Accept build arguments for environment variables
ARG OPENAI_API_KEY
ARG WALRUS_AGGREGATOR_URL
ARG SUI_RPC_URL
ARG PACKAGE_ID
ARG ORACLE_CAP_ID

# Create startup script with environment variables baked in
RUN echo '#!/bin/sh' > /usr/local/bin/start-oracle.sh && \
    echo 'export RUST_LOG=info' >> /usr/local/bin/start-oracle.sh && \
    echo "export OPENAI_API_KEY='${OPENAI_API_KEY}'" >> /usr/local/bin/start-oracle.sh && \
    echo "export WALRUS_AGGREGATOR_URL='${WALRUS_AGGREGATOR_URL}'" >> /usr/local/bin/start-oracle.sh && \
    echo "export SUI_RPC_URL='${SUI_RPC_URL}'" >> /usr/local/bin/start-oracle.sh && \
    echo "export PACKAGE_ID='${PACKAGE_ID}'" >> /usr/local/bin/start-oracle.sh && \
    echo "export ORACLE_CAP_ID='${ORACLE_CAP_ID}'" >> /usr/local/bin/start-oracle.sh && \
    echo 'exec /usr/local/bin/oracle' >> /usr/local/bin/start-oracle.sh && \
    chmod +x /usr/local/bin/start-oracle.sh

# Also set as ENV for backwards compatibility
ENV RUST_LOG=info
ENV OPENAI_API_KEY=${OPENAI_API_KEY}
ENV WALRUS_AGGREGATOR_URL=${WALRUS_AGGREGATOR_URL}
ENV SUI_RPC_URL=${SUI_RPC_URL}
ENV PACKAGE_ID=${PACKAGE_ID}
ENV ORACLE_CAP_ID=${ORACLE_CAP_ID}

# Expose port for HTTP server
EXPOSE 3000

# Use init script (matches Nautilus framework pattern)
# The init script sets up networking and VSOCK forwarding before starting the server
CMD ["/run.sh"]
