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

# Set environment variables
ENV RUST_LOG=info

# Expose port for HTTP server
EXPOSE 3000

# Run the oracle
CMD ["/usr/local/bin/oracle"]
