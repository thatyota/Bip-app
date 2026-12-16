package pt.cosmo.app;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.TextUtils;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

/**
 * Le a musica que esta a tocar no telemovel (Spotify, YouTube, etc.) atraves
 * das sessoes de media (MediaSessionManager). O Android exige que a app tenha
 * "acesso as notificacoes" ativo; e o MusicListenerService que da esse
 * componente a app.
 */
@CapacitorPlugin(name = "MusicInfo")
public class MusicInfoPlugin extends Plugin {

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaSessionManager sessionManager;
    private MediaController activeController;

    private final MediaSessionManager.OnActiveSessionsChangedListener sessionsListener =
            controllers -> { attachBest(controllers); push(); };

    private final MediaController.Callback controllerCallback = new MediaController.Callback() {
        @Override public void onMetadataChanged(MediaMetadata metadata) { push(); }
        @Override public void onPlaybackStateChanged(PlaybackState state) { push(); }
        @Override public void onSessionDestroyed() { detach(); push(); }
    };

    @PluginMethod
    public void start(PluginCall call) {
        if (!hasNotificationAccess()) {
            // manda o utilizador para as definicoes e o JS tenta de novo ao voltar
            try {
                getContext().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception ignored) { }
            call.reject("PERMISSAO");
            return;
        }
        try {
            sessionManager = (MediaSessionManager) getContext()
                    .getSystemService(Context.MEDIA_SESSION_SERVICE);
            ComponentName cn = new ComponentName(getContext(), MusicListenerService.class);
            sessionManager.addOnActiveSessionsChangedListener(sessionsListener, cn, handler);
            attachBest(sessionManager.getActiveSessions(cn));
        } catch (SecurityException e) {
            call.reject("PERMISSAO");
            return;
        }
        call.resolve(new JSObject().put("granted", true));
        push();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopListening();
        call.resolve();
    }

    private void stopListening() {
        detach();
        if (sessionManager != null) {
            try { sessionManager.removeOnActiveSessionsChangedListener(sessionsListener); }
            catch (Exception ignored) { }
            sessionManager = null;
        }
    }

    private boolean hasNotificationAccess() {
        String flat = Settings.Secure.getString(getContext().getContentResolver(),
                "enabled_notification_listeners");
        if (TextUtils.isEmpty(flat)) return false;
        ComponentName cn = new ComponentName(getContext(), MusicListenerService.class);
        return flat.contains(cn.flattenToString());
    }

    /** Escolhe a sessao em reproducao (senao a primeira) e passa a ouvir as mudancas dela. */
    private void attachBest(List<MediaController> controllers) {
        MediaController best = null;
        if (controllers != null) {
            for (MediaController c : controllers) {
                if (isPlaying(c)) { best = c; break; }
                if (best == null) best = c;
            }
        }
        if (best == activeController) return;
        detach();
        activeController = best;
        if (activeController != null) {
            try { activeController.registerCallback(controllerCallback, handler); }
            catch (Exception ignored) { }
        }
    }

    private void detach() {
        if (activeController != null) {
            try { activeController.unregisterCallback(controllerCallback); }
            catch (Exception ignored) { }
            activeController = null;
        }
    }

    private boolean isPlaying(MediaController c) {
        PlaybackState s = (c == null) ? null : c.getPlaybackState();
        return s != null && s.getState() == PlaybackState.STATE_PLAYING;
    }

    /** Avisa o JS: {playing, title, artist, album} (vazio se nada toca). */
    private void push() {
        JSObject ev = new JSObject();
        ev.put("playing", isPlaying(activeController));
        String title = "", artist = "", album = "";
        if (activeController != null && activeController.getMetadata() != null) {
            MediaMetadata m = activeController.getMetadata();
            if (m.getString(MediaMetadata.METADATA_KEY_TITLE) != null)
                title = m.getString(MediaMetadata.METADATA_KEY_TITLE);
            if (m.getString(MediaMetadata.METADATA_KEY_ARTIST) != null)
                artist = m.getString(MediaMetadata.METADATA_KEY_ARTIST);
            if (m.getString(MediaMetadata.METADATA_KEY_ALBUM) != null)
                album = m.getString(MediaMetadata.METADATA_KEY_ALBUM);
        }
        ev.put("title", title);
        ev.put("artist", artist);
        ev.put("album", album);
        notifyListeners("musicChange", ev);
    }

    @Override
    protected void handleOnDestroy() {
        stopListening();
        super.handleOnDestroy();
    }
}