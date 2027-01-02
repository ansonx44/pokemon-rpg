package com.pokemonrpg.standalone;

import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import java.util.Locale;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalFilePickerPlugin.class);
        registerPlugin(BackgroundKeepAlivePlugin.class);
        super.onCreate(savedInstanceState);
        installNavigationBarFallbackSentinel();
    }

    @Override
    public void onResume() {
        super.onResume();
        syncNavigationBarFallbackCss();
    }

    /**
     * Zero-conflict sentinel for Android 3-button / gesture navigation bars under Android 15/16 Edge-to-Edge:
     * Whenever DecorView lays out, checks actual `systemBars | navigationBars` bottom inset vs `decorView.getPaddingBottom()`.
     * - When Capacitor SystemBars native padding handles it (`decorPadBottom >= navBottom`), injects `0px` (no double padding).
     * - If any OEM ROM / WebView 140+ quirk leaves unpadded overlap with the 3-button bar, injects the exact residual CSS dp!
     */
    private void installNavigationBarFallbackSentinel() {
        final View decor = getWindow() != null ? getWindow().getDecorView() : null;
        if (decor == null) return;
        decor.addOnLayoutChangeListener(
            (v, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> syncNavigationBarFallbackCss()
        );
    }

    private void syncNavigationBarFallbackCss() {
        if (getWindow() == null || getBridge() == null) return;
        final View decor = getWindow().getDecorView();
        final WebView webView = getBridge().getWebView();
        if (decor == null || webView == null) return;

        final WindowInsetsCompat rootInsets = ViewCompat.getRootWindowInsets(decor);
        if (rootInsets == null) return;

        final Insets navInsets = rootInsets.getInsets(
            WindowInsetsCompat.Type.systemBars() |
            WindowInsetsCompat.Type.navigationBars() |
            WindowInsetsCompat.Type.displayCutout()
        );
        final Insets imeInsets = rootInsets.getInsets(WindowInsetsCompat.Type.ime());
        final boolean imeVisible = rootInsets.isVisible(WindowInsetsCompat.Type.ime()) && imeInsets.bottom > 0;

        final int unpaddedBottomPx = imeVisible ? 0 : Math.max(0, navInsets.bottom - decor.getPaddingBottom());
        final int unpaddedTopPx = Math.max(0, navInsets.top - decor.getPaddingTop());
        final float density = Math.max(1f, getResources().getDisplayMetrics().density);
        final int fallbackBottomCssPx = (int) Math.ceil(unpaddedBottomPx / density);
        final int fallbackTopCssPx = (int) Math.ceil(unpaddedTopPx / density);

        final String js = String.format(
            Locale.US,
            "try{document.documentElement.style.setProperty('--android-nav-fallback-bottom','%dpx');document.documentElement.style.setProperty('--android-nav-fallback-top','%dpx');}catch(e){}",
            fallbackBottomCssPx,
            fallbackTopCssPx
        );
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    @Override
    public void onPause() {
        super.onPause();
        // Keep WebView JS event loop & SSE stream active while an AI generation task is running
        if (AiKeepAliveService.isRunning() && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().resumeTimers();
        }
    }
}
