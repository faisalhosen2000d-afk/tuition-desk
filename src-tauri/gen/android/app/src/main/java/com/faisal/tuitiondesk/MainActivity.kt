package com.faisal.tuitiondesk

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  private fun applyLightStatusBar() {
    window.decorView.setBackgroundColor(Color.parseColor("#f4f7f5"))
    @Suppress("DEPRECATION")
    window.statusBarColor = Color.parseColor("#f4f7f5")
    @Suppress("DEPRECATION")
    window.navigationBarColor = Color.parseColor("#f4f7f5")
    val controller = WindowCompat.getInsetsController(window, window.decorView)
    controller.isAppearanceLightStatusBars = true
    controller.isAppearanceLightNavigationBars = true
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    applyLightStatusBar()

    val rootView = findViewById<View>(android.R.id.content)
    rootView.setBackgroundColor(Color.parseColor("#f4f7f5"))
    ViewCompat.setOnApplyWindowInsetsListener(rootView) { v, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
      val lp = v.layoutParams as? ViewGroup.MarginLayoutParams
      lp?.setMargins(bars.left, bars.top, bars.right, bars.bottom)
      v.layoutParams = lp
      applyLightStatusBar()
      insets
    }
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) {
      applyLightStatusBar()
    }
  }
}