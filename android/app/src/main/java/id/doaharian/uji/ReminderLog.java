package id.doaharian.uji;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;
import java.util.Map;

/** Remembers when each reminder really appeared, as long as it is still in the notification shade. */
final class ReminderLog {

    /** The privacy page promises that arrivals are kept for at most 14 days. */
    private static final long KEEP = 14L * 24 * 60 * 60 * 1000;

    private ReminderLog() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("reminder_log", Context.MODE_PRIVATE);
    }

    static void capture(Context context) {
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
