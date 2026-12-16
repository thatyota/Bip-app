package pt.cosmo.app;

import android.service.notification.NotificationListenerService;

/**
 * Servico "vazio" mas obrigatorio: e o componente que o Android exige para a
 * app poder consultar as sessoes de media (Spotify, YouTube, etc.).
 * A app nao le notificacoes nenhumas — so usa este componente como chave.
 */
public class MusicListenerService extends NotificationListenerService {
}