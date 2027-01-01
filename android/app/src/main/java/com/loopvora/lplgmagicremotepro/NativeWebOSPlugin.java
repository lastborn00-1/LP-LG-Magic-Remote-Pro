package com.loopvora.lplgmagicremotepro;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.DhcpInfo;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.WebSocket;
import okhttp3.WebSocketListener;

@CapacitorPlugin(name = "NativeWebOS")
public class NativeWebOSPlugin extends Plugin {
    private static final String SSDP_ADDR = "239.255.255.250";
    private static final int SSDP_PORT = 1900;
    private static final String LG_ST = "urn:lge-com:service:webos-second-screen:1";

    private static volatile NativeWebOSPlugin instance;
    public static volatile boolean hardwareVolumeKeysEnabled = true;

    private final Map<String, WebSocket> sockets = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newCachedThreadPool();
    private OkHttpClient plainClient;
    private OkHttpClient lanTlsClient;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    public static boolean hasActiveBridge() {
        return instance != null;
    }

    public static void dispatchHardwareKey(String key) {
        NativeWebOSPlugin inst = instance;
        if (inst == null) return;
        JSObject data = new JSObject();
        data.put("key", key);
        inst.notifyListeners("hardwareKey", data);
    }

    public static boolean dispatchRemoteAction(String action) {
        NativeWebOSPlugin inst = instance;
        if (inst == null) return false;
        JSObject data = new JSObject();
        data.put("action", action);
        inst.notifyListeners("remoteAction", data);
        return true;
    }

    public static void dispatchAppLifecycle(String state) {
        NativeWebOSPlugin inst = instance;
        if (inst == null) return;
        JSObject data = new JSObject();
        data.put("state", state);
        inst.notifyListeners("appLifecycle", data);
    }

    private static Network findActiveWifiNetwork(Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return null;
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getApplicationContext().getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return null;
            for (Network net : cm.getAllNetworks()) {
                NetworkCapabilities caps = cm.getNetworkCapabilities(net);
                if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) {
                    return net;
                }
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static String getWifiBroadcastAddress(Context context) {
        if (context == null) return null;
        try {
            WifiManager wm = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm == null) return null;
            DhcpInfo dhcp = wm.getDhcpInfo();
            if (dhcp == null || dhcp.ipAddress == 0 || dhcp.netmask == 0) return null;
            int broadcast = (dhcp.ipAddress & dhcp.netmask) | ~dhcp.netmask;
            byte[] quads = new byte[4];
            for (int k = 0; k < 4; k++) {
                quads[k] = (byte) ((broadcast >> (k * 8)) & 0xFF);
            }
            return InetAddress.getByAddress(quads).getHostAddress();
        } catch (Exception ignored) {
            return null;
        }
    }

    /**
     * Blasts 5 Wake-on-LAN magic packet bursts over the phone's Wi-Fi interface to:
     * global broadcast (255.255.255.255), DHCP subnet broadcast, TV /24 broadcast,
     * and TV unicast IP on UDP ports 9 and 7.
     */
    public static List<String> blastWakeOnLan(Context context, String mac, String host, String fallbackBroadcast) throws Exception {
        String clean = mac.replaceAll("[^a-fA-F0-9]", "");
        if (clean.length() != 12) {
            throw new IllegalArgumentException("Invalid MAC address");
        }
        byte[] macBytes = new byte[6];
        for (int i = 0; i < 6; i++) {
            macBytes[i] = (byte) Integer.parseInt(clean.substring(i * 2, i * 2 + 2), 16);
        }
        byte[] packet = new byte[6 + 16 * 6];
        for (int i = 0; i < 6; i++) packet[i] = (byte) 0xff;
        for (int i = 6; i < packet.length; i += 6) {
            System.arraycopy(macBytes, 0, packet, i, 6);
        }

        List<String> targets = new ArrayList<>();
        targets.add(fallbackBroadcast != null && !fallbackBroadcast.isEmpty() ? fallbackBroadcast : "255.255.255.255");

        String dhcpBroadcast = getWifiBroadcastAddress(context);
        if (dhcpBroadcast != null && !dhcpBroadcast.isEmpty() && !targets.contains(dhcpBroadcast)) {
            targets.add(dhcpBroadcast);
        }

        if (host != null && host.matches("^\\d+\\.\\d+\\.\\d+\\.\\d+$")) {
            String subnet = host.substring(0, host.lastIndexOf('.')) + ".255";
            if (!targets.contains(subnet)) targets.add(subnet);
            if (!targets.contains(host)) targets.add(host);
        }

        int[] ports = new int[]{9, 7};
        Network wifiNet = findActiveWifiNetwork(context);

        try (DatagramSocket socket = new DatagramSocket()) {
            socket.setBroadcast(true);
            if (wifiNet != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP_MR1) {
                try {
                    wifiNet.bindSocket(socket);
                } catch (Exception ignored) {}
            }
            for (int round = 0; round < 5; round++) {
                for (String target : targets) {
                    try {
                        InetAddress addr = InetAddress.getByName(target);
                        for (int port : ports) {
                            socket.send(new DatagramPacket(packet, packet.length, addr, port));
                        }
                    } catch (Exception ignored) {}
                }
                if (round < 4) {
                    Thread.sleep(80);
                }
            }
        }
        return targets;
    }

