import os, glob, re

res_dir = "src-tauri/gen/android/app/src/main/res"
java_dir = "src-tauri/gen/android/app/src/main/java"

if os.path.exists(res_dir):
    for sub in ["values", "values-v31", "values-night", "values-night-v31"]:
        d = os.path.join(res_dir, sub)
        os.makedirs(d, exist_ok=True)
        is_night = "night" in sub
        bg = "#131416" if is_night else "#F7F6F2"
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
        with open(os.path.join(d, "styles.xml"), "w", encoding="utf-8") as f:
            f.write(styles_xml)

for kt_path in glob.glob(os.path.join(java_dir, "**", "MainActivity.kt"), recursive=True):
    with open(kt_path, "r", encoding="utf-8") as f:
        kt = f.read()
    pkg_match = re.search(r"^package\s+([^\r\n]+)", kt, re.M)
    pkg = pkg_match.group(1).strip() if pkg_match else "com.tuitiondesk.app"
    new_kt = f"""package {pkg}

import android.graphics.Color
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.WindowCompat

class MainActivity : TauriActivity() {{
    override fun onCreate(savedInstanceState: Bundle?) {{
        super.onCreate(savedInstanceState)
        applySystemBars(false)
    }}

    override fun onWebViewCreate(webView: WebView) {{
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(object {{
            @JavascriptInterface
            fun setDark(dark: Boolean) {{
                runOnUiThread {{ applySystemBars(dark) }}
            }}
        }}, "AndroidTheme")
    }}

    private fun applySystemBars(dark: Boolean) {{
        val bg = Color.parseColor(if (dark) "#131416" else "#F7F6F2")
        window.statusBarColor = bg
        window.navigationBarColor = bg
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = !dark
        controller.isAppearanceLightNavigationBars = !dark
    }}
}}
"""
    with open(kt_path, "w", encoding="utf-8") as f:
        f.write(new_kt)
print("Android native splash & status bar theme patched successfully.")
