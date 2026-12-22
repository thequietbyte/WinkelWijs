package be.winkelwijs.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.os.Build;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.javascriptengine.JavaScriptIsolate;
import androidx.javascriptengine.JavaScriptSandbox;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Kijkt één keer per dag of er nieuwe promoties zijn op wat je vaak koopt, en toont dan een melding.
 * Het vergelijken gebeurt met dezelfde code als in de app (public/wacht.js), in de JavaScript-machine van Android.
 */
public class PromoControle extends Worker {

    private static final String TAG = "PromoControle";
    private static final String TAAK = "promo-wacht";
    private static final String KANAAL = "promos";
    private static final String INVOER = "promo-invoer.json";
    private static final String BRON = "https://winkelwijs.pages.dev/data/promos.json";
    /** De promoties worden 's ochtends vroeg opgehaald. */
    private static final int UUR = 9;

    public PromoControle(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    /* ---------- Bewaren en plannen ---------- */

    private static SharedPreferences geheugen(Context c) {
        return c.getSharedPreferences(TAAK, Context.MODE_PRIVATE);
    }

    static boolean kan() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && JavaScriptSandbox.isSupported();
    }

    static boolean isAan(Context c) {
        return geheugen(c).getBoolean("aan", false);
    }

    static synchronized void bewaarInvoer(Context c, String json) throws IOException {
        File nieuw = new File(c.getFilesDir(), INVOER + ".nieuw");
        try (FileOutputStream uit = new FileOutputStream(nieuw)) {
            uit.write(json.getBytes(StandardCharsets.UTF_8));
        }
        if (!nieuw.renameTo(new File(c.getFilesDir(), INVOER))) throw new IOException("Bewaren mislukt");
    }

    static synchronized void voegGezienToe(Context c, Collection<String> sleutels) {
        Set<String> gezien = new HashSet<>(geheugen(c).getStringSet("gezien", new HashSet<>()));
        if (gezien.addAll(sleutels)) geheugen(c).edit().putStringSet("gezien", gezien).apply();
    }

    static void zet(Context c, boolean aan) {
        geheugen(c).edit().putBoolean("aan", aan).apply();
        if (aan) plan(c, ExistingPeriodicWorkPolicy.UPDATE);
        else WorkManager.getInstance(c).cancelUniqueWork(TAAK);
    }

    /** Een back-up van Android zet de keuze terug, maar niet de planning. Staat die er nog, dan verandert er niets. */
    static void hervat(Context c) {
        if (isAan(c)) plan(c, ExistingPeriodicWorkPolicy.KEEP);
    }

    private static void plan(Context c, ExistingPeriodicWorkPolicy beleid) {
        Calendar nu = Calendar.getInstance();
        Calendar straks = (Calendar) nu.clone();
        straks.set(Calendar.HOUR_OF_DAY, UUR);
        straks.set(Calendar.MINUTE, 0);
        if (!straks.after(nu)) straks.add(Calendar.DATE, 1);
        long wacht = straks.getTimeInMillis() - nu.getTimeInMillis();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork(
            TAAK,
            beleid,
            new PeriodicWorkRequest.Builder(PromoControle.class, 1, TimeUnit.DAYS)
                .setInitialDelay(wacht, TimeUnit.MILLISECONDS)
                .setConstraints(metInternet())
                .build()
        );
    }

    static void kijkNu(Context c) {
        WorkManager.getInstance(c).enqueueUniqueWork(
            TAAK + "-nu",
            ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(PromoControle.class).setConstraints(metInternet()).build()
        );
    }

