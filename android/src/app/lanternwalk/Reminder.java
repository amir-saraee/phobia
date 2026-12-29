package app.lanternwalk;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import java.util.Calendar;

/**
 * The daily reminder, if the player turned it on. A day after the game was
 * last opened, by daylight, at most once a day; after three in a row that
 * nobody answered it goes quiet until the game is opened again.
 */
public class Reminder extends BroadcastReceiver {
  private static final String CHANNEL = "daily";
  private static final int MOST = 3, FROM = 10, UNTIL = 20;

  /** Every time the game starts, and when the switch is moved. */
  static void set(Context c, boolean on, String title, String body) {
    prefs(c).edit().putBoolean("on", on).putString("title", title).putString("body", body).putInt("sent", 0).apply();
    if (on) next(c, System.currentTimeMillis() + AlarmManager.INTERVAL_DAY);
    else {
      alarms(c).cancel(alarm(c));
      c.getSystemService(NotificationManager.class).cancel(1);
    }
  }

  @Override public void onReceive(Context c, Intent i) {
    SharedPreferences p = prefs(c);
    if (!p.getBoolean("on", false) || p.getInt("sent", 0) >= MOST) return;
    // A restart, or an update of the app, forgets alarms.
    if (i.getAction() != null) { next(c, Math.max(p.getLong("at", 0), System.currentTimeMillis() + 60000)); return; }
    int sent = p.getInt("sent", 0) + 1;
    p.edit().putInt("sent", sent).apply();
    show(c, p.getString("title", ""), p.getString("body", ""));
    if (sent < MOST) next(c, System.currentTimeMillis() + AlarmManager.INTERVAL_DAY);
  }

  private static void next(Context c, long at) {
    Calendar t = Calendar.getInstance();
    t.setTimeInMillis(at);
    int h = t.get(Calendar.HOUR_OF_DAY);
    if (h < FROM) { t.set(Calendar.HOUR_OF_DAY, FROM); t.set(Calendar.MINUTE, 0); }
    else if (h >= UNTIL) { t.set(Calendar.HOUR_OF_DAY, UNTIL - 1); }
    long when = t.getTimeInMillis();
    if (when <= System.currentTimeMillis()) when += AlarmManager.INTERVAL_DAY;
    prefs(c).edit().putLong("at", when).apply();
    alarms(c).set(AlarmManager.RTC, when, alarm(c));   // (about then: it doesn't wake the phone)
  }

  @SuppressWarnings("deprecation")
  private static void show(Context c, String title, String body) {
    NotificationManager n = c.getSystemService(NotificationManager.class);
    Notification.Builder b;
    if (Build.VERSION.SDK_INT >= 26) {
      n.createNotificationChannel(new NotificationChannel(CHANNEL, c.getString(R.string.channel), NotificationManager.IMPORTANCE_LOW));
      b = new Notification.Builder(c, CHANNEL);
    } else b = new Notification.Builder(c);
    PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE);
    n.notify(1, b.setSmallIcon(R.drawable.nudge).setColor(0xffffc56b).setContentTitle(title).setContentText(body)
        .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(open).setAutoCancel(true)
        .setVisibility(Notification.VISIBILITY_PRIVATE).build());
  }

  private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reminder", Context.MODE_PRIVATE); }
  private static AlarmManager alarms(Context c) { return c.getSystemService(AlarmManager.class); }
  private static PendingIntent alarm(Context c) { return PendingIntent.getBroadcast(c, 0, new Intent(c, Reminder.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
}
