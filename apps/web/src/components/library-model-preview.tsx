'use client';
import { useEffect, useRef, useState } from 'react';
import { Box } from 'lucide-react';
/** Prefer saved captures; lazily render the actual model when a capture is missing. */
export function LibraryModelPreview({
  src,
  title,
  modelUrl,
}: {
  src?: string | null;
  title: string;
  modelUrl?: string;
}) {
  return (
    <ModelPreviewImage
      key={`${src ?? ''}:${modelUrl ?? ''}`}
      src={src}
      title={title}
      modelUrl={modelUrl}
    />
  );
}
function ModelPreviewImage({
  src,
  title,
  modelUrl,
}: {
  src?: string | null;
  title: string;
  modelUrl?: string;
}) {
  const [usable, setUsable] = useState(false);
  const [failed, setFailed] = useState(false);
  const [rendered, setRendered] = useState<string>();
  const container = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if ((src && !failed) || !modelUrl || !container.current) return;
    let cancelled = false;
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      void import('../lib/render-model-thumbnail')
        .then(({ renderModelThumbnail }) => renderModelThumbnail(modelUrl))
        .then((url) => {
          if (!cancelled) setRendered(url);
        })
        .catch(() => {
          /* The open-model action remains available when WebGL is unavailable. */
        });
    });
    observer.observe(container.current);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [src, failed, modelUrl]);
  const image = rendered ?? (failed ? undefined : src);
  return (
    <span ref={container} className="library-model-preview">
      <span className="library-preview-placeholder" aria-hidden="true">
        <Box size={40} strokeWidth={1.25} />
        <span>3D model</span>
        <small>Open to explore</small>
      </span>
      {image && (
        <img
          loading="lazy"
          src={image}
          alt={`Preview of ${title}`}
          className={usable ? 'is-usable' : ''}
          onError={() => {
            setUsable(false);
            setFailed(true);
          }}
          onLoad={(event) => {
            // Reject empty legacy captures. Remote thumbnails may taint the canvas;
            // that only prevents inspection and does not make the image unusable.
            try {
              const canvas = document.createElement('canvas');
              canvas.width = canvas.height = 24;
              const context = canvas.getContext('2d');
              if (!context) {
                setUsable(true);
                return;
              }
              context.drawImage(event.currentTarget, 0, 0, 24, 24);
              const pixels = context.getImageData(0, 0, 24, 24).data;
              let visible = 0;
              for (let i = 0; i < pixels.length; i += 4)
                if (
                  pixels[i + 3]! > 30 &&
                  Math.max(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) > 35
                )
                  visible++;
              const valid = visible / (24 * 24) > 0.06;
              setUsable(valid);
              if (!valid) setFailed(true);
            } catch {
              setUsable(true);
            }
          }}
        />
      )}
    </span>
  );
}
