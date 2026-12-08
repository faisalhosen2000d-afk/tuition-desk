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

const FALLBACK_VERSION = "0.1.3";
const GITHUB_LATEST_API =
  "https://api.github.com/repos/faisalhosen2000d-afk/tuition-desk-releases/releases/latest";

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

export async function checkForAppUpdateDetailed(): Promise<UpdateCheckResult> {
  const minDelay = new Promise((r) => setTimeout(r, 450));
  const currentVersion = await getCurrentAppVersion();
  const isAndroid = /Android/i.test(navigator.userAgent);

  // Android অ্যাপ ও Browser প্রিভিউ: CORS-সমর্থিত GitHub Releases API থেকে চেক
  if (isAndroid || !isTauriRuntime()) {
    try {
      const [res] = await Promise.all([
        fetch(GITHUB_LATEST_API, {
          headers: { Accept: "application/vnd.github+json" },
          cache: "no-store",
        }),
        minDelay,
      ]);

      if (!res.ok) {
        return {
          currentVersion,
          update: null,
          error: `GitHub সার্ভার সাড়া দেয়নি (HTTP ${res.status})`,
        };
      }

      const release = await res.json();
      const latestVersion = String(release?.tag_name || "").replace(/^v/i, "");
      if (!latestVersion) {
        return { currentVersion, update: null, error: "সর্বশেষ ভার্সন পাওয়া যায়নি" };
      }

      if (isNewerVersion(latestVersion, currentVersion)) {
        const assets: any[] = Array.isArray(release?.assets) ? release.assets : [];
        const matchedAsset = isAndroid
          ? assets.find((a) => String(a?.name || "").endsWith(".apk"))
          : assets.find((a) => String(a?.name || "").endsWith(".exe"));

        const downloadUrl: string =
          matchedAsset?.browser_download_url ||
          release?.html_url ||
          `https://github.com/faisalhosen2000d-afk/tuition-desk-releases/releases/tag/v${latestVersion}`;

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

  // Windows Desktop Tauri App: নেটিভ সিগনেচার ভেরিফাইড ইন-অ্যাপ আপডেট ও রিলঞ্চ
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