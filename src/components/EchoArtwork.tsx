import { useEffect, useRef, useState } from 'react';

export interface EchoArtworkProps {
  src: string;
  alt: string;
  loadingLabel: string;
  errorLabel: string;
  retryLabel: string;
  className?: string;
  imgClassName?: string;
  draggable?: boolean;
}

export function EchoArtwork({
  src,
  alt,
  loadingLabel,
  errorLabel,
  retryLabel,
  className = '',
  imgClassName = '',
  draggable,
}: EchoArtworkProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const resolvedSrc = retryCount > 0 ? `${src}?retry=${retryCount}` : src;

  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    if (img.complete) {
      setStatus(img.naturalWidth > 0 ? 'loaded' : 'error');
    }
  }, [resolvedSrc]);

  const handleRetry = () => {
    setStatus('loading');
    setRetryCount((prev) => prev + 1);
  };

  return (
    <div className={`echo-image-frame ${className}`.trim()}>
      {status === 'loading' && (
        <div
          role="status"
          aria-label={loadingLabel}
          className="echo-image-skeleton"
        />
      )}

      {status === 'error' ? (
        <div role="alert" className="echo-image-error">
          <p className="type-body" style={{ margin: 0 }}>
            {errorLabel}
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="btn-surface type-label focus-ring"
          >
            {retryLabel}
          </button>
        </div>
      ) : (
        <img
          ref={imgRef}
          src={resolvedSrc}
          alt={alt}
          width={440}
          height={440}
          draggable={draggable}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          className={`echo-image-img ${status === 'loaded' ? 'is-loaded' : ''} ${imgClassName}`.trim()}
        />
      )}
    </div>
  );
}
