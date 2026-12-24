package id.doaharian.uji;

import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Map;

@CapacitorPlugin(name = "ReminderLog")
public class ReminderLogPlugin extends Plugin {

    /** When each reminder appeared: { items: [{ id, at }] }, at in milliseconds. */
    @PluginMethod
    public void arrivals(PluginCall call) {
        ReminderLog.capture(getContext());
        JSArray items = new JSArray();
        for (Map.Entry<String, ?> entry : ReminderLog.prefs(getContext()).getAll().entrySet()) {
            JSObject item = new JSObject();
            item.put("id", entry.getKey());
            item.put("at", entry.getValue());
            items.put(item);
        }
        JSObject result = new JSObject();
        result.put("items", items);
        call.resolve(result);
    }

    /** Forget one reminder ({ id }) or all of them, and take it off the screen so it is not counted again. */
    @PluginMethod
    public void forget(PluginCall call) {
        Integer id = call.getInt("id");
        NotificationManager manager = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        SharedPreferences.Editor editor = ReminderLog.prefs(getContext()).edit();
        if (id == null) {
            manager.cancelAll();
            editor.clear();
        } else {
            manager.cancel(id);
            editor.remove(String.valueOf(id));
        }
        editor.commit();
        call.resolve();
    }

    /** Android's own page for this app: notifications, battery, and on some phones autostart. */
    @PluginMethod
    public void openAppInfo(PluginCall call) {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }
}
