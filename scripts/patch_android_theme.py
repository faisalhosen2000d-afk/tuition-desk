import os, glob, re

res_dir = "src-tauri/gen/android/app/src/main/res"
java_dir = "src-tauri/gen/android/app/src/main/java"
manifest_path = "src-tauri/gen/android/app/src/main/AndroidManifest.xml"

if os.path.exists(res_dir):
    for sub in ["values", "values-v31", "values-night", "values-night-v31"]:
        d = os.path.join(res_dir, sub)
        os.makedirs(d, exist_ok=True)
        themes_file = os.path.join(d, "themes.xml")
        if os.path.exists(themes_file):
            os.remove(themes_file)
        is_night = "night" in sub
        bg = "#131416" if is_night else "#f4f7f5"
        light_bar = "false" if is_night else "true"
        v31_items = ""
        if "v31" in sub:
            v31_items = f"""
        <item name="android:windowSplashScreenBackground">{bg}</item>
        <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>"""
        styles_xml = f"""<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.tuition_desk" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="android:windowBackground">{bg}</item>
        <item name="android:statusBarColor">{bg}</item>
        <item name="android:navigationBarColor">{bg}</item>
        <item name="android:windowLightStatusBar">{light_bar}</item>{v31_items}
    </style>
</resources>
"""
        with open(os.path.join(d, "styles.xml"), "w", encoding="utf-8", newline="\n") as f:
            f.write(styles_xml)

    xml_dir = os.path.join(res_dir, "xml")
    os.makedirs(xml_dir, exist_ok=True)
    file_paths_xml = """<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="shared_files" path="shared_files/" />
    <cache-path name="receipts" path="receipts/" />
    <cache-path name="root_cache" path="." />
    <files-path name="files" path="." />
</paths>
"""
    with open(os.path.join(xml_dir, "td_file_paths.xml"), "w", encoding="utf-8", newline="\n") as f:
        f.write(file_paths_xml)

if os.path.exists(manifest_path):
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = f.read()
    if "td_fileprovider" not in manifest and "</application>" in manifest:
        provider_xml = """        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${applicationId}.td_fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/td_file_paths" />
        </provider>
    </application>"""
        manifest = manifest.replace("</application>", provider_xml, 1)
        with open(manifest_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(manifest)

for kt_path in glob.glob(os.path.join(java_dir, "**", "MainActivity.kt"), recursive=True):
    with open(kt_path, "r", encoding="utf-8") as f:
        kt = f.read()
    pkg_match = re.search(r"^package\s+([^\r\n]+)", kt, re.M)
    pkg = pkg_match.group(1).strip() if pkg_match else "com.faisal.tuitiondesk"
    new_kt = f"""package {pkg}

import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File

class MainActivity : TauriActivity() {{
    private var isDarkTheme = false

    private fun applySystemBars(dark: Boolean) {{
        isDarkTheme = dark
        val bg = Color.parseColor(if (dark) "#131416" else "#f4f7f5")
        window.decorView.setBackgroundColor(bg)
        findViewById<View>(android.R.id.content)?.setBackgroundColor(bg)
        @Suppress("DEPRECATION")
        window.statusBarColor = bg
        @Suppress("DEPRECATION")
        window.navigationBarColor = bg
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
    }}

    private fun saveImageToGallery(bytes: ByteArray, fileName: String) {{
        try {{
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {{
                val values = ContentValues().apply {{
                    put(MediaStore.Images.Media.DISPLAY_NAME, fileName)
                    put(MediaStore.Images.Media.MIME_TYPE, "image/png")
                    put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/TuitionDesk")
                }}
                val uri = contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)
                if (uri != null) {{
                    contentResolver.openOutputStream(uri)?.use {{ it.write(bytes) }}
                }}
            }}
        }} catch (_: Exception) {{
        }}
    }}

    private fun openSystemShareSheet(base64Data: String, fileName: String, mimeType: String, caption: String) {{
        try {{
            val cleanBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
            val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
            val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank {{ "file_${{System.currentTimeMillis()}}" }}

            if (mimeType.startsWith("image/")) {{
                saveImageToGallery(bytes, safeName)
            }}

            val shareDir = File(cacheDir, "shared_files")
            if (!shareDir.exists()) shareDir.mkdirs()
            shareDir.listFiles()?.forEach {{ it.delete() }}

            val outFile = File(shareDir, safeName)
            outFile.writeBytes(bytes)

            val uri = FileProvider.getUriForFile(this, "${{packageName}}.td_fileprovider", outFile)

            val sendIntent = Intent(Intent.ACTION_SEND).apply {{
                type = mimeType.ifBlank {{ "*/*" }}
                putExtra(Intent.EXTRA_STREAM, uri)
                if (caption.isNotBlank()) {{
                    putExtra(Intent.EXTRA_TEXT, caption)
                }}
                clipData = ClipData.newRawUri(safeName, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }}

            val chooser = Intent.createChooser(sendIntent, "শেয়ার করুন").apply {{
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }}
            startActivity(chooser)
        }} catch (e: Exception) {{
            e.printStackTrace()
        }}
    }}

    override fun onCreate(savedInstanceState: Bundle?) {{
        super.onCreate(savedInstanceState)
        applySystemBars(isDarkTheme)

        val rootView = findViewById<View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(rootView) {{ v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val lp = v.layoutParams as? ViewGroup.MarginLayoutParams
            lp?.setMargins(bars.left, bars.top, bars.right, bars.bottom)
            v.layoutParams = lp
            applySystemBars(isDarkTheme)
            insets
        }}
    }}

    override fun onWindowFocusChanged(hasFocus: Boolean) {{
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {{
            applySystemBars(isDarkTheme)
        }}
    }}

    override fun onWebViewCreate(webView: WebView) {{
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(object {{
            @JavascriptInterface
            fun setDark(dark: Boolean) {{
                runOnUiThread {{ applySystemBars(dark) }}
            }}
        }}, "AndroidTheme")

        webView.addJavascriptInterface(object {{
            @JavascriptInterface
            fun shareFile(base64Data: String, fileName: String, mimeType: String, caption: String) {{
                runOnUiThread {{
                    openSystemShareSheet(base64Data, fileName, mimeType, caption)
                }}
            }}

            @JavascriptInterface
            fun shareReceipt(base64Png: String, _phone: String, caption: String) {{
                runOnUiThread {{
                    openSystemShareSheet(base64Png, "receipt_${{System.currentTimeMillis()}}.png", "image/png", caption)
                }}
            }}
        }}, "AndroidNative")
    }}
}}
"""
    with open(kt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_kt)
print("Patched MainActivity with native Android Share Sheet (Intent.createChooser + ClipData).")