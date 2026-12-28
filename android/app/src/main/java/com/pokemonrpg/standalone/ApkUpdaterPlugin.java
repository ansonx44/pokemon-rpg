package com.pokemonrpg.standalone;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(name = "ApkUpdater")
public class ApkUpdaterPlugin extends Plugin {

    private void emitProgress(String phase, int percent, double downloadedMb, double totalMb, String message) {
        JSObject payload = new JSObject();
        payload.put("phase", phase);
        payload.put("percent", percent);
        payload.put("downloadedMb", downloadedMb);
        payload.put("totalMb", totalMb);
        payload.put("message", message);
        notifyListeners("downloadProgress", payload);
    }

    private HttpURLConnection openFollowingRedirects(String urlStr) throws Exception {
        String current = urlStr;
        for (int i = 0; i < 8; i++) {
            URL url = new URL(current);
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(20000);
            conn.setReadTimeout(120000);
            conn.setRequestProperty("User-Agent", "PokemonRPG-Android-Updater");
            conn.connect();
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                || code == HttpURLConnection.HTTP_MOVED_TEMP
                || code == HttpURLConnection.HTTP_SEE_OTHER
                || code == 307
                || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) {
                    throw new Exception("更新链接重定向失败 (HTTP " + code + ")");
                }
                current = loc;
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("下载更新包失败 (HTTP " + code + ")");
            }
            return conn;
        }
        throw new Exception("下载重定向次数过多");
    }

    @PluginMethod
    public void downloadAndInstall(PluginCall call) {
        String url = call.getString("url", "");
        String rawFileName = call.getString("fileName", "PokemonRPG-update.apk");
        String version = call.getString("version", "");

        if (url == null || url.isEmpty()) {
            call.reject("缺少 APK 下载地址");
            return;
        }

        String safeFileName = rawFileName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeFileName.toLowerCase().endsWith(".apk")) {
            safeFileName = safeFileName + ".apk";
        }
        final String fileName = safeFileName;
        final Context ctx = getContext();

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                File updatesDir = new File(ctx.getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                File apkFile = new File(updatesDir, fileName);

                emitProgress("downloading", 3, 0, 0, "正在连接 GitHub 下载 v" + version + " 安装包……");
                conn = openFollowingRedirects(url);
                long contentLength = conn.getContentLengthLong();
                double totalMb = contentLength > 0 ? contentLength / (1024.0 * 1024.0) : 0;

                InputStream in = new BufferedInputStream(conn.getInputStream());
                FileOutputStream out = new FileOutputStream(apkFile);
                byte[] buffer = new byte[16384];
                long downloaded = 0;
                int lastReportedPct = -1;
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                    downloaded += read;
                    if (contentLength > 0) {
                        int pct = (int) Math.min(98, (downloaded * 100L) / contentLength);
                        if (pct >= lastReportedPct + 2 || pct == 98) {
                            lastReportedPct = pct;
                            double dlMb = downloaded / (1024.0 * 1024.0);
                            emitProgress(
                                "downloading",
                                Math.max(4, pct),
                                dlMb,
                                totalMb,
                                String.format(java.util.Locale.US, "正在下载新版 APK：%.1f / %.1f MB", dlMb, totalMb)
                            );
                        }
                    }
                }
                out.flush();
                out.close();
                in.close();

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !ctx.getPackageManager().canRequestPackageInstalls()) {
                    emitProgress("idle", 100, totalMb, totalMb, "下载完成！请允许「安装未知应用」权限后再次点击一键更新");
                    Intent permIntent = new Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + ctx.getPackageName())
                    );
                    permIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(permIntent);
                    JSObject res = new JSObject();
                    res.put("started", true);
                    res.put("needsPermission", true);
                    res.put("message", "请在弹出的系统设置中允许本应用「安装未知应用」，返回后再点一次一键更新即可直接覆盖升级。");
                    call.resolve(res);
                    return;
                }

                emitProgress("applying", 100, totalMb, totalMb, "下载完成，正在唤起 Android 系统安装器覆盖升级……");
                Uri apkUri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apkFile);
                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(installIntent);

                JSObject res = new JSObject();
                res.put("started", true);
                res.put("needsPermission", false);
                call.resolve(res);
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                emitProgress("error", 0, 0, 0, "自动拉取 APK 更新失败：" + msg);
                call.reject(msg);
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        }).start();
    }
}
