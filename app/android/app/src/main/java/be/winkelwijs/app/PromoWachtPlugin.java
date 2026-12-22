package be.winkelwijs.app;

import android.Manifest;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import org.json.JSONException;

/** Verbindt het scherm Promo's (src/lib/wacht.ts) met de dagelijkse controle op de achtergrond. */
@CapacitorPlugin(name = "PromoWacht", permissions = @Permission(alias = "meldingen", strings = { Manifest.permission.POST_NOTIFICATIONS }))
public class PromoWachtPlugin extends Plugin {

    static final String OPEN_PROMOS = "openPromos";

    @Override
    public void load() {
        PromoControle.hervat(getContext());
        meldOpen(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        meldOpen(intent);
    }

    private void meldOpen(Intent intent) {
        if (intent == null || !intent.getBooleanExtra(OPEN_PROMOS, false)) return;
        // Vanuit de lijst met recente apps start Android met dezelfde intent: dan is er niet opnieuw getikt.
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        intent.removeExtra(OPEN_PROMOS);
        notifyListeners("open", new JSObject(), true);
    }

    @PluginMethod
    public void bewaar(PluginCall call) {
        try {
            PromoControle.bewaarInvoer(getContext(), call.getString("invoer", ""));
            call.resolve();
        } catch (IOException e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void gezien(PluginCall call) {
        try {
            PromoControle.voegGezienToe(getContext(), call.getArray("sleutels", new JSArray()).toList());
            call.resolve();
        } catch (JSONException e) {
            call.reject(e.getMessage());
        }
    }

    private boolean magMelden() {
        return NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
    }

    private void antwoord(PluginCall call) {
        JSObject r = new JSObject();
        r.put("kan", PromoControle.kan());
        r.put("aan", PromoControle.isAan(getContext()) && magMelden());
        call.resolve(r);
    }

    @PluginMethod
    public void status(PluginCall call) {
        antwoord(call);
    }

    @PluginMethod
    public void zetAan(PluginCall call) {
        // Vóór Android 13 is de toestemming er vanzelf.
        if (getPermissionState("meldingen") == PermissionState.GRANTED || magMelden()) startWacht(call);
        else requestPermissionForAlias("meldingen", call, "startWacht");
    }

    @PermissionCallback
    private void startWacht(PluginCall call) {
        if (magMelden()) PromoControle.zet(getContext(), true);
        antwoord(call);
    }

    @PluginMethod
    public void zetUit(PluginCall call) {
        PromoControle.zet(getContext(), false);
        antwoord(call);
    }

    /** Meteen kijken in plaats van morgenvroeg; voor de proef in android/proef. */
    @PluginMethod
    public void kijkNu(PluginCall call) {
        PromoControle.kijkNu(getContext());
        call.resolve();
    }
}
