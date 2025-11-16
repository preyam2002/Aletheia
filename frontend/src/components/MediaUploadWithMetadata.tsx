"use client";

import { useState, useCallback } from "react";
import { Upload, FileImage, AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { extractImageMetadata, formatMetadataForDisplay, type MediaMetadata } from "@/lib/mediaMetadata";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface MediaUploadWithMetadataProps {
  onMediaSelected: (file: File, metadata: MediaMetadata) => void;
  acceptedTypes?: string;
  maxSizeMB?: number;
}

export function MediaUploadWithMetadata({
  onMediaSelected,
  acceptedTypes = "image/*,video/*",
  maxSizeMB = 50,
}: MediaUploadWithMetadataProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [metadata, setMetadata] = useState<MediaMetadata | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handleFileSelect = useCallback(
    async (file: File) => {
      setError(null);
      setMetadata(null);
      setPreview(null);

      // Validate file size
      const maxBytes = maxSizeMB * 1024 * 1024;
      if (file.size > maxBytes) {
        setError(`File size exceeds ${maxSizeMB}MB limit`);
        return;
      }

      setSelectedFile(file);
      setExtracting(true);

      try {
        // Create preview
        if (file.type.startsWith("image/")) {
          const previewUrl = URL.createObjectURL(file);
          setPreview(previewUrl);
        }

        // Extract metadata
        const extractedMetadata = await extractImageMetadata(file);
        setMetadata(extractedMetadata);

        // Notify parent component
        onMediaSelected(file, extractedMetadata);
      } catch (err) {
        console.error("Error extracting metadata:", err);
        setError("Failed to extract metadata from file");
      } finally {
        setExtracting(false);
      }
    },
    [maxSizeMB, onMediaSelected]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) {
        handleFileSelect(file);
      }
    },
    [handleFileSelect]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  return (
    <div className="space-y-4">
      {/* Upload Area */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary/50 transition-colors cursor-pointer"
        onClick={() => document.getElementById("media-upload")?.click()}
      >
        <input
          id="media-upload"
          type="file"
          accept={acceptedTypes}
          onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
          className="hidden"
        />

        <div className="flex flex-col items-center gap-4">
          {extracting ? (
            <>
              <Loader2 className="h-12 w-12 text-primary animate-spin" />
              <p className="text-sm text-muted-foreground">Extracting metadata...</p>
            </>
          ) : selectedFile && metadata ? (
            <>
              <CheckCircle2 className="h-12 w-12 text-green-500" />
              <p className="text-sm font-medium">{selectedFile.name}</p>
              <p className="text-xs text-muted-foreground">
                {(selectedFile.size / 1024).toFixed(2)} KB • Metadata extracted
              </p>
            </>
          ) : (
            <>
              <Upload className="h-12 w-12 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium mb-1">Drop your media file here or click to browse</p>
                <p className="text-xs text-muted-foreground">
                  Supports images and videos (max {maxSizeMB}MB)
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Error Alert */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Preview and Metadata */}
      {selectedFile && metadata && (
        <div className="grid md:grid-cols-2 gap-4">
          {/* Preview */}
          {preview && (
            <Card className="glassmorphic">
              <CardContent className="p-4">
                <h3 className="text-sm font-medium mb-3 flex items-center gap-2">
                  <FileImage className="h-4 w-4" />
                  Preview
                </h3>
                <img
                  src={preview}
                  alt="Preview"
                  className="w-full rounded-lg border border-border"
                  style={{ maxHeight: "300px", objectFit: "contain" }}
                />
              </CardContent>
            </Card>
          )}

          {/* Metadata */}
          <Card className="glassmorphic">
            <CardContent className="p-4">
              <h3 className="text-sm font-medium mb-3">Metadata & Provenance</h3>
              <div className="bg-black/20 p-3 rounded border border-border">
                <pre className="text-xs font-mono text-muted-foreground whitespace-pre-wrap">
                  {formatMetadataForDisplay(metadata)}
                </pre>
              </div>

              {metadata.aiDetectionHints && metadata.aiDetectionHints.suspiciousPatterns.length > 0 && (
                <Alert className="mt-3" variant="default">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription className="text-xs">
                    <strong>AI Generation Indicators Detected:</strong>
                    <ul className="mt-2 space-y-1">
                      {metadata.aiDetectionHints.suspiciousPatterns.map((pattern, idx) => (
                        <li key={idx}>• {pattern}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {metadata && (
        <div className="flex justify-between items-center text-xs text-muted-foreground">
          <span>File Hash: {metadata.hash.sha256.substring(0, 16)}...</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedFile(null);
              setMetadata(null);
              setPreview(null);
            }}
          >
            Clear
          </Button>
        </div>
      )}
    </div>
  );
}