    private synchronized OkHttpClient getClientForUrl(String url) {
        if (url != null && url.toLowerCase().startsWith("wss://") && isPrivateLanUrl(url)) {
            if (lanTlsClient == null) {
                lanTlsClient = buildLanTlsClient();
            }
            return lanTlsClient;
        }
        if (plainClient == null) {
            plainClient = new OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .pingInterval(45, TimeUnit.SECONDS)
                .build();
        }
        return plainClient;
    }

    private boolean isPrivateLanUrl(String url) {
        try {
            String host = new URI(url).getHost();
            if (host == null) return false;
            return host.equals("localhost")
                || host.equals("127.0.0.1")
                || host.startsWith("192.168.")
                || host.startsWith("10.")
                || host.matches("^172\\.(1[6-9]|2\\d|3[01])\\..*");
        } catch (Exception e) {
            return false;
        }
    }

    private OkHttpClient buildLanTlsClient() {
        try {
            TrustManager[] trustAllLan = new TrustManager[]{
                new X509TrustManager() {
                    @Override public void checkClientTrusted(X509Certificate[] chain, String authType) {}
                    @Override public void checkServerTrusted(X509Certificate[] chain, String authType) {}
                    @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
                }
            };
            SSLContext sslContext = SSLContext.getInstance("TLS");
            sslContext.init(null, trustAllLan, new SecureRandom());
            return new OkHttpClient.Builder()
                .sslSocketFactory(sslContext.getSocketFactory(), (X509TrustManager) trustAllLan[0])
                .hostnameVerifier((hostname, session) -> true)
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .pingInterval(45, TimeUnit.SECONDS)
                .build();
        } catch (Exception e) {
            return new OkHttpClient.Builder()
                .connectTimeout(10, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS)
                .build();
        }
    }

    @PluginMethod
    public void setHardwareVolumeKeys(PluginCall call) {
        hardwareVolumeKeysEnabled = call.getBoolean("enabled", true);
        call.resolve();
    }

