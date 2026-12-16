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

pkg = "com.faisal.tuitiondesk"
kt_files = glob.glob(os.path.join(java_dir, "**", "MainActivity.kt"), recursive=True)
if kt_files:
    with open(kt_files[0], "r", encoding="utf-8") as f:
        pkg_match = re.search(r"^package\s+([^\r\n]+)", f.read(), re.M)
        if pkg_match:
            pkg = pkg_match.group(1).strip()

if os.path.exists(manifest_path):
    with open(manifest_path, "r", encoding="utf-8") as f:
        manifest = f.read()

    perms = [
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.SCHEDULE_EXACT_ALARM",
        "android.permission.USE_EXACT_ALARM",
        "android.permission.RECEIVE_BOOT_COMPLETED",
        "android.permission.VIBRATE",
    ]
    perm_lines = []
    for p in perms:
        if p not in manifest:
            perm_lines.append(f'    <uses-permission android:name="{p}" />')
    if perm_lines and "<application" in manifest:
        manifest = manifest.replace("<application", "\n".join(perm_lines) + "\n    <application", 1)

    extra_components = ""
    if "td_fileprovider" not in manifest:
        extra_components += """        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="${applicationId}.td_fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/td_file_paths" />
        </provider>
"""
    if "TuitionAlarmReceiver" not in manifest:
        extra_components += f"""        <receiver
            android:name="{pkg}.TuitionAlarmReceiver"
            android:enabled="true"
            android:exported="false">
            <intent-filter>
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.MY_PACKAGE_REPLACED" />
                <action android:name="{pkg}.ACTION_FIRE_ALARM" />
                <action android:name="{pkg}.ACTION_DISMISS_ALARM" />
            </intent-filter>
        </receiver>
"""
    if extra_components and "</application>" in manifest:
        manifest = manifest.replace("</application>", extra_components + "    </application>", 1)

    with open(manifest_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(manifest)

receiver_template = r"""package __PACKAGE__

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.Calendar

class TuitionAlarmReceiver : BroadcastReceiver() {
    companion object {
        const val CHANNEL_ID = "tuition_desk_alarm_v1"
        const val NOTIF_ID = 4091
        const val ACTION_FIRE = "__PACKAGE__.ACTION_FIRE_ALARM"
        const val ACTION_DISMISS = "__PACKAGE__.ACTION_DISMISS_ALARM"
        const val PREFS = "td_alarm_prefs"
        private var activeRingtone: Ringtone? = null
        private val stopHandler = Handler(Looper.getMainLooper())
        private val stopRunnable = Runnable { stopAlarmSound() }

        fun playAlarmSound(context: Context) {
            try {
                stopAlarmSound()
                val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                    ?: return
                val ringtone = RingtoneManager.getRingtone(context.applicationContext, uri) ?: return
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    ringtone.audioAttributes = AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build()
                }
                ringtone.play()
                activeRingtone = ringtone
                stopHandler.removeCallbacks(stopRunnable)
                stopHandler.postDelayed(stopRunnable, 4500L)
            } catch (_: Exception) {
            }
        }

        fun stopAlarmSound() {
            try {
                stopHandler.removeCallbacks(stopRunnable)
                activeRingtone?.stop()
                activeRingtone = null
            } catch (_: Exception) {
            }
        }

        private fun todayDateKey(cal: Calendar = Calendar.getInstance()): String {
            return "${cal.get(Calendar.YEAR)}-${cal.get(Calendar.MONTH) + 1}-${cal.get(Calendar.DAY_OF_MONTH)}"
        }

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                if (nm.getNotificationChannel(CHANNEL_ID) != null) return
                val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                    ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "TuitionDesk Alarms",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Daily tuition attendance & schedule alarm notifications"
                    enableVibration(true)
                    vibrationPattern = longArrayOf(0, 400, 250, 400)
                    setSound(soundUri, attrs)
                }
                nm.createNotificationChannel(channel)
            }
        }

        fun showAlarmNotification(context: Context, title: String, body: String, isTest: Boolean) {
            if (Build.VERSION.SDK_INT >= 33) {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
                if (!granted) return
            }
            ensureChannel(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

            val openIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val openPending = if (openIntent != null) {
                PendingIntent.getActivity(
                    context,
                    101,
                    openIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
            } else null

            val dismissIntent = Intent(context, TuitionAlarmReceiver::class.java).apply {
                action = ACTION_DISMISS
            }
            val dismissPending = PendingIntent.getBroadcast(
                context,
                102,
                dismissIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

            val builder = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(context.applicationInfo.icon)
                .setContentTitle(title.ifBlank { "TuitionDesk Alarm" })
                .setContentText(body.ifBlank { "Daily tuition reminder" })
                .setStyle(NotificationCompat.BigTextStyle().bigText(body.ifBlank { "Daily tuition reminder" }))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setSound(soundUri)
                .setVibrate(longArrayOf(0, 400, 250, 400))
                .addAction(0, "Dismiss", dismissPending)

            if (openPending != null) {
                builder.setContentIntent(openPending)
            }

            nm.notify(if (isTest) NOTIF_ID + 1 else NOTIF_ID, builder.build())
            playAlarmSound(context)
        }

        private fun scheduleAt(context: Context, triggerAtMillis: Long) {
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, TuitionAlarmReceiver::class.java).apply {
                action = ACTION_FIRE
            }
            val pi = PendingIntent.getBroadcast(
                context,
                100,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            } ?: Intent(context, MainActivity::class.java)
            val showPi = PendingIntent.getActivity(
                context,
                103,
                launchIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            try {
                am.setAlarmClock(AlarmManager.AlarmClockInfo(triggerAtMillis, showPi), pi)
            } catch (_: Exception) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
                    }
                } catch (_: SecurityException) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
                }
            }
        }

        fun cancelAlarm(context: Context) {
            stopAlarmSound()
            val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, TuitionAlarmReceiver::class.java).apply {
                action = ACTION_FIRE
            }
            val pi = PendingIntent.getBroadcast(
                context,
                100,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            am.cancel(pi)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.cancel(NOTIF_ID)
        }

        fun syncFromPrefs(context: Context) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val enabled = prefs.getBoolean("enabled", false)
            if (!enabled) {
                cancelAlarm(context)
                return
            }
            val timeHhmm = prefs.getString("time_hhmm", "21:00") ?: "21:00"
            val parts = timeHhmm.split(":")
            if (parts.size != 2) return
            val th = parts[0].toIntOrNull() ?: return
            val tm = parts[1].toIntOrNull() ?: return

            val now = Calendar.getInstance()
            val target = Calendar.getInstance().apply {
                set(Calendar.HOUR_OF_DAY, th)
                set(Calendar.MINUTE, tm)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }

            val todayKey = todayDateKey(now)
            val dismissedDate = prefs.getString("dismissed_date", "") ?: ""
            val dismissedTime = prefs.getString("dismissed_time", "") ?: ""
            val lastFiredDate = prefs.getString("last_fired_date", "") ?: ""
            val lastFiredTime = prefs.getString("last_fired_time", "") ?: ""
            val lastFiredMs = prefs.getLong("last_fired_ms", 0L)

            if (dismissedDate == todayKey && dismissedTime == timeHhmm) {
                target.add(Calendar.DAY_OF_YEAR, 1)
                scheduleAt(context, target.timeInMillis)
                return
            }

            if (lastFiredDate == todayKey && lastFiredTime == timeHhmm) {
                val repeatMin = prefs.getInt("repeat_min", 5).coerceAtLeast(1)
                val nextRepeat = if (lastFiredMs > 0L) {
                    maxOf(lastFiredMs + repeatMin * 60_000L, now.timeInMillis + 15_000L)
                } else {
                    now.timeInMillis + repeatMin * 60_000L
                }
                scheduleAt(context, nextRepeat)
                return
            }

            if (target.timeInMillis <= now.timeInMillis) {
                target.add(Calendar.DAY_OF_YEAR, 1)
            }

            scheduleAt(context, target.timeInMillis)
        }
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        when (intent?.action) {
            ACTION_DISMISS -> {
                stopAlarmSound()
                val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                nm.cancel(NOTIF_ID)
                val timeHhmm = prefs.getString("time_hhmm", "21:00") ?: "21:00"
                prefs.edit()
                    .putString("dismissed_date", todayDateKey())
                    .putString("dismissed_time", timeHhmm)
                    .apply()
                syncFromPrefs(context)
            }
            ACTION_FIRE -> {
                val enabled = prefs.getBoolean("enabled", false)
                if (!enabled) return
                val timeHhmm = prefs.getString("time_hhmm", "21:00") ?: "21:00"
                val todayKey = todayDateKey()
                val dismissedDate = prefs.getString("dismissed_date", "") ?: ""
                val dismissedTime = prefs.getString("dismissed_time", "") ?: ""
                if (dismissedDate == todayKey && dismissedTime == timeHhmm) {
                    syncFromPrefs(context)
                    return
                }
                val nowMs = System.currentTimeMillis()
                val lastFiredMs = prefs.getLong("last_fired_ms", 0L)
                if (nowMs - lastFiredMs < 45_000L) {
                    return
                }
                prefs.edit()
                    .putString("last_fired_date", todayKey)
                    .putString("last_fired_time", timeHhmm)
                    .putLong("last_fired_ms", nowMs)
                    .apply()

                val title = prefs.getString("title", "TuitionDesk Alarm") ?: "TuitionDesk Alarm"
                val body = prefs.getString("body", "Daily tuition reminder") ?: "Daily tuition reminder"
                showAlarmNotification(context, title, body, false)

                val repeatMin = prefs.getInt("repeat_min", 5).coerceAtLeast(1)
                scheduleAt(context, nowMs + repeatMin * 60_000L)
            }
            else -> {
                syncFromPrefs(context)
            }
        }
    }
}
"""

main_kt_template = r"""package __PACKAGE__

import android.Manifest
import android.content.ClipData
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.app.ActivityCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.util.Calendar

class MainActivity : TauriActivity() {
    private var isDarkTheme = false

    private fun applySystemBars(dark: Boolean) {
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
    }

    private fun hasPostNotificationPermission(): Boolean {
        if (Build.VERSION.SDK_INT >= 33) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }
        return NotificationManagerCompat.from(this).areNotificationsEnabled()
    }

    private fun requestPostNotificationPermission() {
        if (Build.VERSION.SDK_INT >= 33) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    9012
                )
                return
            }
        }
        if (!NotificationManagerCompat.from(this).areNotificationsEnabled()) {
            try {
                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                    putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
                }
                startActivity(intent)
            } catch (_: Exception) {
            }
        }
    }

    private fun savePriorityMedia(bytes: ByteArray, fileName: String, mimeType: String, replacePreviousHomework: Boolean): Uri? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val isImage = mimeType.startsWith("image/")
                val collection = if (isImage) {
                    MediaStore.Images.Media.EXTERNAL_CONTENT_URI
                } else {
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI
                }
                val subFolder = if (replacePreviousHomework) "TuitionDesk_Send" else "TuitionDesk"
                val relPath = if (isImage) {
                    Environment.DIRECTORY_PICTURES + "/" + subFolder
                } else {
                    Environment.DIRECTORY_DOWNLOADS + "/" + subFolder
                }

                if (replacePreviousHomework) {
                    try {
                        contentResolver.delete(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI,
                            "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?",
                            arrayOf("%TuitionDesk_Send%")
                        )
                        contentResolver.delete(
                            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                            "${MediaStore.MediaColumns.RELATIVE_PATH} LIKE ?",
                            arrayOf("%TuitionDesk_Send%")
                        )
                    } catch (_: Exception) {
                    }
                }

                val nowSec = System.currentTimeMillis() / 1000L
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, fileName)
                    put(MediaStore.MediaColumns.MIME_TYPE, mimeType.ifBlank { "application/octet-stream" })
                    put(MediaStore.MediaColumns.RELATIVE_PATH, relPath)
                    put(MediaStore.MediaColumns.DATE_ADDED, nowSec)
                    put(MediaStore.MediaColumns.DATE_MODIFIED, nowSec)
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = contentResolver.insert(collection, values)
                if (uri != null) {
                    contentResolver.openOutputStream(uri)?.use { it.write(bytes) }
                    values.clear()
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                    values.put(MediaStore.MediaColumns.DATE_MODIFIED, System.currentTimeMillis() / 1000L)
                    contentResolver.update(uri, values, null, null)
                }
                uri
            } else {
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun openSystemShareSheet(base64Data: String, fileName: String, mimeType: String, caption: String) {
        try {
            val cleanBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
            val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
            val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "file_${System.currentTimeMillis()}" }
            val uri = savePriorityMedia(bytes, safeName, mimeType, false) ?: run {
                val shareDir = File(cacheDir, "shared_files")
                if (!shareDir.exists()) shareDir.mkdirs()
                val outFile = File(shareDir, safeName)
                outFile.writeBytes(bytes)
                FileProvider.getUriForFile(this, "${packageName}.td_fileprovider", outFile)
            }

            val sendIntent = Intent(Intent.ACTION_SEND).apply {
                type = mimeType.ifBlank { "*/*" }
                putExtra(Intent.EXTRA_STREAM, uri)
                if (caption.isNotBlank()) {
                    putExtra(Intent.EXTRA_TEXT, caption)
                }
                clipData = ClipData.newRawUri(safeName, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }

            val chooser = Intent.createChooser(sendIntent, "Share File").apply {
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(chooser)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        applySystemBars(isDarkTheme)
        TuitionAlarmReceiver.ensureChannel(this)
        if (Build.VERSION.SDK_INT >= 33) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                ActivityCompat.requestPermissions(
                    this,
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    9012
                )
            }
        }
        TuitionAlarmReceiver.syncFromPrefs(this)

        val rootView = findViewById<View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(rootView) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val lp = v.layoutParams as? ViewGroup.MarginLayoutParams
            lp?.setMargins(bars.left, bars.top, bars.right, bars.bottom)
            v.layoutParams = lp
            applySystemBars(isDarkTheme)
            insets
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applySystemBars(isDarkTheme)
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun setDark(dark: Boolean) {
                runOnUiThread { applySystemBars(dark) }
            }
        }, "AndroidTheme")

        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun hasPermission(): Boolean {
                return hasPostNotificationPermission()
            }

            @JavascriptInterface
            fun requestPermission() {
                runOnUiThread { requestPostNotificationPermission() }
            }

            @JavascriptInterface
            fun syncAlarm(
                enabled: Boolean,
                timeHhmm: String,
                repeatMin: Int,
                dismissed: Boolean,
                title: String,
                body: String
            ) {
                val prefs = getSharedPreferences(TuitionAlarmReceiver.PREFS, Context.MODE_PRIVATE)
                val now = Calendar.getInstance()
                val todayKey = "${now.get(Calendar.YEAR)}-${now.get(Calendar.MONTH) + 1}-${now.get(Calendar.DAY_OF_MONTH)}"
                val prevTime = prefs.getString("time_hhmm", "") ?: ""
                val editor = prefs.edit()
                    .putBoolean("enabled", enabled)
                    .putString("time_hhmm", timeHhmm)
                    .putInt("repeat_min", repeatMin.coerceAtLeast(1))
                    .putString("title", title)
                    .putString("body", body)

                if (dismissed) {
                    editor.putString("dismissed_date", todayKey)
                        .putString("dismissed_time", timeHhmm)
                } else if (prevTime != timeHhmm) {
                    editor.putString("dismissed_date", "")
                        .putString("dismissed_time", "")
                        .putString("last_fired_date", "")
                        .putString("last_fired_time", "")
                        .putLong("last_fired_ms", 0L)
                }
                editor.apply()

                if (enabled && !hasPostNotificationPermission()) {
                    runOnUiThread { requestPostNotificationPermission() }
                }
                TuitionAlarmReceiver.syncFromPrefs(this@MainActivity)
            }

            @JavascriptInterface
            fun triggerNow(title: String, body: String): String {
                if (!hasPostNotificationPermission()) {
                    runOnUiThread { requestPostNotificationPermission() }
                    return "requested"
                }
                TuitionAlarmReceiver.showAlarmNotification(this@MainActivity, title, body, true)
                return "shown"
            }

            @JavascriptInterface
            fun isDismissedToday(): Boolean {
                val prefs = getSharedPreferences(TuitionAlarmReceiver.PREFS, Context.MODE_PRIVATE)
                val timeHhmm = prefs.getString("time_hhmm", "21:00") ?: "21:00"
                val now = Calendar.getInstance()
                val todayKey = "--"
                return prefs.getString("dismissed_date", "") == todayKey &&
                    prefs.getString("dismissed_time", "") == timeHhmm
            }

            @JavascriptInterface
            fun dismissAlarm() {
                val prefs = getSharedPreferences(TuitionAlarmReceiver.PREFS, Context.MODE_PRIVATE)
                val timeHhmm = prefs.getString("time_hhmm", "21:00") ?: "21:00"
                val now = Calendar.getInstance()
                val todayKey = "${now.get(Calendar.YEAR)}-${now.get(Calendar.MONTH) + 1}-${now.get(Calendar.DAY_OF_MONTH)}"
                prefs.edit()
                    .putString("dismissed_date", todayKey)
                    .putString("dismissed_time", timeHhmm)
                    .apply()
                TuitionAlarmReceiver.cancelAlarm(this@MainActivity)
                TuitionAlarmReceiver.syncFromPrefs(this@MainActivity)
            }
        }, "AndroidAlarm")

        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun saveImage(base64Png: String, fileName: String) {
                runOnUiThread {
                    try {
                        val cleanBase64 = if (base64Png.contains(",")) base64Png.substringAfter(",") else base64Png
                        val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                        savePriorityMedia(bytes, fileName, "image/png", false)
                    } catch (_: Exception) {
                    }
                }
            }

            @JavascriptInterface
            fun saveLocalFile(base64Data: String, fileName: String, mimeType: String) {
                runOnUiThread {
                    try {
                        val cleanBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                        val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "file_${System.currentTimeMillis()}" }
                        savePriorityMedia(bytes, safeName, mimeType, true)
                    } catch (_: Exception) {
                    }
                }
            }

            @JavascriptInterface
            fun saveAndOpenPdf(base64Data: String, fileName: String) {
                runOnUiThread {
                    try {
                        val cleanBase64 = if (base64Data.contains(",")) base64Data.substringAfter(",") else base64Data
                        val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_").ifBlank { "TuitionDesk_Wallet.pdf" }
                        val finalName = if (safeName.endsWith(".pdf")) safeName else "$safeName.pdf"

                        val mediaUri = savePriorityMedia(bytes, finalName, "application/pdf", false)
                        val viewUri = mediaUri ?: run {
                            val dir = File(cacheDir, "receipts").apply { mkdirs() }
                            val f = File(dir, finalName).apply { writeBytes(bytes) }
                            FileProvider.getUriForFile(this@MainActivity, "${packageName}.td_fileprovider", f)
                        }

                        android.widget.Toast.makeText(
                            this@MainActivity,
                            "Saved: Downloads/TuitionDesk/$finalName",
                            android.widget.Toast.LENGTH_SHORT
                        ).show()

                        val viewIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(viewUri, "application/pdf")
                            clipData = ClipData.newRawUri(finalName, viewUri)
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        try {
                            startActivity(viewIntent)
                        } catch (_: Exception) {
                            startActivity(Intent.createChooser(viewIntent, "Open PDF Receipt"))
                        }
                    } catch (e: Exception) {
                        android.widget.Toast.makeText(
                            this@MainActivity,
                            "PDF Error: ${e.message}",
                            android.widget.Toast.LENGTH_LONG
                        ).show()
                    }
                }
            }

            @JavascriptInterface
            fun shareFile(base64Data: String, fileName: String, mimeType: String, caption: String) {
                runOnUiThread {
                    openSystemShareSheet(base64Data, fileName, mimeType, caption)
                }
            }
        }, "AndroidNative")
    }
}
"""

for kt_path in kt_files:
    pkg_dir = os.path.dirname(kt_path)
    with open(os.path.join(pkg_dir, "TuitionAlarmReceiver.kt"), "w", encoding="utf-8", newline="\n") as f:
        f.write(receiver_template.replace("__PACKAGE__", pkg))
    with open(kt_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(main_kt_template.replace("__PACKAGE__", pkg))

print(f"Patched Android theme, permissions, and native AlarmManager for {pkg}.")