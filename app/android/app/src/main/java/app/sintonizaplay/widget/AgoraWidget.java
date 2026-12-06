package app.sintonizaplay.widget;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.view.View;
import android.widget.RemoteViews;
import app.sintonizaplay.MainActivity;
import app.sintonizaplay.R;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Widget "Agora no Sintoniza" (4x1 / 4x2). Lê só o resumo que o WebView gravou (WidgetPlugin → SharedPreferences),
 * sem rede. Troca de programa por um alarme INEXATO e sem acordar o aparelho (AlarmManager.RTC): se a tela
 * estiver apagada, atualiza quando o aparelho acordar. Toque abre o app no canal (deep link sintoniza://canal/N).
 */
public class AgoraWidget extends AppWidgetProvider {
    public static final String PREFS = "sintoniza_widget";
    public static final String CHAVE = "resumo";
    public static final String ACAO_TROCA = "app.sintonizaplay.widget.TROCA";
    /** Altura (dp) a partir da qual cabe a linha "Depois". */
    private static final int ALTURA_2_LINHAS_DP = 100;

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) { atualizar(ctx, mgr, ids); }

    @Override
    public void onAppWidgetOptionsChanged(Context ctx, AppWidgetManager mgr, int id, Bundle opcoes) {
        atualizar(ctx, mgr, new int[] { id });
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        super.onReceive(ctx, intent);
        String a = intent.getAction();
        if (ACAO_TROCA.equals(a) || Intent.ACTION_TIME_CHANGED.equals(a) || Intent.ACTION_TIMEZONE_CHANGED.equals(a)
            || Intent.ACTION_LOCALE_CHANGED.equals(a)) atualizarTodos(ctx);
    }

    @Override
    public void onDisabled(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(pendenteTroca(ctx));
    }

    /** Redesenha todos os widgets colocados (chamado pelo plugin quando o app grava um resumo novo). */
    public static void atualizarTodos(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        if (mgr == null) return;
        atualizar(ctx, mgr, mgr.getAppWidgetIds(new ComponentName(ctx, AgoraWidget.class)));
    }

    static void atualizar(Context ctx, AppWidgetManager mgr, int[] ids) {
        Resumo r = ler(ctx);
        long agora = System.currentTimeMillis();
        for (int id : ids) {
            Bundle o = mgr.getAppWidgetOptions(id);
            int altura = o == null ? 0 : o.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
            mgr.updateAppWidget(id, montar(ctx, r, agora, altura == 0 || altura >= ALTURA_2_LINHAS_DP));
        }
        if (ids.length > 0) agendar(ctx, r == null ? -1 : r.proximaTroca(agora));
    }

    /** RemoteViews do widget; também usado pelo smoke/preview. */
    public static RemoteViews montar(Context ctx, Resumo r, long agora, boolean duasLinhas) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_agora);
        Resumo.Programa atual = r == null ? null : r.atual(agora);
        if (atual == null) { // sem resumo ou resumo vencido
            v.setViewVisibility(R.id.widget_conteudo, View.GONE);
            v.setViewVisibility(R.id.widget_vazio, View.VISIBLE);
            v.setOnClickPendingIntent(R.id.widget_raiz, abrir(ctx, r == null ? null : r.linkSeguro()));
            return v;
        }
        v.setViewVisibility(R.id.widget_conteudo, View.VISIBLE);
        v.setViewVisibility(R.id.widget_vazio, View.GONE);
        v.setTextViewText(R.id.widget_numero, String.valueOf(r.numero));
        v.setTextViewText(R.id.widget_canal, r.nome);
        v.setTextViewText(R.id.widget_agora, atual.titulo);
        v.setTextViewText(R.id.widget_ate, atual.live ? ctx.getString(R.string.widget_ao_vivo)
            : ctx.getString(R.string.widget_ate, hora(ctx, atual.fim)));
        v.setProgressBar(R.id.widget_progresso, 100, r.progresso(agora), false);
        Resumo.Programa seg = r.seguinte(agora);
        boolean mostrarDepois = duasLinhas && seg != null && !atual.live;
        v.setViewVisibility(R.id.widget_depois, mostrarDepois ? View.VISIBLE : View.GONE);
        if (mostrarDepois) v.setTextViewText(R.id.widget_depois, ctx.getString(R.string.widget_depois, hora(ctx, seg.inicio), seg.titulo));
        v.setContentDescription(R.id.widget_raiz, ctx.getString(R.string.widget_descricao, r.numero, r.nome, atual.titulo));
        v.setOnClickPendingIntent(R.id.widget_raiz, abrir(ctx, r.linkSeguro()));
        return v;
    }

    private static String hora(Context ctx, long ms) { return DateFormat.getTimeFormat(ctx).format(new Date(ms)); }

    /** Toque: abre o app; com resumo, direto no canal (mesmo caminho dos deep links, js/nativo/links.js). */
    static PendingIntent abrir(Context ctx, String link) {
        Intent i = new Intent(ctx, MainActivity.class);
        if (link != null) { i.setAction(Intent.ACTION_VIEW); i.setData(Uri.parse(link)); }
        else i.setAction(Intent.ACTION_MAIN);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(ctx, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static PendingIntent pendenteTroca(Context ctx) {
        Intent i = new Intent(ctx, AgoraWidget.class).setAction(ACAO_TROCA);
        return PendingIntent.getBroadcast(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Alarme inexato (sem permissão de alarme exato) e sem acordar o aparelho: respeita a bateria. */
    private static void agendar(Context ctx, long quando) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent p = pendenteTroca(ctx);
        if (quando <= 0) { am.cancel(p); return; }
        am.set(AlarmManager.RTC, quando + 1000, p);
    }

    /** Resumo gravado, ou null (nunca gravado / JSON inválido / versão desconhecida). */
    public static Resumo ler(Context ctx) {
        SharedPreferences sp = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        return analisar(sp.getString(CHAVE, null));
    }

    public static Resumo analisar(String json) {
        if (json == null) return null;
        try {
            JSONObject o = new JSONObject(json);
            if (o.optInt("v") != 1) return null;
            JSONObject c = o.getJSONObject("canal");
            JSONArray ps = o.getJSONArray("programas");
            List<Resumo.Programa> lista = new ArrayList<>();
            for (int i = 0; i < ps.length() && i < 32; i++) {
                JSONObject p = ps.getJSONObject(i);
                lista.add(new Resumo.Programa(p.optString("titulo"), p.getLong("inicio"), p.getLong("fim"), p.optBoolean("live")));
            }
            return new Resumo(c.optString("id"), c.optInt("numero"), c.optString("nome"), o.optString("link", null), lista);
        } catch (Exception e) {
            return null;
        }
    }
}
