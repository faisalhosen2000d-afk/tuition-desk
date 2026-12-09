import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";

export interface UpdateInfo {
  version: string;
  installAndRelaunch: (onProgress?: (pct: number) => void) => Promise<void>;
}

export interface UpdateCheckResult {
  currentVersion: string;
  update: UpdateInfo | null;
  error?: string;
}

const FALLBACK_VERSION = "0.1.5";
const GITHUB_API_LATEST =
  "https://api.github.com/repos/faisalhosen2000d-afk/tuition-desk-releases/releases/latest";
const GITHUB_TAGS_API =
  "https://api.github.com/repos/faisalhosen2000d-afk/tuition-desk-releases/tags";
const RELEASES_TAG_BASE =
  "https://github.com/faisalhosen2000d-afk/tuition-desk-releases/releases/download";

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && Boolean((window as any).__TAURI_INTERNALS__);
}

function isNewerVersion(latest: string, current: string): boolean {
  const a = latest.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const b = current.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const diff = (a[i] || 0) - (b[i] || 0);
    if (diff !== 0) return diff > 0;
  }
  return false;
}

export async function getCurrentAppVersion(): Promise<string> {
  if (!isTauriRuntime()) return FALLBACK_VERSION;
  try {
    return await getVersion();
  } catch {
    return FALLBACK_VERSION;
  }
}

async function fetchLatestAndroidVersion(): Promise<{ version: string; apkUrl?: string }> {
  const res = await fetch(GITHUB_API_LATEST, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });

  if (res.ok) {
    const data = await res.json();
    const version = String(data?.tag_name || "").replace(/^v/i, "");
    const assets: any[] = Array.isArray(data?.assets) ? data.assets : [];
    const apkAsset = assets.find((a) => String(a?.name || "").endsWith(".apk"));
    if (version) {
      return {
        version,
        apkUrl: apkAsset?.browser_download_url,
      };
    }
  }

  // Fallback: tags endpoint (lighter rate-limit footprint)
  const tagRes = await fetch(`${GITHUB_TAGS_API}?per_page=5`, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "no-store",
  });

  if (!tagRes.ok) {
    throw new Error(`সার্ভার সাড়া দেয়নি (HTTP ${tagRes.status})`);
  }

  const tags: any[] = await tagRes.json();
  const latestTag = Array.isArray(tags) && tags.length > 0 ? String(tags[0]?.name || "") : "";
  const version = latestTag.replace(/^v/i, "");
  if (!version) {
    throw new Error("সর্বশেষ ভার্সন পাওয়া যায়নি");
  }
  return { version };
}

export async function checkForAppUpdateDetailed(): Promise<UpdateCheckResult> {
  const minDelay = new Promise((r) => setTimeout(r, 450));
  const currentVersion = await getCurrentAppVersion();
  const isAndroid = /Android/i.test(navigator.userAgent);

  if (isAndroid || !isTauriRuntime()) {
    try {
      const [{ version: latestVersion, apkUrl }] = await Promise.all([
        fetchLatestAndroidVersion(),
        minDelay,
      ]);

      if (isNewerVersion(latestVersion, currentVersion)) {
        const downloadUrl = isAndroid
          ? apkUrl || `${RELEASES_TAG_BASE}/v${latestVersion}/tuition-desk-android.apk`
          : `${RELEASES_TAG_BASE}/v${latestVersion}/tuition-desk_${latestVersion}_x64-setup.exe`;

        return {
          currentVersion,
          update: {
            version: latestVersion,
            installAndRelaunch: async (onProgress) => {
              onProgress?.(100);
              try {
                await openUrl(downloadUrl);
              } catch {
                window.open(downloadUrl, "_blank");
              }
            },
          },
        };
      }

      return { currentVersion, update: null };
    } catch (e: any) {
      await minDelay;
      return {
        currentVersion,
        update: null,
        error: e?.message || "ইন্টারনেট সংযোগ পরীক্ষা করুন",
      };
    }
  }

  try {
    const [update] = await Promise.all([check(), minDelay]);
    if (!update) return { currentVersion, update: null };

    return {
      currentVersion,
      update: {
        version: update.version,
        installAndRelaunch: async (onProgress) => {
          let downloaded = 0;
          let contentLength = 0;

          await update.downloadAndInstall((event) => {
            if (event.event === "Started") {
              contentLength = event.data.contentLength || 0;
            } else if (event.event === "Progress") {
              downloaded += event.data.chunkLength;
              if (contentLength > 0 && onProgress) {
                onProgress(Math.min(100, Math.round((downloaded / contentLength) * 100)));
              }
            }
          });

          await relaunch();
        },
      },
    };
  } catch (e: any) {
    await minDelay;
    return { currentVersion, update: null, error: e?.message || String(e) };
  }
}

export async function checkForAppUpdate(): Promise<UpdateInfo | null> {
  const res = await checkForAppUpdateDetailed();
  return res.update;
}
