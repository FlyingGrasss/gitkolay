import type { GitHubRelease, GitHubReleaseAsset } from "./types";

function parseTag(tag: string): { prefix: string; version: number[] } | null {
  const match = /\d+(?:\.\d+)*/.exec(tag);
  return match
    ? {
        prefix: tag.slice(0, match.index).replace(/v$/i, ""),
        version: match[0].split(".").map(Number),
      }
    : null;
}

function isOlder(a: number[], b: number[]): boolean {
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0);
    if (difference !== 0) return difference < 0;
  }
  return false;
}

/**
 * The newest stable release, or undefined when the list does not make it clear.
 * `complete` says whether the list holds every release of the project.
 */
export function findLatest(
  releases: GitHubRelease[],
  complete: boolean,
): GitHubRelease | null | undefined {
  const stable = releases.filter((release) => !release.prerelease);
  if (stable.length === 0) return complete ? (releases[0] ?? null) : undefined;
  if (stable.length === 1 && complete) return stable[0];

  const newest = parseTag(stable[0].tag_name);
  const clear =
    newest !== null &&
    stable.every((release) => {
      const other = parseTag(release.tag_name);
      return (
        other !== null &&
        other.prefix === newest.prefix &&
        !isOlder(newest.version, other.version)
      );
    });

  return clear ? stable[0] : undefined;
}

export type Platform = "windows" | "mac" | "linux" | "android" | "other";
type Arch = "x64" | "x86" | "arm64" | "arm" | "universal" | null;

export const PLATFORM_LABELS: Record<Platform, string> = {
  windows: "Windows",
  mac: "Mac",
  linux: "Linux",
  android: "Android",
  other: "Diğer dosyalar",
};

const PLATFORM_ORDER: Platform[] = [
  "windows",
  "mac",
  "linux",
  "android",
  "other",
];

// Checksums, signatures, update metadata and debug symbols: no use to visitors.
const TECHNICAL_EXTENSION =
  /\.(sha\d*(sum)?|md5|asc|sig|sigstore|minisig|pem|crt|blockmap|ya?ml|jsonl?|txt|sbom|zsync|pdb|delta|nupkg)$/i;
const TECHNICAL_NAME =
  /checksum|sha\d+sums?|(^|[-_.])(debug|dbgsym|debuginfo|symbols|pdbs?|dsyms?|src|sources?)([-_.]|$)/i;

export function isTechnicalFile(name: string): boolean {
  // Some projects (Termux) only publish installable APKs named "debug".
  if (/\.apk$/i.test(name)) return false;
  return TECHNICAL_EXTENSION.test(name) || TECHNICAL_NAME.test(name);
}

export function detectAssetPlatform(name: string): Platform {
  if (/\.(exe|msi|msix|msixbundle|appx|appxbundle)$/i.test(name)) return "windows";
  if (/\.(dmg|pkg)$/i.test(name)) return "mac";
  if (/\.apk$/i.test(name)) return "android";
  if (/\.(deb|rpm|appimage|flatpak|snap)$|\.pkg\.tar\.\w+$/i.test(name)) {
    return "linux";
  }
  if (/android/i.test(name)) return "android";
  // Must run before the Windows check: "darwin" contains "win".
  if (/darwin|macos|osx|apple|(^|[^a-z])mac([^a-z]|$)/i.test(name)) return "mac";
  if (/linux|ubuntu|debian|fedora/i.test(name)) return "linux";
  if (/windows|(^|[^a-z])win([^a-z]|$)/i.test(name)) return "windows";
  return "other";
}

function detectArch(name: string): Arch {
  if (/universal/i.test(name)) return "universal";
  if (/arm64|aarch64/i.test(name)) return "arm64";
  if (/x86[-_]64|x64|amd64|win64|64-?bit/i.test(name)) return "x64";
  if (/armv\d|armhf|armeabi/i.test(name)) return "arm";
  if (/x86|i[36]86|ia32|win32|32-?bit/i.test(name)) return "x86";
  // OBS style: "macOS-Apple.dmg" and "macOS-Intel.dmg".
  if (/intel/i.test(name)) return "x64";
  if (/apple|silicon/i.test(name)) return "arm64";
  return null;
}

function archLabel(platform: Platform, arch: Arch): string | null {
  if (!arch) return null;
  if (platform === "mac") {
    if (arch === "arm64") return "Apple Silicon (M serisi)";
    if (arch === "universal") return "Tüm Mac'ler";
    return "Intel";
  }
  const labels = {
    x64: "64 bit",
    x86: "32 bit",
    arm64: "ARM 64 bit",
    arm: "ARM 32 bit",
    universal: "Tüm cihazlar",
  };
  return labels[arch];
}

