import express, { Request, Response } from 'express';
import { AuthManager } from './auth';
import { MetricsManager } from './metrics';
import { UploadHandler } from './upload-handler';
import { PageServer } from './page-server';
import { RouteOwnershipManager } from './route-ownership';

const PORT = 3000;
const USERS_FILE = process.env.USERS_FILE || '/root/users.txt';
const DATA_DIR = '/data/pages';
const METRICS_FILE = '/data/metrics.json';
const OWNERSHIP_FILE = '/data/route-ownership.json';

// Initialize Express app
const app = express();

// Parse JSON bodies
app.use(express.json({ limit: '100mb' }));

// Request logging middleware
app.use((req: Request, res: Response, next: any) => {
  const ip = req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.ip || req.socket.remoteAddress;
  const timestamp = new Date().toISOString();

  let bodyLog = '';
  if (req.body && Object.keys(req.body).length > 0) {
    const bodyStr = JSON.stringify(req.body);
    // Truncate large bodies (e.g., base64 uploads)
    if (bodyStr.length > 1000) {
      bodyLog = ` - Body: ${bodyStr.substring(0, 1000)}... [truncated, total length: ${bodyStr.length}]`;
    } else {
      bodyLog = ` - Body: ${bodyStr}`;
    }
  }

  console.log(`[${timestamp}] ${req.method} ${req.path} - IP: ${ip} - User-Agent: ${req.headers['user-agent'] || 'N/A'}${bodyLog}`);
  next();
});

// Initialize managers
const authManager = new AuthManager(USERS_FILE);
const metricsManager = new MetricsManager(METRICS_FILE);
const ownershipManager = new RouteOwnershipManager(OWNERSHIP_FILE);
const uploadHandler = new UploadHandler(metricsManager, ownershipManager, DATA_DIR);
const pageServer = new PageServer(DATA_DIR);

// Handle /metrics endpoint (public access, no auth required)
app.get('/metrics', (req: Request, res: Response) => {
  const metricsText = metricsManager.getPrometheusFormat();
  res.set('Content-Type', 'text/plain; version=0.0.4').send(metricsText);
});

// Handle POST requests as upload (requires authentication)
app.post('/', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const username = authManager.validateAuth(authHeader || null);

  if (!username) {
    return authManager.sendAuthResponse(res);
  }

  console.log(`${req.method} ${req.path} - User: ${username}`);

  const contentType = req.headers['content-type'];
  if (!contentType || !contentType.includes('application/json')) {
    return res.status(400).json({ error: 'Content-Type must be application/json' });
  }

  try {
    const result = await uploadHandler.handleUpload(username, req.body);
    res.status(result.status).set(result.headers).send(result.body);
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({
      error: 'Upload failed',
      details: error instanceof Error ? error.message : String(error)
    });
  }
});

// Handle GET requests as page serving (requires authentication)
// URL structure: /<route>/file.html
app.get('/*', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const username = authManager.validateAuth(authHeader || null);

  if (!username) {
    return authManager.sendAuthResponse(res);
  }

  // Extract the route (first path segment)
  const pathParts = req.path.split('/').filter(p => p.length > 0);
  if (pathParts.length === 0) {
    return res.status(404).send('Not Found');
  }

  const route = '/' + pathParts[0];

  // Check ownership
  const owner = ownershipManager.getOwner(route);
  if (!owner) {
    return res.status(404).send('Not Found');
  }

  if (owner !== username) {
    return res.status(403).send('Forbidden: Access denied');
  }

  console.log(`${req.method} ${req.path} - User: ${username}`);

  const result = pageServer.servePage(req.path);
  res.status(result.status).set(result.headers).send(result.body);
});

// Error handler
app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Server error:', err);
  res.status(500).send('Internal Server Error');
});

// Start server
app.listen(PORT, () => {
  console.log(`HTTP/3 Pages Service running on port ${PORT}`);
  console.log(`Loaded users from: ${USERS_FILE}`);
  console.log(`Data directory: ${DATA_DIR}`);
  console.log(`Metrics file: ${METRICS_FILE}`);
});
