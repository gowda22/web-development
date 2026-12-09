package in.gowda.staybook;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.telephony.SmsManager;
import android.telephony.SmsMessage;
import android.telephony.SubscriptionManager;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;

public final class RentSmsReceiver extends BroadcastReceiver {
    private static final String ALARM = "in.gowda.staybook.RENT_ALARM";
    private static final String SENT = "in.gowda.staybook.RENT_SENT";
    private static final String DELIVERED = "in.gowda.staybook.RENT_DELIVERED";
    private static final String ATTEMPT = "attempt:";
    private static final long NO_TIME = Long.MAX_VALUE;

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("rent-reminders-v2", Context.MODE_PRIVATE);
    }

    static boolean allowed(Context c) {
        return c.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED;
    }

    static synchronized boolean enabled(Context c) {
        return prefs(c).getBoolean("enabled", false);
    }

    static synchronized void enable(Context c) {
        if (!allowed(c)) { permissionDenied(c); return; }
        prefs(c).edit().putBoolean("enabled", true)
            .putString("start", LocalDate.now(RentDates.INDIA).toString()).remove("problem").commit();
        schedule(c, false);
    }

    static synchronized void disable(Context c) {
        prefs(c).edit().putBoolean("enabled", false).remove("problem").commit();
        schedule(c, false);
    }

    static synchronized void permissionDenied(Context c) {
        prefs(c).edit().putBoolean("enabled", false).putString("problem",
            "SMS permission is unavailable. Your Android installer or device may restrict it. Use a WhatsApp draft or the calendar instead.").commit();
        schedule(c, false);
    }

    static synchronized void ownerEnabled(Context c, boolean enabled) {
        SharedPreferences.Editor edit = prefs(c).edit().putBoolean("ownerOn", enabled);
        if (enabled) {
            OwnerAlerts.channel(c);
            if (!prefs(c).getBoolean("ownerOn", false)) edit.putString("ownerStart", LocalDate.now(RentDates.INDIA).toString());
        }
        edit.commit();
        schedule(c, false);
    }

    static synchronized String ownerStatus(Context c) {
        if (!prefs(c).getBoolean("ownerOn", false)) return "Owner notifications off.";
        if (!OwnerAlerts.available(c)) return "Owner notifications blocked. Allow notifications and the Rent due channel in Android settings.";
        return "Owner notifications on. Unpaid rent appears on this phone on the due day.";
    }

    static synchronized void refresh(Context c) { schedule(c, false); }

    private static LocalDate smsFrom(JSONObject p) {
        // Older native records were exclusively SMS opt-ins; a present JSON null is explicit opt-out.
        if (p.optString("phone", "").isEmpty()) return null;
        String value = p.has("smsFrom") ? (p.isNull("smsFrom") ? "" : p.optString("smsFrom")) : p.optString("from");
        return value.isEmpty() ? null : LocalDate.parse(value);
    }

    static synchronized boolean sync(Context c, String json) {
        try {
            JSONArray source = new JSONArray(json);
            JSONArray plans = new JSONArray();
            Set<String> ids = new HashSet<>();
            for (int i=0; i<source.length(); i++) {
                JSONObject plan = source.getJSONObject(i);
                String id = plan.getString("id");
                if (id.isEmpty() || !ids.add(id)) throw new IllegalArgumentException("Invalid resident ID");
                LocalDate.parse(plan.getString("joined"));
                LocalDate.parse(plan.getString("from"));
                if (plan.getString("name").trim().isEmpty() || plan.getLong("rent") < 0)
                    throw new IllegalArgumentException("Invalid resident");
                String phone = normalizedPhone(plan.optString("phone", ""));
                plan.put("phone", phone == null ? "" : phone);
                smsFrom(plan);
                JSONObject balances = plan.getJSONObject("balances");
                for (Iterator<String> dates=balances.keys(); dates.hasNext();) {
                    String date = dates.next();
                    LocalDate.parse(date);
                    if (balances.getLong(date) < 0) throw new IllegalArgumentException("Invalid balance");
                }
                plans.put(plan);
            }
            SharedPreferences.Editor edit = prefs(c).edit().putString("plans", plans.toString()).remove("syncError");
            if (!edit.commit()) return false;
            schedule(c, false);
            return true;
        } catch (RuntimeException | JSONException ex) {
            prefs(c).edit().putString("plans", "[]").putString("syncError",
                "Reminder list could not be validated. Check resident details and save again.").commit();
            schedule(c, false);
            return false;
        }
    }

    private static String normalizedPhone(String value) {
        String digits = value.trim().replaceAll("[ ()-]", "");
        if (digits.matches("[0-9]{10}")) return "+91" + digits;
        if (digits.matches("[1-9][0-9]{10,14}")) return "+" + digits;
        return digits.matches("\\+[1-9][0-9]{7,14}") ? digits : null;
    }

    private static PendingIntent alarm(Context c) {
        Intent intent = new Intent(c, RentSmsReceiver.class).setAction(ALARM);
        return PendingIntent.getBroadcast(c, 1, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    // A single inexact alarm is recalculated whenever plans, balances or Android's clock change.
    // The app reserves each cycle durably before invoking the carrier, even if the process stops.
    private static void schedule(Context c, boolean dispatch) {
        scheduleAt(c, dispatch, ZonedDateTime.now(RentDates.INDIA));
    }

    static synchronized void scheduleAt(Context c, boolean dispatch, ZonedDateTime now) {
        AlarmManager alarms = c.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        SharedPreferences db = prefs(c);
        PendingIntent tick = alarm(c);
        boolean smsOn = enabled(c) && allowed(c);
        if (enabled(c) && !smsOn) {
            db.edit().putBoolean("enabled", false).putString("problem", "SMS permission is unavailable. Enable it again or use a manual reminder.").commit();
        }
        boolean ownerOn = db.getBoolean("ownerOn", false) && OwnerAlerts.available(c);
        LocalDate today = now.toLocalDate();
        LocalDate smsStart = LocalDate.parse(db.getString("start", today.toString()));
        LocalDate ownerStart = LocalDate.parse(db.getString("ownerStart", today.toString()));
        long next = NO_TIME;
        try {
            JSONArray plans = new JSONArray(db.getString("plans", "[]"));
            OwnerAlerts.reconcile(c, plans, ownerOn);
            for (int i=0; i<plans.length(); i++) {
                JSONObject p = plans.getJSONObject(i);
                LocalDate joined = LocalDate.parse(p.getString("joined"));
                LocalDate from = LocalDate.parse(p.getString("from"));
                LocalDate smsDate = smsFrom(p);
                if (!ownerOn && (!smsOn || smsDate == null)) continue;
                next = Math.min(next, RentDates.nextDue(joined, from, today).toInstant().toEpochMilli());
                LocalDate due = RentDates.activeCycle(joined, from, today);
                if (due == null || !due.equals(today)) continue;
                long amount = p.getJSONObject("balances").optLong(due.toString(), p.getLong("rent"));
                if (amount <= 0) continue;
                String cycle = due + ":" + p.getString("id");
                String smsKey = ATTEMPT + cycle;
                String ownerKey = "alert:" + cycle;
                boolean sendSms = ReminderDecision.eligible(due, today, smsStart, smsDate, smsOn, db.contains(smsKey));
                boolean notifyOwner = ReminderDecision.eligible(due, today, ownerStart, from, ownerOn, db.contains(ownerKey));
                if (!sendSms && !notifyOwner) continue;
                long release = RentDates.morning(due).toInstant().toEpochMilli();
                long nowMs = now.toInstant().toEpochMilli();
                if (release > nowMs || !dispatch) {
                    next = Math.min(next, Math.max(release, nowMs + 1000L));
                    continue;
                }
                if (notifyOwner && db.edit().putBoolean(ownerKey, true).commit()) {
                    try { OwnerAlerts.post(c, p, due, amount); }
                    catch (SecurityException denied) { db.edit().remove(ownerKey).commit(); }
                }
                if (sendSms) send(c, p, due, amount, smsKey);
            }
        } catch (RuntimeException | JSONException ex) {
            db.edit().putString("syncError", "Reminder list is unavailable. Open the live register to refresh it.").commit();
            alarms.cancel(tick);
            return;
        }
        if (next == NO_TIME) alarms.cancel(tick);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, tick);
    }

    private static PendingIntent callback(Context c, String action, String key) {
        Uri data = new Uri.Builder().scheme("staybook").authority("rent").appendPath(key).build();
        Intent intent = new Intent(c, RentSmsReceiver.class).setAction(action).setData(data);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        if (DELIVERED.equals(action) && android.os.Build.VERSION.SDK_INT >= 31) {
            // Android's telephony service fills in the delivery-report PDU on this explicit receiver.
            flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE;
        } else if (DELIVERED.equals(action)) flags = PendingIntent.FLAG_UPDATE_CURRENT;
        return PendingIntent.getBroadcast(c, 0, intent, flags);
    }

    private static void send(Context c, JSONObject p, LocalDate due, long amount, String key) throws JSONException {
        JSONObject event = new JSONObject().put("who", p.getString("name")).put("date", due.toString())
            .put("state", "submitted").put("detail", "Submitted to Android; waiting for the SIM result.")
            .put("updated", System.currentTimeMillis());
        SharedPreferences db = prefs(c);
        if (!db.edit().putString(key, event.toString()).commit()) return;
        try {
            int sim = SubscriptionManager.getDefaultSmsSubscriptionId();
            if (sim < 0 || sim == Integer.MAX_VALUE) {
                update(c, key, "failed", "No default SMS SIM. Select one in Android settings, then use a manual reminder for this cycle.");
                return;
            }
            String property = p.optString("property", "").replaceAll("\\s+", " ").trim();
            if (property.isEmpty()) property = "PG rent";
            String prefix = "Please pay Rs. " + OwnerAlerts.amount(amount) + " for rent due " + due + ". ";
            // Keep the entire text within one UCS-2 SMS, including non-English property names.
            int end = Math.min(property.length(), Math.max(0, 70 - prefix.length()));
            if (end > 0 && Character.isHighSurrogate(property.charAt(end - 1))) end--;
            String body = prefix + property.substring(0, end);
            SmsManager manager = android.os.Build.VERSION.SDK_INT >= 31
                ? c.getSystemService(SmsManager.class).createForSubscriptionId(sim)
                : SmsManager.getSmsManagerForSubscriptionId(sim);
            manager.sendTextMessage(p.getString("phone"), null, body,
                callback(c, SENT, key), callback(c, DELIVERED, key));
        } catch (SecurityException e) {
            update(c, key, "failed", "Android blocked the SMS. Use a manual reminder.");
        } catch (RuntimeException e) {
            update(c, key, "failed", "This phone could not submit the SMS. Use a manual reminder.");
        }
    }

    private static synchronized void update(Context c, String key, String state, String detail) {
        SharedPreferences db = prefs(c);
        if (!db.contains(key) || !key.startsWith(ATTEMPT)) return;
        try {
            JSONObject e = new JSONObject(db.getString(key, "{}"));
            String old = e.optString("state");
            if ("delivered".equals(old) || ("sent".equals(state) && !"submitted".equals(old))) return;
            e.put("state", state).put("detail", detail).put("updated", System.currentTimeMillis());
            db.edit().putString(key, e.toString()).commit();
        } catch (JSONException ignored) { }
    }

    static synchronized String status(Context c) {
        SharedPreferences db = prefs(c);
        int count = 0;
        try {
            JSONArray plans = new JSONArray(db.getString("plans", "[]"));
            for (int i=0; i<plans.length(); i++) if (smsFrom(plans.getJSONObject(i)) != null) count++;
        } catch (JSONException ignored) { }
        StringBuilder result = new StringBuilder();
        if (enabled(c) && allowed(c)) result.append("Automatic SMS on. ").append(count).append(count == 1 ? " enrolled resident." : " enrolled residents.");
        else if (enabled(c)) result.append("SMS permission was revoked. Enable SMS again or send a WhatsApp draft.");
        else result.append("Automatic SMS off.");
        for (String error : new String[]{"problem", "syncError"}) {
            if (db.contains(error)) result.append(" ").append(db.getString(error, ""));
        }
        ArrayList<JSONObject> recent = new ArrayList<>();
        for (Map.Entry<String,?> entry : db.getAll().entrySet()) {
            if (!entry.getKey().startsWith(ATTEMPT)) continue;
            try { recent.add(new JSONObject((String) entry.getValue())); } catch (JSONException ignored) { }
        }
        recent.sort((a,b) -> Long.compare(b.optLong("updated"), a.optLong("updated")));
        for (int i=0; i<Math.min(3, recent.size()); i++) {
            JSONObject event = recent.get(i);
            result.append("\n").append(event.optString("who")).append(" · ").append(event.optString("date"))
               .append(" · ").append(event.optString("detail"));
        }
        return result.toString();
    }

    private void delivery(Context c, Intent intent, String key) {
        byte[] pdu = intent.getByteArrayExtra("pdu");
        String format = intent.getStringExtra("format");
        if (pdu == null) return;
        SmsMessage sms = format == null ? SmsMessage.createFromPdu(pdu) : SmsMessage.createFromPdu(pdu, format);
        if (sms == null || !sms.isStatusReportMessage()) return;
        int value = sms.getStatus();
        if (value == 0) update(c, key, "delivered", "Delivery confirmed by the carrier.");
        else if (value >= 64) update(c, key, "failed", "Carrier reported unsuccessful delivery.");
        else update(c, key, "reported", "Carrier status report received; delivery is unconfirmed.");
    }

    @Override public void onReceive(Context c, Intent intent) {
        String action = intent.getAction();
        if (SENT.equals(action) || DELIVERED.equals(action)) {
            String key = intent.getData() == null ? null : intent.getData().getLastPathSegment();
            if (key == null) return;
            if (DELIVERED.equals(action)) { delivery(c, intent, key); return; }
            int code = getResultCode();
            if (code == Activity.RESULT_OK) update(c, key, "sent", "Sent by the SIM. A delivery report may follow.");
            else update(c, key, "failed", "SIM send failed (Android code " + code + "). Use a manual reminder.");
            return;
        }
        schedule(c, ALARM.equals(action));
    }
}
