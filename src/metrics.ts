import { readFileSync, writeFileSync, existsSync } from 'fs';
import type { MetricsData } from './types';

export class MetricsManager {
  private metricsFilePath: string;
  private data: MetricsData;

  constructor(metricsFilePath: string = '/data/metrics.json') {
    this.metricsFilePath = metricsFilePath;
    this.data = this.loadMetrics();
  }

  private loadMetrics(): MetricsData {
    if (existsSync(this.metricsFilePath)) {
      try {
        const content = readFileSync(this.metricsFilePath, 'utf-8');
        const parsed = JSON.parse(content);
        console.log(`Loaded metrics from ${this.metricsFilePath}`);
        return parsed;
      } catch (error) {
        console.error('Failed to load metrics, starting fresh:', error);
      }
    }

    return { uploads: {} };
  }

  private saveMetrics(): void {
    try {
      writeFileSync(this.metricsFilePath, JSON.stringify(this.data, null, 2));
    } catch (error) {
      console.error('Failed to save metrics:', error);
    }
  }

  recordUpload(username: string, bytes: number): void {
    if (!this.data.uploads[username]) {
      this.data.uploads[username] = { count: 0, bytes: 0 };
    }

    this.data.uploads[username].count += 1;
    this.data.uploads[username].bytes += bytes;

    this.saveMetrics();
  }

  getPrometheusFormat(): string {
    const lines: string[] = [];

    // Calculate totals
    let totalUploads = 0;
    let totalBytes = 0;
    for (const stats of Object.values(this.data.uploads)) {
      totalUploads += stats.count;
      totalBytes += stats.bytes;
    }

    lines.push('# HELP pages_upload_total Number of page uploads');
    lines.push('# TYPE pages_upload_total counter');
    lines.push(`pages_upload_total ${totalUploads}`);
    for (const [username, stats] of Object.entries(this.data.uploads)) {
      lines.push(`pages_upload_total{user="${username}"} ${stats.count}`);
    }

    lines.push('');
    lines.push('# HELP pages_upload_bytes_total Total bytes uploaded');
    lines.push('# TYPE pages_upload_bytes_total counter');
    lines.push(`pages_upload_bytes_total ${totalBytes}`);
    for (const [username, stats] of Object.entries(this.data.uploads)) {
      lines.push(`pages_upload_bytes_total{user="${username}"} ${stats.bytes}`);
    }

    return lines.join('\n') + '\n';
  }
}
