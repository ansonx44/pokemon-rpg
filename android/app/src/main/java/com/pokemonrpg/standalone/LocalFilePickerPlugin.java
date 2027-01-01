package com.pokemonrpg.standalone;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/**
 * Zero-permission Storage Access Framework & MediaStore Downloads file bridge.
 * 1) pickJsonText: SAF ACTION_OPEN_DOCUMENT reader (avoids WebView 0-byte handles)
 * 2) saveToDownloads: writes UTF-8 JSON directly into public Download/PokemonRPG/ (API 29+ MediaStore)
 * 3) saveDocumentPicker: SAF ACTION_CREATE_DOCUMENT "Save As" picker for any folder/drive
 * 4) shareJsonFile: writes cache copy & launches Android native Share sheet via FileProvider
 */
@CapacitorPlugin(name = "LocalFilePicker")
public class LocalFilePickerPlugin extends Plugin {

    private static final int MAX_BYTES = 128 * 1024 * 1024;
    private String pendingSaveText = null;
    private String pendingSaveName = "pokemon-rpg-sync.json";

    private static String sanitizeFileName(String raw) {
        String base = (raw == null || raw.trim().isEmpty()) ? "pokemon-rpg-sync.json" : raw.trim();
        base = base.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (!base.toLowerCase().endsWith(".json")) {
            base = base + ".json";
        }
        return base;
    }

