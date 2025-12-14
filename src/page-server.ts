import { readFileSync, existsSync, lstatSync } from 'fs';
import { join, extname } from 'path';

interface ResponseData {
  status: number;
  headers: { [key: string]: string };
  body: string | Buffer;
}

export class PageServer {
  private dataDir: string;

  constructor(dataDir: string = '/data/pages') {
    this.dataDir = dataDir;
  }

  servePage(requestPath: string): ResponseData {
    try {
      // Normalize path
      let normalizedPath = requestPath;
      if (normalizedPath === '/' || normalizedPath === '') {
        return this.notFoundResponse();
      }

      // Remove leading slash for join
      const pathWithoutSlash = normalizedPath.startsWith('/')
        ? normalizedPath.substring(1)
        : normalizedPath;

      // Build file path: /data/pages/<path>
      const filePath = join(this.dataDir, pathWithoutSlash);

      // Security check: ensure path is within data directory
      if (!filePath.startsWith(this.dataDir)) {
        return this.notFoundResponse();
      }

      // Check if file exists
      if (!existsSync(filePath)) {
        // Try index.html if path is a directory
        const indexPath = join(filePath, 'index.html');
        if (existsSync(indexPath) && lstatSync(indexPath).isFile()) {
          return this.serveFile(indexPath);
        }
        return this.notFoundResponse();
      }

      const stats = lstatSync(filePath);

      // If directory, try to serve index.html
      if (stats.isDirectory()) {
        const indexPath = join(filePath, 'index.html');
        if (existsSync(indexPath) && lstatSync(indexPath).isFile()) {
          return this.serveFile(indexPath);
        }
        return this.notFoundResponse();
      }

      // Serve file
      if (stats.isFile()) {
        return this.serveFile(filePath);
      }

      return this.notFoundResponse();

    } catch (error) {
      console.error('Page serve error:', error);
      return {
        status: 500,
        headers: { 'Content-Type': 'text/plain' },
        body: 'Internal Server Error'
      };
    }
  }

  private serveFile(filePath: string): ResponseData {
    try {
      const content = readFileSync(filePath);
      const mimeType = this.getMimeType(filePath);

      return {
        status: 200,
        headers: {
          'Content-Type': mimeType,
          'Cache-Control': 'public, max-age=3600',
        },
        body: content
      };
    } catch (error) {
      console.error('File read error:', error);
      return this.notFoundResponse();
    }
  }

  private notFoundResponse(): ResponseData {
    return {
      status: 404,
      headers: { 'Content-Type': 'text/plain' },
      body: 'Not Found'
    };
  }

  private getMimeType(filePath: string): string {
    const ext = extname(filePath).toLowerCase();
    const mimeTypes: { [key: string]: string } = {
      '.html': 'text/html',
      '.htm': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.json': 'application/json',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.ico': 'image/x-icon',
      '.txt': 'text/plain',
      '.xml': 'application/xml',
      '.pdf': 'application/pdf',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.ttf': 'font/ttf',
      '.eot': 'application/vnd.ms-fontobject',
    };

    return mimeTypes[ext] || 'application/octet-stream';
  }
}
