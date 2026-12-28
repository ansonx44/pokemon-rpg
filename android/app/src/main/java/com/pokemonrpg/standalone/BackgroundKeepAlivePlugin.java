package com.pokemonrpg.standalone;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Reference-counted Capacitor bridge controlling AiKeepAliveService.
 * Supports overlapping story generation + illustration jobs safely.
 */
@CapacitorPlugin(name = "BackgroundKeepAlive")
public class BackgroundKeepAlivePlugin extends Plugin {

    private static final String PREFS_NAME = "pokemon_rpg_bg_prefs";
    private static final String KEY_NOTIF_ASKED = "post_notif_asked";
    private static final int REQ_POST_NOTIF = 1043;
    private static final AtomicInteger activeTasks = new AtomicInteger(0);

    public static void resetActiveCount() {
        activeTasks.set(0);
    }

    @PluginMethod
    public void start(PluginCall call) {
        String title = call.getString("title", "宝可梦RPG · AI 正在后台生成");
        String text = call.getString("text", "切到其他应用时也会继续生成并自动保存存档");

        int count = activeTasks.incrementAndGet();
        maybeRequestNotificationPermissionOnce();

        Context ctx = getContext();
        try {
            Intent intent = new Intent(ctx, AiKeepAliveService.class);
            intent.setAction(count <= 1 ? AiKeepAliveService.ACTION_START : AiKeepAliveService.ACTION_UPDATE);
            intent.putExtra(AiKeepAliveService.EXTRA_TITLE, title);
            intent.putExtra(AiKeepAliveService.EXTRA_TEXT, text);
            ContextCompat.startForegroundService(ctx, intent);
        } catch (Exception ex) {
            // Android 14+ may disallow starting a foreground service when already backgrounded
            if (call != null) {
                JSObject res = new JSObject();
                res.put("running", AiKeepAliveService.isRunning());
                res.put("activeTasks", count);
                res.put("warning", ex.getMessage() != null ? ex.getMessage() : ex.toString());
                call.resolve(res);
                return;
            }
        }

        JSObject res = new JSObject();
        res.put("running", true);
        res.put("activeTasks", count);
        call.resolve(res);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        int remaining = activeTasks.updateAndGet(v -> v > 0 ? v - 1 : 0);
        if (remaining <= 0) {
            Context ctx = getContext();
            try {
                Intent intent = new Intent(ctx, AiKeepAliveService.class);
                intent.setAction(AiKeepAliveService.ACTION_STOP);
                ctx.stopService(intent);
            } catch (Exception ignored) {
                // ignore
            }
        }

        JSObject res = new JSObject();
        res.put("running", remaining > 0 && AiKeepAliveService.isRunning());
        res.put("activeTasks", remaining);
        call.resolve(res);
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject res = new JSObject();
        res.put("running", AiKeepAliveService.isRunning());
        res.put("activeTasks", activeTasks.get());
        call.resolve(res);
    }

    private void maybeRequestNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return;
        }
        Context ctx = getContext();
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_NOTIF_ASKED, false)) {
            return;
        }
        prefs.edit().putBoolean(KEY_NOTIF_ASKED, true).apply();
        if (getActivity() != null) {
            getActivity().runOnUiThread(() -> {
                try {
                    ActivityCompat.requestPermissions(
                        getActivity(),
                        new String[] { Manifest.permission.POST_NOTIFICATIONS },
                        REQ_POST_NOTIF
                    );
                } catch (Exception ignored) {
                    // Do not block keep-alive startup
                }
            });
        }
    }
}
