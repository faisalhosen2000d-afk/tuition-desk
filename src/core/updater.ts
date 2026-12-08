import { check } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";

export interface UpdateInfo {
  version: string;
  installAndRelaunch: (onProgress?: (pct: number) => void) => Promise<void>;
}

const RELEASE_MANIFEST_URL =
  "https://github.com/faisalhosen2000d-afk/tuition-desk-releases/releases/latest/download/latest.json";

export async function checkForAppUpdate(): Promise<UpdateInfo | null> {
  const isAndroid = /Android/i.test(navigator.userAgent);

  if (isAndroid) {
    try {
      const currentVersion = await getVersion().catch(() => "0.1.1");
      const res = await fetch(RELEASE_MANIFEST_URL, { cache: "no-store" });
      if (!res.ok) return null;
      const manifest = await res.json();
      const latestVersion = String(manifest?.version || "").replace(/^v/i, "");
      const apkUrl: string | undefined = manifest?.platforms?.["android-aarch64"]?.url;
      if (!latestVersion || !apkUrl) return null;

      if (latestVersion !== currentVersion) {
        return {
          version: latestVersion,
          installAndRelaunch: async (onProgress) => {
            onProgress?.(100);
            try {
              await openUrl(apkUrl);
            } catch {
              window.open(apkUrl, "_blank");
            }
          },
        };
      }
      return null;
    } catch {
      return null;
    }
  }

  try {
    const update = await check();
    if (!update) return null;

    return {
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
    };
  } catch {
    return null;
  }
}