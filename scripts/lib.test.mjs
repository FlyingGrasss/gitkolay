import assert from "node:assert/strict";
import test from "node:test";
import { isValidRepo, parseSearchInput } from "../src/lib/links.ts";
import {
  detectAssetPlatform,
  detectVisitorPlatform,
  findLatest,
  isTechnicalFile,
  pickAsset,
} from "../src/lib/releases.ts";

const files = (...names) => names.map((name, id) => ({ id, name }));
const picked = (names, platform) => pickAsset(files(...names), platform)?.name ?? null;

test("links and owner/repo open the project, names are searched", () => {
  const repo = { kind: "repo", owner: "obsproject", repo: "obs-studio" };
  for (const input of [
    "https://github.com/obsproject/obs-studio",
    " github.com/obsproject/obs-studio/ ",
    "https://www.github.com/obsproject/obs-studio/releases/tag/30.0?x=1#y",
    "https://github.com/obsproject/obs-studio.git",
    "obsproject/obs-studio",
  ]) {
    assert.deepEqual(parseSearchInput(input), repo, input);
  }
  assert.deepEqual(parseSearchInput("obs studio"), { kind: "search", query: "obs studio" });
  assert.deepEqual(parseSearchInput("https://github.com/videolan"), {
    kind: "search",
    query: "user:videolan",
  });
  assert.equal(parseSearchInput("https://evil.com/github.com/a/b").kind, "search");
});

test("project addresses cannot reach other API endpoints", () => {
  assert.equal(isValidRepo("obsproject", "obs-studio"), true);
  assert.equal(isValidRepo("octocat", ".github"), true);
  for (const [owner, repo] of [["..", "emojis"], ["octocat", ".."], ["", "x"], ["x", ""], ["a/b", "c"]]) {
    assert.equal(isValidRepo(owner, repo), false, `${owner}/${repo}`);
  }
});

test("latest release is read from the list only when it is clear", () => {
  const list = (...tags) =>
    tags.map((tag, id) => ({ id, tag_name: tag, prerelease: /beta|rc/.test(tag) }));
  const latest = (tags, complete = false) => findLatest(list(...tags), complete)?.tag_name;

  assert.equal(latest(["33.1.0-beta1", "33.0.3", "33.0.2"]), "33.0.3");
  assert.equal(latest(["v1.10.0", "1.9.0"]), "v1.10.0");
  assert.equal(latest(["v1.9.5", "v2.0.0"]), undefined, "patch to an old version");
  assert.equal(latest(["cli-v2.0", "app-v1.0"]), undefined, "two products");
  assert.equal(latest(["nightly", "v1.0"]), undefined, "no version number");
  assert.equal(latest(["v2-beta", "v1-beta"]), undefined, "stable may be further back");
  assert.equal(latest(["v2-beta", "v1-beta"], true), "v2-beta");
  assert.equal(latest(["nightly"], true), "nightly");
  assert.equal(findLatest([], true), null);
});

test("darwin files are Mac files, not Windows files", () => {
  assert.equal(detectAssetPlatform("tool-darwin-arm64.zip"), "mac");
  assert.equal(detectAssetPlatform("tool-win-x64.zip"), "windows");
  assert.equal(detectAssetPlatform("tool-win32-x64.zip"), "windows");
  assert.equal(detectAssetPlatform("tool-linux-amd64.tar.gz"), "linux");
  assert.equal(detectAssetPlatform("app-android-arm64.zip"), "android");
});

test("checksums, signatures and symbols are technical", () => {
  for (const name of ["a.exe.sha256", "SHA256SUMS", "latest.yml", "a.exe.blockmap", "a.dmg.asc", "a-pdbs.zip"]) {
    assert.equal(isTechnicalFile(name), true, name);
  }
  assert.equal(isTechnicalFile("App-Setup-1.0.exe"), false);
});

test("the main button offers a file that runs on the visitor's device", () => {
  const names = [
    "App-1.0-arm64.exe",
    "App-1.0-x86.exe",
    "App-1.0-x64-portable.exe",
    "App-1.0-x64-setup.exe",
    "App-1.0-x64-setup.exe.sha256",
    "App-1.0-x64.dmg",
    "App-1.0-arm64.dmg",
    "App-1.0-aarch64.AppImage",
    "App-1.0-x86_64.AppImage",
    "app-x86.apk",
    "app-universal.apk",
  ];
  assert.equal(picked(names, "windows"), "App-1.0-x64-setup.exe");
  assert.equal(picked(names, "mac"), null, "Mac processor is unknown");
  assert.equal(picked([...names, "App-1.0-universal.dmg"], "mac"), "App-1.0-universal.dmg");
  assert.equal(picked(["OBS-macOS-Apple.dmg", "OBS-macOS-Intel.dmg"], "mac"), null);
  assert.equal(picked(["tool-x86_64-apple-darwin.tar.gz"], "mac"), "tool-x86_64-apple-darwin.tar.gz");
  assert.equal(picked(["App-arm64.dmg"], "mac"), null);
  assert.equal(picked(["App-x64.dmg"], "mac"), "App-x64.dmg");
  assert.equal(picked(["OBS-Ubuntu-x86_64.deb", "app-fedora.tar.gz"], "linux"), null);
  assert.equal(
    picked(["termux-app_v1+github-debug_arm64-v8a.apk", "termux-app_v1+github-debug_universal.apk"], "android"),
    "termux-app_v1+github-debug_universal.apk",
  );
  assert.equal(picked(["app-debug.apk", "app-release.apk"], "android"), "app-release.apk");
  assert.equal(picked(names, "linux"), "App-1.0-x86_64.AppImage");
  assert.equal(picked(names, "android"), "app-universal.apk");
  assert.equal(picked(names, null), null);
  assert.equal(picked(["App-arm64.exe", "App.dmg"], "windows"), null);
});

test("iPhones and iPads get no desktop suggestion", () => {
  assert.equal(detectVisitorPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), null);
  assert.equal(detectVisitorPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), null);
  assert.equal(detectVisitorPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), "mac");
  assert.equal(detectVisitorPlatform("Mozilla/5.0 (Linux; Android 15)", 5), "android");
});
