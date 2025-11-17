/**
 * Media Metadata Extraction for Provenance Verification
 * Extracts EXIF, C2PA, and other metadata from images/videos
 * Analyzes compression artifacts and other authenticity indicators
 */

export interface MediaMetadata {
  filename: string;
  fileSize: number;
  mimeType: string;
  dimensions?: {
    width: number;
    height: number;
  };
  exif?: {
    [key: string]: any;
  };
  hash: {
    sha256: string;
  };
  uploadTimestamp: number;
  compressionAnalysis?: {
    quality: number;
    format: string;
    hasMultipleCompression: boolean;
  };
  aiDetectionHints?: {
    hasEXIF: boolean;
    hasSoftwareTag: boolean;
    suspiciousPatterns: string[];
  };
}

export interface MediaProvenanceData {
  originalFile: string; // Walrus CID of original media
  metadata: MediaMetadata;
  provenanceChain: ProvenanceEntry[];
}

export interface ProvenanceEntry {
  timestamp: number;
  action: 'upload' | 'edit' | 'verify';
  hash: string;
  actor?: string;
}

/**
 * Extract metadata from an image file
 */
export async function extractImageMetadata(file: File): Promise<MediaMetadata> {
  // Calculate SHA-256 hash
  const arrayBuffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', arrayBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const sha256 = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  // Get image dimensions
  const dimensions = await getImageDimensions(file);

  // Analyze compression (basic analysis - can be enhanced)
  const compressionAnalysis = analyzeImageCompression(file);

  // Extract EXIF data if present
  const exif = await extractEXIF(file);

  // AI detection hints
  const aiDetectionHints = analyzeForAIGeneration(file, exif);

  return {
    filename: file.name,
    fileSize: file.size,
    mimeType: file.type,
    dimensions,
    exif,
    hash: { sha256 },
    uploadTimestamp: Date.now(),
    compressionAnalysis,
    aiDetectionHints,
  };
}

/**
 * Get image dimensions
 */
function getImageDimensions(file: File): Promise<{ width: number; height: number } | undefined> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/')) {
      resolve(undefined);
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      resolve({ width: img.width, height: img.height });
      URL.revokeObjectURL(url);
    };

    img.onerror = () => {
      resolve(undefined);
      URL.revokeObjectURL(url);
    };

    img.src = url;
  });
}

/**
 * Extract EXIF data from image
 * Note: This is a simplified version. In production, use a library like exifr
 */
async function extractEXIF(file: File): Promise<Record<string, any> | undefined> {
  try {
    // This is a placeholder - in production, use exifr library
    // For now, we'll return basic analysis based on file structure
    const arrayBuffer = await file.arrayBuffer();
    const view = new DataView(arrayBuffer);

    // Check for JPEG EXIF marker (0xFFE1)
    if (view.byteLength > 4) {
      const marker = view.getUint16(0);
      if (marker === 0xFFD8) {
        // It's a JPEG
        return {
          format: 'JPEG',
          hasEXIFData: checkForEXIFMarker(view),
        };
      }
    }

    // Check for PNG
    if (view.byteLength > 8) {
      const signature = String.fromCharCode(...new Uint8Array(arrayBuffer.slice(0, 8)));
      if (signature.includes('PNG')) {
        return {
          format: 'PNG',
          hasEXIFData: false,
        };
      }
    }

    return undefined;
  } catch (error) {
    console.error('Error extracting EXIF:', error);
    return undefined;
  }
}

/**
 * Check for EXIF marker in JPEG
 */
function checkForEXIFMarker(view: DataView): boolean {
  try {
    for (let i = 2; i < Math.min(view.byteLength - 2, 1000); i++) {
      if (view.getUint16(i) === 0xFFE1) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Analyze image compression
 */
function analyzeImageCompression(file: File): {
  quality: number;
  format: string;
  hasMultipleCompression: boolean;
} {
  // Simplified analysis - in production, analyze DCT coefficients, etc.
  const sizeQualityRatio = file.size / (1024 * 1024); // MB

  let estimatedQuality = 100;
  if (file.type === 'image/jpeg') {
    // Very rough estimation based on file size
    if (sizeQualityRatio < 0.5) estimatedQuality = 60;
    else if (sizeQualityRatio < 1) estimatedQuality = 75;
    else if (sizeQualityRatio < 2) estimatedQuality = 85;
  }

  return {
    quality: estimatedQuality,
    format: file.type,
    hasMultipleCompression: sizeQualityRatio < 0.3, // Very small = likely recompressed
  };
}

/**
 * Analyze for AI generation indicators
 */
function analyzeForAIGeneration(
  file: File,
  exif?: Record<string, any>
): {
  hasEXIF: boolean;
  hasSoftwareTag: boolean;
  suspiciousPatterns: string[];
} {
  const suspiciousPatterns: string[] = [];

  const hasEXIF = !!exif && exif.hasEXIFData !== false;
  const hasSoftwareTag = false; // Would need full EXIF parsing

  // AI-generated images often lack EXIF data
  if (!hasEXIF) {
    suspiciousPatterns.push('Missing EXIF data');
  }

  // Very small file size for high resolution can indicate AI generation
  if (file.size < 100000) {
    // < 100KB
    suspiciousPatterns.push('Unusually small file size');
  }

  // Check filename for AI tool patterns
  const filename = file.name.toLowerCase();
  const aiTools = ['midjourney', 'dalle', 'stable-diffusion', 'generated', 'ai'];
  for (const tool of aiTools) {
    if (filename.includes(tool)) {
      suspiciousPatterns.push(`Filename contains AI tool reference: ${tool}`);
    }
  }

  return {
    hasEXIF,
    hasSoftwareTag,
    suspiciousPatterns,
  };
}

/**
 * Create a provenance chain entry
 */
export function createProvenanceEntry(
  action: 'upload' | 'edit' | 'verify',
  hash: string,
  actor?: string
): ProvenanceEntry {
  return {
    timestamp: Date.now(),
    action,
    hash,
    actor,
  };
}

/**
 * Format metadata for display
 */
export function formatMetadataForDisplay(metadata: MediaMetadata): string {
  const lines: string[] = [];

  lines.push(`File: ${metadata.filename}`);
  lines.push(`Size: ${(metadata.fileSize / 1024).toFixed(2)} KB`);
  lines.push(`Type: ${metadata.mimeType}`);

  if (metadata.dimensions) {
    lines.push(`Dimensions: ${metadata.dimensions.width}x${metadata.dimensions.height}`);
  }

  lines.push(`SHA-256: ${metadata.hash.sha256}`);
  lines.push(`Upload Time: ${new Date(metadata.uploadTimestamp).toISOString()}`);

  if (metadata.exif) {
    lines.push(`\nEXIF Data:`);
    for (const [key, value] of Object.entries(metadata.exif)) {
      lines.push(`  ${key}: ${value}`);
    }
  }

  if (metadata.compressionAnalysis) {
    lines.push(`\nCompression Analysis:`);
    lines.push(`  Format: ${metadata.compressionAnalysis.format}`);
    lines.push(`  Estimated Quality: ${metadata.compressionAnalysis.quality}%`);
    lines.push(`  Multiple Compression: ${metadata.compressionAnalysis.hasMultipleCompression ? 'Yes' : 'No'}`);
  }

  if (metadata.aiDetectionHints && metadata.aiDetectionHints.suspiciousPatterns.length > 0) {
    lines.push(`\nAI Generation Indicators:`);
    for (const pattern of metadata.aiDetectionHints.suspiciousPatterns) {
      lines.push(`  ⚠️  ${pattern}`);
    }
  }

  return lines.join('\n');
}
