package com.mpctrades.tadaboard

import android.annotation.SuppressLint
import android.app.Activity
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView

/** Shows the player, our web page, on the whole TV screen. */
class MainActivity : Activity() {
    private val handler = Handler(Looper.getMainLooper())
    private val load = Runnable {
        failed = false
        webView.loadUrl(BuildConfig.PLAYER_URL)
    }
    private lateinit var webView: WebView
    private lateinit var connecting: TextView
    private var failed = false

    @SuppressLint("SetJavaScriptEnabled") // Only our own page is opened: see shouldOverrideUrlLoading.
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        connecting = TextView(this).apply {
            setText(R.string.connecting)
            setTextColor(Color.WHITE)
            textSize = 24f
            gravity = Gravity.CENTER
        }
        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.mediaPlaybackRequiresUserGesture = false // The sale sound needs no click.
            webViewClient = PlayerClient()
            visibility = View.INVISIBLE
        }
        setContentView(FrameLayout(this).apply {
            addView(connecting)
            addView(webView)
        })
    }

    override fun onStart() {
        super.onStart()
        load.run()
    }

    // Empties the page, so no sale rings once the user has left the app.
    override fun onStop() {
        handler.removeCallbacks(load)
        webView.visibility = View.INVISIBLE
        webView.loadUrl("about:blank")
        super.onStop()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }

    private fun retry() {
        failed = true
        webView.visibility = View.INVISIBLE
        handler.removeCallbacks(load)
        handler.postDelayed(load, RETRY_MS)
    }

    private inner class PlayerClient : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) =
            !request.url.toString().startsWith(BuildConfig.PLAYER_URL)

        override fun onPageFinished(view: WebView, url: String) {
            if (!failed && url.startsWith(BuildConfig.PLAYER_URL)) view.visibility = View.VISIBLE
        }

        override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
            if (request.isForMainFrame) retry()
        }

        override fun onReceivedHttpError(
            view: WebView,
            request: WebResourceRequest,
            errorResponse: WebResourceResponse,
        ) {
            if (request.isForMainFrame) retry()
        }

        // The page used too much memory: start again instead of closing the app.
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }

    private companion object {
        const val RETRY_MS = 5_000L
    }
}
