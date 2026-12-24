package id.doaharian.uji;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Before the bridge starts: tapping a reminder makes the plugin remove it, and its arrival time with it.
        ReminderLog.capture(this);
        registerPlugin(ReminderLogPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        ReminderLog.capture(this);
        super.onNewIntent(intent);
    }

    @Override
    public void onResume() {
        ReminderLog.capture(this);
        super.onResume();
    }
}
