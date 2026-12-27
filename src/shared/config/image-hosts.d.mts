export interface ImageHost {
  protocol: 'http' | 'https';
  hostname: string;
  port?: string;
  pathname: string;
}

export function imageHosts(): ImageHost[];
export function imageOrigins(): string[];
