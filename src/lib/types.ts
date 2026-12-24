export interface GitHubOwner {
  login: string;
  avatar_url: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  full_name: string;
  owner: GitHubOwner;
  description: string | null;
  homepage: string | null;
  updated_at: string;
  html_url: string;
  stargazers_count: number;
}

export interface GitHubReleaseAsset {
  id: number;
  name: string;
  size: number;
  browser_download_url: string;
}

export interface GitHubRelease {
  id: number;
  name: string | null;
  tag_name: string;
  html_url: string;
  prerelease: boolean;
  published_at: string | null;
  created_at: string;
  assets: GitHubReleaseAsset[];
}
