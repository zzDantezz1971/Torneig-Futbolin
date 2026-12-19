package cat.torneigfutboli.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * L'app carrega la web publicada (capacitor.config.json: server.url), així sempre té l'última versió.
 * De punta a punta (com demana Android 15): les barres del sistema són transparents, però la web no es dibuixa
 * a sota: el contingut se separa amb un marge i darrere les barres es veu el color de fons de l'app.
 * Quan la web amaga les barres (quadre a pantalla completa), el marge desapareix i ocupa tota la pantalla.
 */
public class MainActivity extends BridgeActivity {

    private static final int FONS = Color.parseColor("#111111");

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));

        // la mida de lletra d'Android no canvia l'app: les pantalles (quadre, mode TV) estan calculades al 100 %
        if (getBridge() != null && getBridge().getWebView() != null) getBridge().getWebView().getSettings().setTextZoom(100);

        WindowInsetsControllerCompat barres = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        barres.setAppearanceLightStatusBars(false);
        barres.setAppearanceLightNavigationBars(false);

        getWindow().setBackgroundDrawable(new ColorDrawable(FONS));
        View v = findViewById(android.R.id.content);
        while (v != null) {
            v.setBackgroundColor(FONS);
            ViewParent pare = v.getParent();
            v = pare instanceof ViewGroup ? (View) pare : null;
        }

        View contingut = findViewById(android.R.id.content);
        ViewCompat.setOnApplyWindowInsetsListener(contingut, (vista, insets) -> {
            Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            vista.setPadding(sys.left, sys.top, sys.right, Math.max(sys.bottom, ime.bottom));
            return WindowInsetsCompat.CONSUMED;
        });
    }
}
