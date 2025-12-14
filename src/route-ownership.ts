import { readFileSync, writeFileSync, existsSync } from 'fs';

interface RouteOwnership {
  [route: string]: string; // route -> username
}

export class RouteOwnershipManager {
  private ownershipFilePath: string;
  private ownership: RouteOwnership;

  constructor(ownershipFilePath: string = '/data/route-ownership.json') {
    this.ownershipFilePath = ownershipFilePath;
    this.ownership = this.loadOwnership();
  }

  private loadOwnership(): RouteOwnership {
    if (existsSync(this.ownershipFilePath)) {
      try {
        const content = readFileSync(this.ownershipFilePath, 'utf-8');
        return JSON.parse(content);
      } catch (error) {
        console.error('Failed to load route ownership, starting fresh:', error);
      }
    }
    return {};
  }

  private saveOwnership(): void {
    try {
      writeFileSync(this.ownershipFilePath, JSON.stringify(this.ownership, null, 2));
    } catch (error) {
      console.error('Failed to save route ownership:', error);
    }
  }

  setOwner(route: string, username: string): void {
    // Normalize route to always start with /
    const normalizedRoute = route.startsWith('/') ? route : '/' + route;
    this.ownership[normalizedRoute] = username;
    this.saveOwnership();
  }

  getOwner(route: string): string | null {
    // Normalize route to always start with /
    const normalizedRoute = route.startsWith('/') ? route : '/' + route;
    return this.ownership[normalizedRoute] || null;
  }

  isOwner(route: string, username: string): boolean {
    const owner = this.getOwner(route);
    return owner === username;
  }
}
