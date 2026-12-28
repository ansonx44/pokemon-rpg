package com.pokemonrpg.standalone;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LocalFilePickerPlugin.class);
        registerPlugin(BackgroundKeepAlivePlugin.class);
        super.onCreate(savedInstanceState);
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
