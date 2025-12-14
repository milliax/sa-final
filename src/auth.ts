import { readFileSync } from 'fs';

export class AuthManager {
  private users: Map<string, string> = new Map();

  constructor(usersFilePath: string) {
    this.loadUsers(usersFilePath);
  }

  private loadUsers(filePath: string): void {
    try {
      const content = readFileSync(filePath, 'utf-8');
      const lines = content.split('\n').filter(line => line.trim() !== '');

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue;

        // Support two formats:
        // 1. username:password (explicit password)
        // 2. username (password equals username)
        if (trimmedLine.includes(':')) {
          const [username, password] = trimmedLine.split(':', 2);
          if (username && password) {
            this.users.set(username.trim(), password.trim());
          }
        } else {
          // Username-only format: password equals username
          const username = trimmedLine;
          this.users.set(username, username);
        }
      }

      console.log(`Loaded ${this.users.size} users from ${filePath}`);
    } catch (error) {
      console.error(`Failed to load users file: ${error}`);
      throw error;
    }
  }

  validateAuth(authHeader: string | null): string | null {
    if (!authHeader || !authHeader.startsWith('Basic ')) {
      return null;
    }

    try {
      const base64Credentials = authHeader.slice(6);
      const credentials = Buffer.from(base64Credentials, 'base64').toString('utf-8');
      const colonIndex = credentials.indexOf(':');

      if (colonIndex === -1) {
        return null;
      }

      const username = credentials.substring(0, colonIndex);
      const password = credentials.substring(colonIndex + 1);

      if (!username || !password) {
        return null;
      }

      const expectedPassword = this.users.get(username);
      if (!expectedPassword || expectedPassword !== password) {
        return null;
      }

      return username;
    } catch (error) {
      console.error('Auth validation error:', error);
      return null;
    }
  }

  sendAuthResponse(res: any): void {
    res.status(401)
      .set('WWW-Authenticate', 'Basic realm="Pages Service"')
      .set('Content-Type', 'text/plain')
      .send('Unauthorized');
  }
}
