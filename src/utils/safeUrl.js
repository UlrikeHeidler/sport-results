/**
 * Returns the URL only if it is an absolute https: URL, otherwise ''.
 * Used for image URLs that come from third-party APIs so a malformed or
 * non-HTTPS value (http:, javascript:, data:, relative paths) is never rendered.
 */
export const safeImageUrl = (value) => {
  if (typeof value !== 'string' || !value) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' ? url.href : '';
  } catch {
    return '';
  }
};

export default safeImageUrl;
