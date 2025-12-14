export interface UploadRequest {
  route: string;
  website: string; // base64 encoded .tar.xz
}

export interface MetricsData {
  uploads: {
    [username: string]: {
      count: number;
      bytes: number;
    };
  };
}

export interface UserCredentials {
  username: string;
  password: string;
}
