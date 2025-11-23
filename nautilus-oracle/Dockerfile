# Dockerfile for building Nautilus Oracle as AWS Nitro Enclave
# This creates a reproducible build for cryptographic verification

# Stage 1: Build the Rust application
FROM rust:1.75 as builder

# Install build dependencies
RUN apt-get update && apt-get install -y \
    pkg-config \
    libssl-dev \
    && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy dependency manifests
COPY Cargo.toml rust-toolchain.toml ./

# Create dummy source to cache dependencies
RUN mkdir src && \
    echo "fn main() {}" > src/main.rs && \
    cargo build --release && \
    rm -rf src

# Copy actual source code
COPY src ./src

# Build the application
RUN cargo build --release

# Stage 2: Create minimal runtime image for enclave
FROM amazonlinux:2023

# Install runtime dependencies
RUN yum update -y && \
    yum install -y \
    ca-certificates \
    && yum clean all && \
    rm -rf /var/cache/yum

# Copy the built binary from builder
COPY --from=builder /app/target/release/nautilus-oracle /usr/local/bin/oracle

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

# Run the oracle via startup script (which has env vars baked in)
CMD ["/usr/local/bin/start-oracle.sh"]
