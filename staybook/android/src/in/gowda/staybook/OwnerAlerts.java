package in.gowda.staybook;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

final class OwnerAlerts {
    static final String OPEN = "in.gowda.staybook.OPEN_REGISTER";
    private static final String CHANNEL = "owner-rent-due";
    private static final String TAG = "due:";
    private static final int NUMBER = 1;

    private OwnerAlerts() {}

    static boolean available(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return false;
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled() && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE);
    }

    static void channel(Context c) {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Rent due", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Rent reminders for the PG owner");
        channel.setLockscreenVisibility(Notification.VISIBILITY_PRIVATE);
        manager.createNotificationChannel(channel);
    }

    static String amount(long paise) {
        return BigDecimal.valueOf(paise, 2).stripTrailingZeros().toPlainString();
    }

    static void post(Context c, JSONObject p, LocalDate date, long balance) throws JSONException {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null || !available(c)) return;
        channel(c);
        Intent open = new Intent(c, MainActivity.class).setAction(OPEN)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(c, 31, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String room = p.optString("room", "").trim();
        String title = p.getString("name") + (room.isEmpty() ? "" : " · Room " + room);
        String summary = "₹" + amount(balance) + " rent due on " + date + ".";
        Notification note = new Notification.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(title).setContentText(summary)
            .setStyle(new Notification.BigTextStyle().bigText(summary))
            .setContentIntent(tap).setAutoCancel(true).setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_REMINDER).setVisibility(Notification.VISIBILITY_PRIVATE)
            .build();
        note.extras.putString("staybookDate", date.toString());
        note.extras.putLong("staybookAmount", balance);
        manager.notify(TAG + p.getString("id"), NUMBER, note);
    }

    // Remove notices for closed accounts or settled bills. Refresh a partial balance silently.
    // Checking Android's active list respects the owner's choice to dismiss a notice.
    static void reconcile(Context c, JSONArray plans, boolean active) throws JSONException {
        NotificationManager manager = c.getSystemService(NotificationManager.class);
        if (manager == null) return;
        Map<String,JSONObject> byId = new HashMap<>();
        for (int i=0; i<plans.length(); i++) {
            JSONObject p = plans.getJSONObject(i);
            byId.put(TAG + p.getString("id"), p);
        }
        for (StatusBarNotification record : manager.getActiveNotifications()) {
            String tag = record.getTag();
            if (tag == null || !tag.startsWith(TAG)) continue;
            Notification notice = record.getNotification();
            String date = notice.extras.getString("staybookDate");
            JSONObject p = byId.get(tag);
            long balance = p == null || date == null ? 0 : p.getJSONObject("balances").optLong(date, p.getLong("rent"));
            if (!active || balance <= 0) manager.cancel(tag, NUMBER);
            else if (balance != notice.extras.getLong("staybookAmount")) post(c, p, LocalDate.parse(date), balance);
        }
    }
}
