// The site may be served from a sub-path (GitHub Pages: /harrys-slices/), set via `base` in
// astro.config.mjs. Every root-relative link or asset path must go through url().
const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefix a root-relative path ('/menu', '/images/x.jpg') with the deploy base. Other URLs pass through. */
export const url = (path: string): string => (path.startsWith('/') && !path.startsWith('//') ? base + path : path);
