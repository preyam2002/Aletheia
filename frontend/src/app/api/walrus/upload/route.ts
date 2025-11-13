import { NextRequest, NextResponse } from "next/server";

const WALRUS_PUBLISHER =
  process.env.NEXT_PUBLIC_WALRUS_PUBLISHER ||
  "https://publisher.walrus-testnet.walrus.space";
const WALRUS_AGGREGATOR =
  process.env.NEXT_PUBLIC_WALRUS_AGGREGATOR ||
  "https://aggregator.walrus-testnet.walrus.space";

export async function POST(request: NextRequest) {
  try {
    const { data, epochs, isBase64 } = await request.json();

    // Determine if data is base64 (from File) or plain string
    let body: BodyInit;
    let size: number;
    let contentType: string;

    if (isBase64) {
      // Decode base64 to buffer for binary data
      const buffer = Buffer.from(data, "base64");
      size = buffer.length;
      body = buffer;
      contentType = "application/octet-stream";
    } else {
      // Plain string data - detect if it's JSON
      body = data;
      size = data.length;
      // Try to parse as JSON to determine content type
      try {
        JSON.parse(data);
        contentType = "application/json";
      } catch {
        contentType = "text/plain";
      }
    }

    // Upload to Walrus Publisher using HTTP PUT to /v1/blobs
    const response = await fetch(
      `${WALRUS_PUBLISHER}/v1/blobs?epochs=${epochs || 5}`,
      {
        method: "PUT",
        body: body,
        headers: {
          "Content-Type": contentType,
        },
      }
    );

    if (!response.ok) {
      const errorText = await response.text();
      return NextResponse.json(
        { error: `Walrus upload failed (${response.status}): ${errorText}` },
        { status: response.status }
      );
    }

    const result = await response.json();

    // Walrus returns either newlyCreated or alreadyCertified
    const blobId =
      result.newlyCreated?.blobObject?.blobId ||
      result.alreadyCertified?.blobId;

    if (!blobId) {
      return NextResponse.json(
        { error: "Walrus did not return a valid blob ID" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      cid: blobId,
      size: size,
      url: `${WALRUS_AGGREGATOR}/v1/blobs/${blobId}`,
    });
  } catch (error: any) {
    console.error("Error proxying Walrus upload:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload to Walrus" },
      { status: 500 }
    );
  }
}