export function describeAsset(name: string): string | null {
  const parts: string[] = [];

  if (/portable/i.test(name)) {
    parts.push("Kurulumsuz sürüm");
  } else if (/\.(exe|msi|msix|msixbundle|appx|appxbundle|dmg|pkg|deb|rpm|apk)$/i.test(name)) {
    parts.push("Uygulama dosyası");
  } else if (/\.(zip|7z|rar|tar|tgz|gz|xz|bz2|zst)$/i.test(name)) {
    parts.push("Sıkıştırılmış dosya");
  }

  const arch = archLabel(detectAssetPlatform(name), detectArch(name));
  if (arch) parts.push(arch);

  return parts.length > 0 ? parts.join(" · ") : null;
}

const EXTENSION_SCORES: Record<Exclude<Platform, "other">, Array<[RegExp, number]>> = {
  windows: [
    [/\.exe$/i, 40],
    [/\.msi$/i, 35],
    [/\.(msix|appx)(bundle)?$/i, 30],
    [/\.zip$/i, 15],
    [/\.7z$/i, 5],
  ],
  mac: [
    [/\.dmg$/i, 40],
    [/\.pkg$/i, 35],
    [/\.zip$/i, 20],
    [/\.(tgz|tar\.\w+)$/i, 5],
  ],
  linux: [
    // .deb and .rpm only fit some distributions, so visitors pick those.
    [/\.appimage$/i, 40],
    [/\.flatpak$/i, 30],
    [/\.(tgz|tar\.\w+)$/i, 11],
  ],
  android: [[/\.apk$/i, 40]],
};

const ARCH_SCORES: Record<
  Exclude<Platform, "other">,
  Partial<Record<Exclude<Arch, null>, number>>
> = {
  windows: { x64: 2, x86: -10, arm64: -100, arm: -100 },
  // Browsers hide the Mac's processor, and arm64 builds fail on Intel.
  mac: { universal: 30, arm64: -100, arm: -100 },
  linux: { x64: 2, x86: -10, arm64: -100, arm: -100 },
  android: { universal: 6, arm64: 5, arm: 1, x64: -10, x86: -10 },
};

/** Best file for the visitor's device, or null when nothing clearly fits. */
export function pickAsset(
  assets: GitHubReleaseAsset[],
  platform: Platform | null,
): GitHubReleaseAsset | null {
  if (!platform || platform === "other") return null;

  let best: GitHubReleaseAsset | null = null;
  let bestScore = 0;

  for (const asset of assets) {
    if (isTechnicalFile(asset.name)) continue;
    if (detectAssetPlatform(asset.name) !== platform) continue;

    const extension = EXTENSION_SCORES[platform].find(([pattern]) =>
      pattern.test(asset.name),
    );
    if (!extension) continue;
    if (
      platform === "linux" &&
      /ubuntu|debian|fedora|\.pkg\.tar\./i.test(asset.name)
    ) {
      continue;
    }

    const arch = detectArch(asset.name);
    let score = extension[1] + ((arch && ARCH_SCORES[platform][arch]) || 0);
    if (/setup|install/i.test(asset.name)) score += 3;
    if (/portable/i.test(asset.name)) score -= 3;
    if (/debug/i.test(asset.name)) score -= 20;

    if (score > bestScore) {
      best = asset;
      bestScore = score;
    }
  }

  // Separate Intel and Apple Silicon builds: let the visitor choose.
  if (
    platform === "mac" &&
    best &&
    detectArch(best.name) === "x64" &&
    assets.some(
      (asset) =>
        !isTechnicalFile(asset.name) &&
        detectAssetPlatform(asset.name) === "mac" &&
        detectArch(asset.name) === "arm64",
    )
  ) {
    return null;
  }

  return best;
}

export function groupAssets(
  assets: GitHubReleaseAsset[],
  visitor: Platform | null,
): Array<{ platform: Platform; assets: GitHubReleaseAsset[] }> {
  const order = visitor
    ? [visitor, ...PLATFORM_ORDER.filter((item) => item !== visitor)]
    : PLATFORM_ORDER;

  return order
    .map((platform) => ({
      platform,
      assets: assets.filter(
        (asset) => detectAssetPlatform(asset.name) === platform,
      ),
    }))
    .filter((group) => group.assets.length > 0);
}

export function detectVisitorPlatform(
  userAgent: string,
  maxTouchPoints: number,
): Platform | null {
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return null;
  if (/windows/i.test(userAgent)) return "windows";
  // iPads report themselves as Macs but have a touch screen.
  if (/macintosh/i.test(userAgent)) return maxTouchPoints > 1 ? null : "mac";
  if (/linux (aarch64|arm)/i.test(userAgent)) return null;
  if (/linux/i.test(userAgent)) return "linux";
  return null;
}
