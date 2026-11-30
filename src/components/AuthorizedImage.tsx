import { ReactNode, useEffect, useState } from 'react';

interface AuthorizedImageProps {
  src?: string | null;
  token?: string;
  alt: string;
  className?: string;
  fallback: ReactNode;
}

export function AuthorizedImage({
  src,
  token,
  alt,
  className = '',
  fallback,
}: AuthorizedImageProps) {
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(() =>
    src && !src.startsWith('/api/') ? src : null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!src) {
      setResolvedSrc(null);
      return;
    }
    if (!src.startsWith('/api/')) {
      setResolvedSrc(src);
      return;
    }

    let cancelled = false;
    let createdObjectUrl: string | null = null;
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    fetch(src, {
      credentials: 'include',
      headers: Object.keys(headers).length > 0 ? headers : undefined,
    })
      .then((res) => {
        if (!res.ok) throw new Error('Photo fetch failed');
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        createdObjectUrl = URL.createObjectURL(blob);
        setResolvedSrc(createdObjectUrl);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedSrc(null);
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (createdObjectUrl) {
        URL.revokeObjectURL(createdObjectUrl);
      }
    };
  }, [src, token]);

  if (!src || failed || !resolvedSrc) {
    return <>{fallback}</>;
  }

  return (
    <img
      src={resolvedSrc}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
