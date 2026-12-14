package com.bangbang.offline;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import com.chaquo.python.PyObject;
import com.chaquo.python.Python;
import com.chaquo.python.android.AndroidPlatform;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {
    private static final int REQ_STORAGE = 101;
    private static volatile boolean serverStarted = false;

    private WebView webView;
    private LinearLayout statusLayout;
    private TextView statusText;
    private Button permBtn;
    private Button retryBtn;
    private volatile boolean polling = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        hideSystemUI();
        buildUI();
        checkAndBoot();
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemUI();
        if (webView != null && webView.getVisibility() != View.VISIBLE && !polling) {
            checkAndBoot();
        }
    }

    private void hideSystemUI() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_FULLSCREEN
        );
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void buildUI() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0b1020"));

        statusLayout = new LinearLayout(this);
        statusLayout.setOrientation(LinearLayout.VERTICAL);
        statusLayout.setGravity(Gravity.CENTER);
        statusLayout.setPadding(48, 48, 48, 48);

        statusText = new TextView(this);
        statusText.setTextColor(Color.WHITE);
        statusText.setTextSize(15f);
        statusText.setGravity(Gravity.CENTER);
        statusText.setText("Đang kiểm tra dữ liệu BangBang...");

        permBtn = new Button(this);
        permBtn.setText("Cấp quyền truy cập bộ nhớ");
        permBtn.setVisibility(View.GONE);
        permBtn.setOnClickListener(v -> requestStoragePerm());

        retryBtn = new Button(this);
        retryBtn.setText("Kiểm tra lại");
        retryBtn.setVisibility(View.GONE);
        retryBtn.setOnClickListener(v -> checkAndBoot());

        statusLayout.addView(statusText);
        statusLayout.addView(permBtn);
        statusLayout.addView(retryBtn);

        webView = new WebView(this);
        webView.setVisibility(View.GONE);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());

        root.addView(statusLayout, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        root.addView(webView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
    }

    private boolean hasStoragePerm() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            return Environment.isExternalStorageManager();
        }
        return checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestStoragePerm() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
            intent.setData(Uri.parse("package:" + getPackageName()));
            startActivity(intent);
        } else {
            requestPermissions(new String[]{
                Manifest.permission.READ_EXTERNAL_STORAGE,
                Manifest.permission.WRITE_EXTERNAL_STORAGE
            }, REQ_STORAGE);
        }
    }

    private File resolveDataRoot() {
        File dl = new File(Environment.getExternalStorageDirectory(), "Download/BangBang");
        if (new File(dl, "data/bangbang.sqlite3").isFile()) return dl;
        File dl2 = new File(Environment.getExternalStorageDirectory(), "Download/Bangbang");
        if (new File(dl2, "data/bangbang.sqlite3").isFile()) return dl2;
        File root = new File(Environment.getExternalStorageDirectory(), "BangBang");
        if (new File(root, "data/bangbang.sqlite3").isFile()) return root;
        return null;
    }

    /** Copy SQLite DB into app-private ext4/f2fs storage for fast, WAL-safe I/O on Android. */
    private File ensureInternalDatabase(File dataRoot) throws Exception {
        File src = new File(dataRoot, "data/bangbang.sqlite3");
        File dst = new File(getFilesDir(), "bangbang.sqlite3");
        if (!dst.isFile() || dst.length() == 0) {
            try (FileInputStream in = new FileInputStream(src);
                 FileOutputStream out = new FileOutputStream(dst)) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            }
        }
        return dst;
    }

    private boolean isServerHealthy() {
        try {
            URL url = new URL("http://127.0.0.1:19083/health");
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(400);
            conn.setReadTimeout(400);
            return conn.getResponseCode() == 200;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void checkAndBoot() {
        if (!hasStoragePerm()) {
            statusText.setText("Vui lòng cấp quyền truy cập bộ nhớ để đọc thư mục game (Download/BangBang).");
            permBtn.setVisibility(View.VISIBLE);
            retryBtn.setVisibility(View.VISIBLE);
            return;
        }
        permBtn.setVisibility(View.GONE);
        File dataRoot = resolveDataRoot();
        if (dataRoot == null) {
            statusText.setText("Chưa thấy dữ liệu game!\nHãy chép 2 thư mục 'data' và 'www' từ laptop vào:\nDownload/BangBang/\n(rồi bấm Kiểm tra lại)");
            retryBtn.setVisibility(View.VISIBLE);
            return;
        }
        retryBtn.setVisibility(View.GONE);
        statusText.setText("Đang khởi động server BangBang...\n(Lần đầu mở có thể mất 5-15 giây)");
        startPythonServer(dataRoot);
    }

    private void startPythonServer(final File dataRoot) {
        if (polling) return;
        polling = true;

        new Thread(() -> {
            try {
                if (isServerHealthy()) {
                    runOnUiThread(() -> {
                        polling = false;
                        statusLayout.setVisibility(View.GONE);
                        webView.setVisibility(View.VISIBLE);
                        webView.loadUrl("http://127.0.0.1:19083/html5/");
                    });
                    return;
                }

                final File internalDb = ensureInternalDatabase(dataRoot);

                if (!serverStarted) {
                    serverStarted = true;
                    new Thread(() -> {
                        try {
                            if (!Python.isStarted()) {
                                Python.start(new AndroidPlatform(MainActivity.this));
                            }
                            Python py = Python.getInstance();
                            PyObject mod = py.getModule("android_entry");
                            mod.callAttr("start_server", dataRoot.getAbsolutePath(), internalDb.getAbsolutePath());
                        } catch (Exception e) {
                            serverStarted = false;
                            runOnUiThread(() -> {
                                polling = false;
                                statusText.setText("Lỗi khởi động server:\n" + e.getMessage());
                                retryBtn.setVisibility(View.VISIBLE);
                            });
                        }
                    }, "bb-python-server").start();
                }

                for (int i = 0; i < 180; i++) {
                    if (Python.isStarted()) {
                        try {
                            String pyErr = Python.getInstance().getModule("android_entry").callAttr("get_last_error").toString();
                            if (pyErr != null && !pyErr.isEmpty()) {
                                serverStarted = false;
                                runOnUiThread(() -> {
                                    polling = false;
                                    statusText.setText("Lỗi server Python:\n" + pyErr);
                                    retryBtn.setVisibility(View.VISIBLE);
                                });
                                return;
                            }
                        } catch (Exception ignored) {}
                    }
                    if (isServerHealthy()) {
                        runOnUiThread(() -> {
                            polling = false;
                            statusLayout.setVisibility(View.GONE);
                            webView.setVisibility(View.VISIBLE);
                            webView.loadUrl("http://127.0.0.1:19083/html5/");
                        });
                        return;
                    }
                    try { Thread.sleep(500); } catch (InterruptedException ignored) {}
                }
                runOnUiThread(() -> {
                    polling = false;
                    statusText.setText("Server khởi động quá lâu. Hãy bấm Kiểm tra lại.");
                    retryBtn.setVisibility(View.VISIBLE);
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    polling = false;
                    statusText.setText("Lỗi chuẩn bị dữ liệu:\n" + e.getMessage());
                    retryBtn.setVisibility(View.VISIBLE);
                });
            }
        }, "bb-boot-worker").start();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUI();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        }
    }
}
