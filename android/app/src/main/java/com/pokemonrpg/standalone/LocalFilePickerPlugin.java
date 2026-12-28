package com.pokemonrpg.standalone;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * Zero-permission Storage Access Framework (ACTION_OPEN_DOCUMENT) reader.
 * Reads content:// URIs directly via ContentResolver so Android WebView cannot
 * drop the handle or report 0 bytes on downloaded/cloud-backed JSON sync bundles.
 */
@CapacitorPlugin(name = "LocalFilePicker")
public class LocalFilePickerPlugin extends Plugin {

    private static final int MAX_BYTES = 64 * 1024 * 1024;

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
                        call.reject("文件超过 64MB 上限，无法作为同步包读取");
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
}
