// Videos above this size are compressed on the phone before uploading, so
// staff on mobile data aren't stuck sending huge camera files.
export const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;

// Aim a little under the limit to leave room for the audio track and for the
// encoder overshooting its bitrate.
const TARGET_SIZE_BITS = 45 * 1024 * 1024 * 8;
const AUDIO_BITRATE_ALLOWANCE = 160_000;
const MAX_VIDEO_BITRATE = 2_500_000; // clear at 720p
const MAX_DIMENSION = 1280; // 720p

/**
 * Re-encodes a video as 720p H.264 MP4, at a bitrate chosen so the result fits
 * under MAX_VIDEO_SIZE_BYTES. Runs on the phone's own video encoder via
 * WebCodecs; mediabunny is only downloaded when a video actually needs it.
 * Throws if this device's browser can't decode or encode the video.
 */
export async function compressVideo(file: File, onProgress: (progress: number) => void): Promise<File> {
  const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, Quality } =
    await import("mediabunny");

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const duration = await input.computeDuration();
  const bitrate = Math.min(MAX_VIDEO_BITRATE, TARGET_SIZE_BITS / duration - AUDIO_BITRATE_ALLOWANCE);

  const target = new BufferTarget();
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new Mp4OutputFormat(), target }),
    video: async (track) => {
      const width = await track.getDisplayWidth();
      const height = await track.getDisplayHeight();
      const resize =
        Math.max(width, height) <= MAX_DIMENSION
          ? {}
          : width >= height
            ? { width: MAX_DIMENSION }
            : { height: MAX_DIMENSION };
      return { ...resize, codec: "avc", quality: new Quality({ bitrate }), forceTranscode: true };
    },
    showWarnings: false,
  });
  if (!conversion.isValid) {
    throw new Error("This video can't be compressed on this device");
  }

  conversion.onProgress = onProgress;
  await conversion.execute();

  const baseName = file.name.replace(/\.[^.]*$/, "") || "video";
  return new File([target.buffer!], `${baseName}.mp4`, { type: "video/mp4" });
}