    private static Constraints metInternet() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    /* ---------- Kijken ---------- */

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        File invoer = new File(c.getFilesDir(), INVOER);
        if (!kan() || !isAan(c) || !invoer.exists() || !NotificationManagerCompat.from(c).areNotificationsEnabled()) return Result.success();
        try {
            String gezien = new JSONArray(geheugen(c).getStringSet("gezien", new HashSet<>())).toString();
            String melding = vergelijk(c, lees(new FileInputStream(invoer)), haalPromos(c), gezien);
            Log.i(TAG, "Klaar: " + melding);
            if (!"null".equals(melding)) toon(c, new JSONObject(melding));
            return Result.success();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Result.retry();
        } catch (Exception e) {
            Log.e(TAG, "Kijken naar promo's mislukt", e);
            // Even later nog eens; lukt het dan nog niet, dan is het morgen weer aan de beurt.
            return getRunAttemptCount() < 3 ? Result.retry() : Result.failure();
        }
    }

    private static String lees(InputStream bron) throws IOException {
        try (InputStream in = bron) {
            ByteArrayOutputStream uit = new ByteArrayOutputStream();
            byte[] blok = new byte[16384];
            for (int n; (n = in.read(blok)) > 0; ) uit.write(blok, 0, n);
            return uit.toString("UTF-8");
        }
    }

    private static String haalPromos(Context c) throws IOException {
        try {
            return haal();
        } catch (IOException e) {
            // De proef draait ook voordat nieuwe gegevens online staan. Op een echte telefoon melden we nooit iets uit de oude kopie.
            if ((c.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) throw e;
            return lees(c.getAssets().open("public/data/promos.json"));
        }
    }

    private static String haal() throws IOException {
        HttpURLConnection verbinding = (HttpURLConnection) new URL(BRON).openConnection();
        verbinding.setConnectTimeout(20_000);
        verbinding.setReadTimeout(30_000);
        try {
            if (verbinding.getResponseCode() != 200) throw new IOException("HTTP " + verbinding.getResponseCode());
            return lees(verbinding.getInputStream());
        } finally {
            verbinding.disconnect();
        }
    }

    private static String vergelijk(Context c, String invoer, String promos, String gezien) throws Exception {
        // JSON is geldige JavaScript, maar door het eerst te lezen kan een foute server nooit code laten uitvoeren.
        String opdracht = "promoWacht(" + new JSONObject(invoer) + "," + new JSONObject(promos) + "," + gezien + ")";
        try (
            JavaScriptSandbox machine = JavaScriptSandbox.createConnectedInstanceAsync(c).get(30, TimeUnit.SECONDS);
            JavaScriptIsolate ruimte = machine.createIsolate()
        ) {
            ruimte.evaluateJavaScriptAsync(lees(c.getAssets().open("public/wacht.js"))).get(30, TimeUnit.SECONDS);
            return ruimte.evaluateJavaScriptAsync(opdracht).get(60, TimeUnit.SECONDS);
        }
    }

    private static void toon(Context c, JSONObject melding) throws Exception {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel kanaal = new NotificationChannel(KANAAL, "Promo's", NotificationManager.IMPORTANCE_DEFAULT);
            kanaal.setDescription("Nieuwe promo's op wat je vaak koopt");
            c.getSystemService(NotificationManager.class).createNotificationChannel(kanaal);
        }
        Intent open = new Intent(c, MainActivity.class)
            .setAction(Intent.ACTION_VIEW)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(PromoWachtPlugin.OPEN_PROMOS, true);
        JSONArray regels = melding.getJSONArray("regels");
        NotificationCompat.InboxStyle lijst = new NotificationCompat.InboxStyle();
        int tonen = Math.min(regels.length(), 6);
        for (int i = 0; i < tonen; i++) lijst.addLine(regels.getString(i));
        if (regels.length() > tonen) lijst.setSummaryText("en nog " + (regels.length() - tonen));
        NotificationCompat.Builder bouwer = new NotificationCompat.Builder(c, KANAAL)
            .setSmallIcon(R.drawable.ic_melding)
            .setColor(0xFF0F5B43)
            .setContentTitle(melding.getString("titel"))
            .setContentText(regels.getString(0))
            .setStyle(lijst)
            .setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        try {
            NotificationManagerCompat.from(c).notify(1, bouwer.build());
        } catch (SecurityException e) {
            return; // toestemming net ingetrokken
        }
        JSONArray nieuw = melding.getJSONArray("gezien");
        Set<String> sleutels = new HashSet<>();
        for (int i = 0; i < nieuw.length(); i++) sleutels.add(nieuw.getString(i));
        voegGezienToe(c, sleutels);
    }
}
