package id.doaharian.uji;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;
import java.io.InputStream;
import java.util.Map;
import java.util.Scanner;
import org.json.JSONObject;

/** Remembers when each reminder really appeared, as long as it is still in the notification shade. */
final class ReminderLog {

    /** The privacy page promises that arrivals are kept for at most 14 days. */
    private static final long KEEP = 14L * 24 * 60 * 60 * 1000;

    private static Boolean keeps;

    private ReminderLog() {}

    /** Only a test build keeps this log: the privacy page of a release does not mention it. "release" comes from scripts/build.mjs. */
    private static boolean keeps(Context context) {
        if (keeps == null) {
            try (InputStream in = context.getAssets().open("public/config.json"); Scanner text = new Scanner(in, "UTF-8").useDelimiter("\\A")) {
                keeps = !new JSONObject(text.next()).optBoolean("release");
            } catch (Exception e) {
                keeps = false;
            }
        }
        return keeps;
    }

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("reminder_log", Context.MODE_PRIVATE);
    }

    static void capture(Context context) {
        if (!keeps(context)) return;
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        SharedPreferences prefs = prefs(context);
        SharedPreferences.Editor editor = prefs.edit();
        long oldest = System.currentTimeMillis() - KEEP;
        for (Map.Entry<String, ?> entry : prefs.getAll().entrySet()) {
            if (entry.getValue() instanceof Long && (Long) entry.getValue() < oldest) editor.remove(entry.getKey());
        }
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            String key = String.valueOf(shown.getId());
            if (!prefs.contains(key) && shown.getPostTime() >= oldest) editor.putLong(key, shown.getPostTime());
        }
        editor.apply();
    }
}
