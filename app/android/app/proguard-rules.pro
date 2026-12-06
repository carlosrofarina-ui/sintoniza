# R8 do release (minifyEnabled + shrinkResources; ver docs/protecao.md).
# O Capacitor acha plugins e métodos por reflexão (anotações): nomes têm de sobreviver.
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.PluginMethod public <methods>;
    public <init>(...);
}
-keep public class * extends com.getcapacitor.Plugin { public <methods>; public <init>(...); }
-keep class org.apache.cordova.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-dontwarn org.apache.cordova.**

# Plugins próprios (app.sintonizaplay.plugins) e o widget: o resto do nosso código pode ser ofuscado.
-keep class app.sintonizaplay.plugins.** { *; }
-keep class app.sintonizaplay.widget.AgoraWidget { *; }

# Stack traces legíveis com o mapping.txt do build (guardado como artefato do CI, nunca publicado).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
