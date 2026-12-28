import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DIST_DIR = path.resolve(__dirname, 'dist');
const INDEX_FILE = path.join(DIST_DIR, 'index.html');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
};

const TEXT_EXTENSIONS = new Set([
  '.html',
  '.js',
  '.mjs',
  '.css',
  '.json',
  '.webmanifest',
  '.svg',
  '.txt',
  '.xml',
  '.map',
]);

const BASE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const realDistDir = (() => {
  try {
    return fs.realpathSync(DIST_DIR);
  } catch {
    return null;
  }
})();

function getRequestMethod(event) {
  if (!event || typeof event !== 'object') return 'GET';
  const method =
    event.requestContext?.http?.method ||
    event.httpMethod ||
    'GET';
  return String(method).toUpperCase();
}

function getRequestPath(event) {
  if (!event || typeof event !== 'object') return '/';
  const raw = event.rawPath || event.path || '/';
  return typeof raw === 'string' && raw.length > 0 ? raw : '/';
}

function acceptsGzip(event) {
  const headers = event?.headers;
  if (!headers || typeof headers !== 'object') return false;
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === 'accept-encoding' && typeof value === 'string') {
      return /\bgzip\b/i.test(value);
    }
  }
  return false;
}

function isConfinedFile(targetPath) {
  if (!realDistDir) return false;
  if (!targetPath.startsWith(DIST_DIR + path.sep)) return false;
  try {
    const stat = fs.statSync(targetPath);
    if (!stat.isFile()) return false;
    const realTarget = fs.realpathSync(targetPath);
    return realTarget.startsWith(realDistDir + path.sep);
  } catch {
    return false;
  }
}

function buildTextResponse(statusCode, message) {
  return {
    statusCode,
    headers: {
      ...BASE_HEADERS,
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: message,
  };
}

function serveFile(filePath, event, isHead) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isText = TEXT_EXTENSIONS.has(ext);
  const isHtml = ext === '.html';
  const isHashedAsset = /-[a-zA-Z0-9_-]{8,}\.[a-zA-Z0-9]+$/.test(path.basename(filePath));

  const cacheControl = isHtml
    ? 'no-cache'
    : isHashedAsset
      ? 'public, max-age=31536000, immutable'
      : 'public, max-age=86400';

  const headers = {
    ...BASE_HEADERS,
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
  };

  if (isHead) {
    return {
      statusCode: 200,
      headers,
      body: '',
    };
  }

  const buffer = fs.readFileSync(filePath);

  if (isText) {
    if (acceptsGzip(event) && buffer.length > 1024) {
      const compressed = gzipSync(buffer);
      return {
        statusCode: 200,
        headers: {
          ...headers,
          'Content-Encoding': 'gzip',
          Vary: 'Accept-Encoding',
        },
        isBase64Encoded: true,
        body: compressed.toString('base64'),
      };
    }

    return {
      statusCode: 200,
      headers: {
        ...headers,
        Vary: 'Accept-Encoding',
      },
      body: buffer.toString('utf8'),
    };
  }

  return {
    statusCode: 200,
    headers,
    isBase64Encoded: true,
    body: buffer.toString('base64'),
  };
}

export const handler = async (event) => {
  const method = getRequestMethod(event);
  if (method !== 'GET' && method !== 'HEAD') {
    return buildTextResponse(405, 'Method Not Allowed');
  }

  if (!realDistDir || !isConfinedFile(INDEX_FILE)) {
    return {
      statusCode: 500,
      headers: {
        ...BASE_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({
        error: 'Build output not found (dist/index.html). Run "npm run build" before packaging index.mjs and dist/ for AWS Lambda.',
      }),
    };
  }

  const rawPath = getRequestPath(event);
  const pathOnly = rawPath.split('?')[0];

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(pathOnly);
  } catch {
    return buildTextResponse(400, 'Bad Request');
  }

  if (decodedPath.includes('\0')) {
    return buildTextResponse(400, 'Bad Request');
  }

  const trimmed = decodedPath.replace(/^\/+/, '');
  const segments = trimmed.split('/').filter(Boolean);
  if (segments.some((seg) => seg.startsWith('.'))) {
    return buildTextResponse(403, 'Forbidden');
  }

  const isHead = method === 'HEAD';

  if (trimmed === '') {
    return serveFile(INDEX_FILE, event, isHead);
  }

  const candidatePath = path.resolve(DIST_DIR, trimmed);
  if (isConfinedFile(candidatePath)) {
    return serveFile(candidatePath, event, isHead);
  }

  // Only fall back to index.html for extension-less SPA routes
  if (!path.extname(trimmed)) {
    return serveFile(INDEX_FILE, event, isHead);
  }

  return buildTextResponse(404, 'Not Found');
};