    @PluginMethod
    public void pickJsonText(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[] {
            "application/json",
            "text/plain",
            "application/octet-stream",
            "*/*"
        });
        startActivityForResult(call, intent, "onJsonFilePicked");
    }

    @ActivityCallback
    private void onJsonFilePicked(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }

        Uri uri = result.getData().getData();
        if (uri == null) {
            call.reject("未获取到有效的文件地址");
            return;
        }

        new Thread(() -> {
            String fileName = "sync.json";
            long reportedSize = -1;
            ContentResolver cr = getContext().getContentResolver();
            Cursor cursor = null;
            try {
                cursor = cr.query(uri, new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE }, null, null, null);
                if (cursor != null && cursor.moveToFirst()) {
                    int nameIdx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                    if (nameIdx >= 0 && !cursor.isNull(nameIdx)) {
                        fileName = cursor.getString(nameIdx);
                    }
                    int sizeIdx = cursor.getColumnIndex(OpenableColumns.SIZE);
                    if (sizeIdx >= 0 && !cursor.isNull(sizeIdx)) {
                        reportedSize = cursor.getLong(sizeIdx);
                    }
                }
            } catch (Exception ignored) {
                // Keep defaults
            } finally {
                if (cursor != null) {
                    cursor.close();
                }
            }

            try (InputStream in = cr.openInputStream(uri)) {
                if (in == null) {
                    call.reject("系统无法打开该文件（" + fileName + "），请先将其保存到手机本地下载目录");
                    return;
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[16384];
                int total = 0;
                int n;
                while ((n = in.read(buf)) != -1) {
                    total += n;
                    if (total > MAX_BYTES) {
                        call.reject("文件超过 128MB 上限，无法作为同步包读取");
                        return;
                    }
                    out.write(buf, 0, n);
                }
                byte[] bytes = out.toByteArray();
                String text = new String(bytes, StandardCharsets.UTF_8);
                JSObject res = new JSObject();
                res.put("canceled", false);
                res.put("name", fileName);
                res.put("size", bytes.length);
                res.put("reportedSize", reportedSize);
                res.put("text", text);
                call.resolve(res);
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                call.reject("读取文件失败（" + fileName + "）：" + msg);
            }
        }).start();
    }

    /**
     * Save JSON text directly into Android public Download/PokemonRPG/<fileName> (zero runtime permission on API 29+).
     */
    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        final String fileName = sanitizeFileName(call.getString("fileName", "pokemon-rpg-sync.json"));
        final String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("导出内容为空，无法保存");
            return;
        }

        new Thread(() -> {
            byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver cr = getContext().getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, fileName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                    values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/PokemonRPG");
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    Uri uri = cr.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (uri == null) {
                        call.reject("无法在系统下载目录创建文件，请尝试使用「另存为」");
                        return;
                    }
                    try (OutputStream os = cr.openOutputStream(uri)) {
                        if (os == null) {
                            call.reject("系统拒绝写入下载目录，请尝试使用「另存为」");
                            return;
                        }
                        os.write(bytes);
                        os.flush();
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Downloads.IS_PENDING, 0);
                    cr.update(uri, done, null, null);

                    JSObject res = new JSObject();
                    res.put("ok", true);
                    res.put("fileName", fileName);
                    res.put("size", bytes.length);
                    res.put("uri", uri.toString());
                    res.put("displayPath", "内部存储 / Download / PokemonRPG / " + fileName);
                    call.resolve(res);
                } else {
                    File baseDir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                    if (baseDir == null) {
                        baseDir = getContext().getFilesDir();
                    }
                    File targetDir = new File(baseDir, "PokemonRPG");
                    if (!targetDir.exists()) {
                        targetDir.mkdirs();
                    }
                    File outFile = new File(targetDir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(outFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    JSObject res = new JSObject();
                    res.put("ok", true);
                    res.put("fileName", fileName);
                    res.put("size", bytes.length);
                    res.put("uri", Uri.fromFile(outFile).toString());
                    res.put("displayPath", outFile.getAbsolutePath());
                    call.resolve(res);
                }
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                call.reject("保存到下载目录失败：" + msg);
            }
        }).start();
    }

    /**
     * Launch Android system "Save As" document picker (ACTION_CREATE_DOCUMENT) so user can pick any folder.
     */
    @PluginMethod
    public void saveDocumentPicker(PluginCall call) {
        String fileName = sanitizeFileName(call.getString("fileName", "pokemon-rpg-sync.json"));
        String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("导出内容为空，无法另存为");
            return;
        }
        this.pendingSaveName = fileName;
        this.pendingSaveText = text;

        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("application/json");
        intent.putExtra(Intent.EXTRA_TITLE, fileName);
        startActivityForResult(call, intent, "onSaveDocumentPicked");
    }

    @ActivityCallback
    private void onSaveDocumentPicked(PluginCall call, ActivityResult result) {
        final String textToWrite = this.pendingSaveText;
        final String defaultName = this.pendingSaveName;
        this.pendingSaveText = null;

        if (call == null) {
            return;
        }
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }
        if (textToWrite == null) {
            call.reject("导出缓存已失效，请重新点击导出");
            return;
        }

        final Uri uri = result.getData().getData();
        new Thread(() -> {
            try {
                byte[] bytes = textToWrite.getBytes(StandardCharsets.UTF_8);
                ContentResolver cr = getContext().getContentResolver();
                try (OutputStream os = cr.openOutputStream(uri, "wt")) {
                    if (os == null) {
                        call.reject("无法写入目标文件位置");
                        return;
                    }
                    os.write(bytes);
                    os.flush();
                }
                JSObject res = new JSObject();
                res.put("canceled", false);
                res.put("ok", true);
                res.put("fileName", defaultName);
                res.put("size", bytes.length);
                res.put("uri", uri.toString());
                res.put("displayPath", "已保存到你选择的目录（" + defaultName + "）");
                call.resolve(res);
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                call.reject("另存为失败：" + msg);
            }
        }).start();
    }

    /**
     * Write JSON to cache/exports and open Android system Share sheet (WeChat / QQ / File Manager / Nearby Share).
     */
    @PluginMethod
    public void shareJsonFile(PluginCall call) {
        final String fileName = sanitizeFileName(call.getString("fileName", "pokemon-rpg-sync.json"));
        final String text = call.getString("text");
        if (text == null || text.isEmpty()) {
            call.reject("分享内容为空");
            return;
        }

        new Thread(() -> {
            try {
                File exportDir = new File(getContext().getCacheDir(), "exports");
                if (!exportDir.exists()) {
                    exportDir.mkdirs();
                }
                File outFile = new File(exportDir, fileName);
                byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                String authority = getContext().getPackageName() + ".fileprovider";
                Uri contentUri = FileProvider.getUriForFile(getContext(), authority, outFile);

                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType("application/json");
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.putExtra(Intent.EXTRA_SUBJECT, fileName);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, "分享同步包：" + fileName);
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                Activity act = getActivity();
                if (act == null) {
                    call.reject("当前页面尚未就绪，请稍后重试");
                    return;
                }
                act.runOnUiThread(() -> {
                    act.startActivity(chooser);
                    JSObject res = new JSObject();
                    res.put("ok", true);
                    res.put("fileName", fileName);
                    res.put("size", bytes.length);
                    call.resolve(res);
                });
            } catch (Exception ex) {
                String msg = ex.getMessage() != null ? ex.getMessage() : ex.toString();
                call.reject("调用系统分享失败：" + msg);
            }
        }).start();
    }
}
