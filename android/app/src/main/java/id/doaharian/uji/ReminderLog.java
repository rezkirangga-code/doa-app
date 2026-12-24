package id.doaharian.uji;

import android.app.NotificationManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.service.notification.StatusBarNotification;

/** Remembers when each reminder really appeared, as long as it is still in the notification shade. */
final class ReminderLog {

    private ReminderLog() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("reminder_log", Context.MODE_PRIVATE);
    }

    static void capture(Context context) {
        NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        SharedPreferences prefs = prefs(context);
        SharedPreferences.Editor editor = prefs.edit();
        for (StatusBarNotification shown : manager.getActiveNotifications()) {
            String key = String.valueOf(shown.getId());
            if (!prefs.contains(key)) editor.putLong(key, shown.getPostTime());
        }
        editor.apply();
    }
}
