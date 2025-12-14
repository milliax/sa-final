import { writeFileSync, existsSync, mkdirSync, rmSync, readdirSync, lstatSync } from 'fs';
import { join, normalize } from 'path';
import { execSync, spawn } from 'child_process';
import { randomUUID } from 'crypto';
import * as tar from 'tar';
import type { UploadRequest } from './types';
import type { MetricsManager } from './metrics';
import type { RouteOwnershipManager } from './route-ownership';

interface ResponseData {
  status: number;
  headers: { [key: string]: string };
  body: string;
}

export class UploadHandler {
  private metricsManager: MetricsManager;
  private ownershipManager: RouteOwnershipManager;
  private dataDir: string;

  constructor(metricsManager: MetricsManager, ownershipManager: RouteOwnershipManager, dataDir: string = '/data/pages') {
    this.metricsManager = metricsManager;
    this.ownershipManager = ownershipManager;
    this.dataDir = dataDir;

    // Ensure data directory exists
    if (!existsSync(this.dataDir)) {
      mkdirSync(this.dataDir, { recursive: true });
    }
  }

  async handleUpload(username: string, body: UploadRequest): Promise<ResponseData> {
    try {

      // Validate request
      const validation = this.validateRequest(body);
      if (!validation.valid) {
        return {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ error: validation.error })
        };
      }

      const route = validation.route!;
      const archiveBuffer = Buffer.from(body.website, 'base64');

      // Track original size for metrics
      const uploadBytes = archiveBuffer.length;

      // Generate temp paths
      const uuid = randomUUID();
      const tempArchivePath = `/tmp/upload-${uuid}.tar.xz`;
      const tempExtractPath = `/tmp/extract-${uuid}`;

      try {
        // Write archive to temp file
        writeFileSync(tempArchivePath, archiveBuffer);

        // Create extraction directory
        mkdirSync(tempExtractPath, { recursive: true });

        // Extract archive using node-tar and system xz
        await new Promise<void>((resolve, reject) => {
          const xz = spawn('xz', ['-d', '-c', tempArchivePath]);
          const extractor = tar.x({
            cwd: tempExtractPath
          });

          xz.stdout.pipe(extractor);

          xz.on('error', (err) => reject(new Error(`XZ error: ${err.message}`)));
          extractor.on('error', (err) => reject(new Error(`Tar error: ${err.message}`)));
          extractor.on('finish', resolve);
        });

        // Validate extracted content
        const validateResult = this.validateExtractedContent(tempExtractPath);
        if (!validateResult.valid) {
          throw new Error(validateResult.error);
        }

        // Determine target directory (route only, no username subdirectory)
        const targetDir = join(this.dataDir, route.substring(1)); // Remove leading /

        // Remove existing route if present (overwrite)
        if (existsSync(targetDir)) {
          rmSync(targetDir, { recursive: true, force: true });
        }

        // Move extracted content to target
        execSync(`mv "${tempExtractPath}" "${targetDir}"`, { stdio: 'pipe' });

        // Update metrics
        this.metricsManager.recordUpload(username, uploadBytes);

        // Record ownership
        this.ownershipManager.setOwner(route, username);

        // Clean up temp archive
        if (existsSync(tempArchivePath)) {
          rmSync(tempArchivePath);
        }

        return {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            success: true,
            message: `Page uploaded to ${route}`,
            bytes: uploadBytes,
          })
        };

      } catch (error) {
        // Clean up on error
        if (existsSync(tempArchivePath)) {
          rmSync(tempArchivePath);
        }
        if (existsSync(tempExtractPath)) {
          rmSync(tempExtractPath, { recursive: true, force: true });
        }
        throw error;
      }

    } catch (error) {
      console.error('Upload error:', error);
      return {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          error: 'Upload failed',
          details: error instanceof Error ? error.message : String(error)
        })
      };
    }
  }

  private validateRequest(body: any): { valid: boolean; route?: string; error?: string } {
    if (!body || typeof body !== 'object') {
      return { valid: false, error: 'Invalid JSON body' };
    }

    if (!body.route || typeof body.route !== 'string') {
      return { valid: false, error: 'Missing or invalid route field' };
    }

    if (!body.website || typeof body.website !== 'string') {
      return { valid: false, error: 'Missing or invalid website field' };
    }

    // Normalize route: add leading / if not present
    let route = body.route.trim();
    if (!route.startsWith('/')) {
      route = '/' + route;
    }

    // Normalize and validate route
    const normalized = normalize(route);

    if (normalized.includes('..')) {
      return { valid: false, error: 'Route cannot contain ..' };
    }

    if (!normalized.startsWith('/')) {
      return { valid: false, error: 'Invalid route path' };
    }

    // Validate base64
    try {
      Buffer.from(body.website, 'base64');
    } catch {
      return { valid: false, error: 'Invalid base64 encoding in website field' };
    }

    return { valid: true, route: normalized };
  }

  private validateExtractedContent(extractPath: string): { valid: boolean; error?: string } {
    try {
      // Check for symlinks that escape the directory
      const checkSymlinks = (dir: string): boolean => {
        const entries = readdirSync(dir);

        for (const entry of entries) {
          const fullPath = join(dir, entry);
          const stats = lstatSync(fullPath);

          if (stats.isSymbolicLink()) {
            // For now, reject all symlinks for safety
            return false;
          }

          if (stats.isDirectory()) {
            if (!checkSymlinks(fullPath)) {
              return false;
            }
          }
        }

        return true;
      };

      if (!checkSymlinks(extractPath)) {
        return { valid: false, error: 'Archive contains invalid symlinks' };
      }

      return { valid: true };

    } catch (error) {
      return { valid: false, error: 'Failed to validate extracted content' };
    }
  }
}