    @PluginMethod
    public void updateNotificationRemote(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        String tvName = call.getString("tvName", "LP LG Remote");
        boolean connected = call.getBoolean("connected", false);
        boolean muted = call.getBoolean("muted", false);
        int volume = call.getInt("volume", 0);
        String mac = call.getString("mac", "");
        String host = call.getString("host", "");

        SharedPreferences prefs = getContext().getSharedPreferences(NotificationHelper.PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit()
            .putString("tvName", tvName)
            .putString("mac", mac != null ? mac : "")
            .putString("host", host != null ? host : "")
            .apply();

        NotificationHelper.update(getContext(), enabled, tvName, connected, muted, volume);
        call.resolve();
    }

    @PluginMethod
    public void wsOpen(PluginCall call) {
        String socketId = call.getString("socketId");
        String url = call.getString("url");
        if (socketId == null || url == null) {
            call.reject("Missing socketId or url");
            return;
        }

        WebSocket old = sockets.remove(socketId);
        if (old != null) {
            try { old.close(1000, "Replaced"); } catch (Exception ignored) {}
        }

        Request request = new Request.Builder().url(url).build();
        OkHttpClient client = getClientForUrl(url);
        WebSocket ws = client.newWebSocket(request, new WebSocketListener() {
            @Override
            public void onOpen(WebSocket webSocket, Response response) {
                JSObject data = new JSObject();
                data.put("socketId", socketId);
                notifyListeners("wsOpen", data);
            }

            @Override
            public void onMessage(WebSocket webSocket, String text) {
                JSObject data = new JSObject();
                data.put("socketId", socketId);
                data.put("data", text);
                notifyListeners("wsMessage", data);
            }

            @Override
            public void onClosing(WebSocket webSocket, int code, String reason) {
                webSocket.close(code, reason);
            }

            @Override
            public void onClosed(WebSocket webSocket, int code, String reason) {
                sockets.remove(socketId);
                JSObject data = new JSObject();
                data.put("socketId", socketId);
                data.put("code", code);
                data.put("reason", reason != null ? reason : "");
                notifyListeners("wsClose", data);
            }

            @Override
            public void onFailure(WebSocket webSocket, Throwable t, Response response) {
                sockets.remove(socketId);
                JSObject err = new JSObject();
                err.put("socketId", socketId);
                err.put("message", t.getMessage() != null ? t.getMessage() : "WebSocket failure");
                notifyListeners("wsError", err);

                JSObject close = new JSObject();
                close.put("socketId", socketId);
                close.put("code", response != null ? response.code() : 1006);
                close.put("reason", t.getMessage() != null ? t.getMessage() : "");
                notifyListeners("wsClose", close);
            }
        });

        sockets.put(socketId, ws);
        call.resolve();
    }

    @PluginMethod
    public void wsSend(PluginCall call) {
        String socketId = call.getString("socketId");
        String data = call.getString("data");
        if (socketId == null || data == null) {
            call.reject("Missing socketId or data");
            return;
        }
        WebSocket ws = sockets.get(socketId);
        if (ws == null) {
            call.reject("Socket not open");
            return;
        }
        if (ws.send(data)) call.resolve();
        else call.reject("Failed to queue WebSocket frame");
    }

    @PluginMethod
    public void wsClose(PluginCall call) {
        String socketId = call.getString("socketId");
        int code = call.getInt("code", 1000);
        String reason = call.getString("reason", "Client disconnect");
        if (socketId != null) {
            WebSocket ws = sockets.remove(socketId);
            if (ws != null) {
                try { ws.close(code, reason); } catch (Exception ignored) {}
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void discoverTVs(PluginCall call) {
        int timeoutMs = call.getInt("timeoutMs", 2800);
        executor.execute(() -> {
            WifiManager.MulticastLock lock = null;
            DatagramSocket socket = null;
            Map<String, JSObject> found = new HashMap<>();

            try {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    lock = wm.createMulticastLock("lp_lg_remote_ssdp");
                    lock.setReferenceCounted(true);
                    lock.acquire();
                }

                socket = new DatagramSocket();
                socket.setSoTimeout(500);
                String query = "M-SEARCH * HTTP/1.1\r\n"
                    + "HOST: " + SSDP_ADDR + ":" + SSDP_PORT + "\r\n"
                    + "MAN: \"ssdp:discover\"\r\n"
                    + "MX: 2\r\n"
                    + "ST: " + LG_ST + "\r\n\r\n";
                byte[] queryBytes = query.getBytes(StandardCharsets.UTF_8);
                InetAddress group = InetAddress.getByName(SSDP_ADDR);
                socket.send(new DatagramPacket(queryBytes, queryBytes.length, group, SSDP_PORT));
                socket.send(new DatagramPacket(queryBytes, queryBytes.length, group, SSDP_PORT));

                long deadline = System.currentTimeMillis() + timeoutMs;
                byte[] buf = new byte[2048];
                Pattern serverPattern = Pattern.compile("SERVER:\\s*(.+)", Pattern.CASE_INSENSITIVE);
                Pattern usnPattern = Pattern.compile("USN:\\s*(.+)", Pattern.CASE_INSENSITIVE);

                while (System.currentTimeMillis() < deadline) {
                    try {
                        DatagramPacket packet = new DatagramPacket(buf, buf.length);
                        socket.receive(packet);
                        String text = new String(packet.getData(), 0, packet.getLength(), StandardCharsets.UTF_8);
                        if (!text.toLowerCase().contains("lge") && !text.toLowerCase().contains("webos")) {
                            continue;
                        }
                        String host = packet.getAddress().getHostAddress();
                        if (host != null && !found.containsKey(host)) {
                            JSObject tv = new JSObject();
                            tv.put("host", host);
                            tv.put("name", "LG webOS TV (" + host + ")");
                            Matcher sm = serverPattern.matcher(text);
                            if (sm.find()) tv.put("model", sm.group(1).trim());
                            Matcher um = usnPattern.matcher(text);
                            if (um.find()) tv.put("usn", um.group(1).trim());
                            found.put(host, tv);
                        }
                    } catch (SocketTimeoutException ignored) {}
                }

                JSArray list = new JSArray();
                for (JSObject tv : found.values()) list.put(tv);
                JSObject res = new JSObject();
                res.put("devices", list);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("SSDP discovery failed: " + e.getMessage());
            } finally {
                if (socket != null) try { socket.close(); } catch (Exception ignored) {}
                if (lock != null && lock.isHeld()) try { lock.release(); } catch (Exception ignored) {}
            }
        });
    }

    @PluginMethod
    public void sendWakeOnLan(PluginCall call) {
        String mac = call.getString("mac");
        String host = call.getString("host");
        String broadcast = call.getString("broadcast", "255.255.255.255");
        if (mac == null) {
            call.reject("Missing MAC address");
            return;
        }
        executor.execute(() -> {
            try {
                List<String> targets = blastWakeOnLan(getContext(), mac, host, broadcast);
                JSArray arr = new JSArray();
                for (String t : targets) arr.put(t);
                JSObject res = new JSObject();
                res.put("targets", arr);
                res.put("bursts", 5);
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Wake-on-LAN failed: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void vibrate(PluginCall call) {
        int ms = call.getInt("ms", 12);
        try {
            Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
                } else {
                    v.vibrate(ms);
                }
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) instance = null;
        for (WebSocket ws : sockets.values()) {
            try { ws.close(1000, "App destroyed"); } catch (Exception ignored) {}
        }
        sockets.clear();
        executor.shutdownNow();
        super.handleOnDestroy();
    }
}
