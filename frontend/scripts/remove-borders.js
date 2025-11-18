const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

function getPixel(data, width, channels, x, y) {
  const idx = (y * width + x) * channels;
  return {
    r: data[idx],
    g: data[idx + 1],
    b: data[idx + 2],
    a: channels === 4 ? data[idx + 3] : 255
  };
}

function pixelsMatch(p1, p2, tolerance = 5) {
  if (p1.a === 0 && p2.a === 0) return true; // Both transparent
  if (p1.a === 0 || p2.a === 0) return false; // One transparent, one not
  return (
    Math.abs(p1.r - p2.r) <= tolerance &&
    Math.abs(p1.g - p2.g) <= tolerance &&
    Math.abs(p1.b - p2.b) <= tolerance
  );
}

async function removeBorders(inputPath, outputPath) {
  try {
    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    // Get raw pixel data
    const { data, info } = await image
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    
    const width = info.width;
    const height = info.height;
    const channels = info.channels;
    
    // Sample edge pixels more thoroughly to determine border color
    const edgePixels = [];
    const sampleSize = Math.min(50, Math.floor(width / 4), Math.floor(height / 4));
    
    // Sample top edge
    for (let x = 0; x < sampleSize; x++) {
      edgePixels.push(getPixel(data, width, channels, x, 0));
      edgePixels.push(getPixel(data, width, channels, width - 1 - x, 0));
    }
    // Sample bottom edge
    for (let x = 0; x < sampleSize; x++) {
      edgePixels.push(getPixel(data, width, channels, x, height - 1));
      edgePixels.push(getPixel(data, width, channels, width - 1 - x, height - 1));
    }
    // Sample left edge
    for (let y = 0; y < sampleSize; y++) {
      edgePixels.push(getPixel(data, width, channels, 0, y));
      edgePixels.push(getPixel(data, width, channels, 0, height - 1 - y));
    }
    // Sample right edge
    for (let y = 0; y < sampleSize; y++) {
      edgePixels.push(getPixel(data, width, channels, width - 1, y));
      edgePixels.push(getPixel(data, width, channels, width - 1, height - 1 - y));
    }
    
    // Find the most common edge color (simple approach: use first edge pixel)
    // But also check center to see if edges differ
    const centerX = Math.floor(width / 2);
    const centerY = Math.floor(height / 2);
    const centerPixel = getPixel(data, width, channels, centerX, centerY);
    const borderColor = edgePixels[0];
    
    console.log(`Detected border color: rgba(${borderColor.r}, ${borderColor.g}, ${borderColor.b}, ${borderColor.a})`);
    console.log(`Center pixel: rgba(${centerPixel.r}, ${centerPixel.g}, ${centerPixel.b}, ${centerPixel.a})`);
    
    // Scan from edges inward to find content boundaries
    // Look for uniform edge regions (borders) by checking if entire row/column matches
    const tolerance = 20; // Color matching tolerance
    const uniformThreshold = 0.95; // 95% of pixels in row/column must match to be considered border
    
    // Find left edge (scan from left)
    let minX = 0;
    for (let x = 0; x < width; x++) {
      let matchingPixels = 0;
      const firstPixel = getPixel(data, width, channels, x, Math.floor(height / 2));
      for (let y = 0; y < height; y++) {
        const pixel = getPixel(data, width, channels, x, y);
        if (pixelsMatch(pixel, firstPixel, tolerance)) {
          matchingPixels++;
        }
      }
      // If less than threshold match, we've found content
      if (matchingPixels / height < uniformThreshold) {
        minX = x;
        break;
      }
    }
    
    // Find right edge (scan from right)
    let maxX = width - 1;
    for (let x = width - 1; x >= 0; x--) {
      let matchingPixels = 0;
      const firstPixel = getPixel(data, width, channels, x, Math.floor(height / 2));
      for (let y = 0; y < height; y++) {
        const pixel = getPixel(data, width, channels, x, y);
        if (pixelsMatch(pixel, firstPixel, tolerance)) {
          matchingPixels++;
        }
      }
      if (matchingPixels / height < uniformThreshold) {
        maxX = x;
        break;
      }
    }
    
    // Find top edge (scan from top)
    let minY = 0;
    for (let y = 0; y < height; y++) {
      let matchingPixels = 0;
      const firstPixel = getPixel(data, width, channels, Math.floor(width / 2), y);
      for (let x = 0; x < width; x++) {
        const pixel = getPixel(data, width, channels, x, y);
        if (pixelsMatch(pixel, firstPixel, tolerance)) {
          matchingPixels++;
        }
      }
      if (matchingPixels / width < uniformThreshold) {
        minY = y;
        break;
      }
    }
    
    // Find bottom edge (scan from bottom)
    let maxY = height - 1;
    for (let y = height - 1; y >= 0; y--) {
      let matchingPixels = 0;
      const firstPixel = getPixel(data, width, channels, Math.floor(width / 2), y);
      for (let x = 0; x < width; x++) {
        const pixel = getPixel(data, width, channels, x, y);
        if (pixelsMatch(pixel, firstPixel, tolerance)) {
          matchingPixels++;
        }
      }
      if (matchingPixels / width < uniformThreshold) {
        maxY = y;
        break;
      }
    }
    
    // If no content found, fall back to non-transparent detection
    if (minX >= maxX || minY >= maxY) {
      console.log('No content found with border detection, using transparency detection...');
      // Scan for non-transparent pixels from edges
      minX = 0;
      for (let x = 0; x < width; x++) {
        let foundContent = false;
        for (let y = 0; y < height; y++) {
          const pixel = getPixel(data, width, channels, x, y);
          if (pixel.a > 0) {
            foundContent = true;
            break;
          }
        }
        if (foundContent) {
          minX = x;
          break;
        }
      }
      
      maxX = width - 1;
      for (let x = width - 1; x >= 0; x--) {
        let foundContent = false;
        for (let y = 0; y < height; y++) {
          const pixel = getPixel(data, width, channels, x, y);
          if (pixel.a > 0) {
            foundContent = true;
            break;
          }
        }
        if (foundContent) {
          maxX = x;
          break;
        }
      }
      
      minY = 0;
      for (let y = 0; y < height; y++) {
        let foundContent = false;
        for (let x = 0; x < width; x++) {
          const pixel = getPixel(data, width, channels, x, y);
          if (pixel.a > 0) {
            foundContent = true;
            break;
          }
        }
        if (foundContent) {
          minY = y;
          break;
        }
      }
      
      maxY = height - 1;
      for (let y = height - 1; y >= 0; y--) {
        let foundContent = false;
        for (let x = 0; x < width; x++) {
          const pixel = getPixel(data, width, channels, x, y);
          if (pixel.a > 0) {
            foundContent = true;
            break;
          }
        }
        if (foundContent) {
          maxY = y;
          break;
        }
      }
    }
    
    // No padding - remove all borders
    const padding = 0;
    minX = Math.max(0, minX - padding);
    minY = Math.max(0, minY - padding);
    maxX = Math.min(width - 1, maxX + padding);
    maxY = Math.min(height - 1, maxY + padding);
    
    const cropWidth = maxX - minX + 1;
    const cropHeight = maxY - minY + 1;
    
    console.log(`Original size: ${width}x${height}`);
    console.log(`Content bounds: x=${minX}, y=${minY}, width=${cropWidth}, height=${cropHeight}`);
    console.log(`Cropping to remove borders...`);
    
    // Crop the image
    await image
      .extract({
        left: minX,
        top: minY,
        width: cropWidth,
        height: cropHeight
      })
      .png()
      .toFile(outputPath);
    
    console.log(`✓ Saved borderless image to: ${outputPath}`);
    console.log(`New size: ${cropWidth}x${cropHeight}`);
  } catch (error) {
    console.error('Error processing image:', error);
    process.exit(1);
  }
}

// Get paths
const inputPath = path.join(__dirname, '../public/logo-white.png');
const outputPath = path.join(__dirname, '../public/favicon.png');

// Check if input file exists
if (!fs.existsSync(inputPath)) {
  console.error(`Error: Input file not found at ${inputPath}`);
  process.exit(1);
}

// Process the image
removeBorders(inputPath, outputPath).then(() => {
  console.log('✓ Created new favicon file');
}).catch((error) => {
  console.error('Error:', error);
  process.exit(1);
});

