#!/bin/bash
# Maintenance build script - outputs only the maintenance page
set -e

# Create dist directory
rm -rf dist
mkdir -p dist

# Copy maintenance page as index.html
cp maintenance/index.html dist/index.html

echo "✓ Maintenance build complete: dist/index.html"
ls -lh dist/
