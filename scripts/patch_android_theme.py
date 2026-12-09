import os, glob, re

res_dir = "src-tauri/gen/android/app/src/main/res"
java_dir = "src-tauri/gen/android/app/src/main/java"

if os.path.exists(res_dir):
    for sub in ["values", "values-v31", "values-night", "values-night-v31"]:
        d = os.path.join(res_dir, sub)
        os.makedirs(d, exist_ok=True)
        # Tauri v2-এর ডিফল্ট themes.xml মুছে ফেলা যাতে Duplicate resources এরর না আসে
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

for kt_path in glob.glob(os.path.join(java_dir, "**", "MainActivity.kt"), recursive=True):
    with open(kt_path, "r", encoding="utf-8") as f:
        kt = f.read()
    pkg_match = re.search(r"^package\s+([^\r\n]+)", kt, re.M)
    pkg = pkg_match.group(1).strip() if pkg_match else "com.faisal.tuitiondesk"
    new_kt = f"""package {pkg}

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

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
    }}
}}
"""
    with open(kt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(new_kt)
print("Android native splash & status bar theme patched successfully.")