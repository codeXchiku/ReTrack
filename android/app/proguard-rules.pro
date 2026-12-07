# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# Study Dojo native DND module, controller, package, and alarm receiver
-keep class com.retrack.MainActivity { *; }
-keep class com.retrack.MainApplication { *; }
-keep class com.retrack.BuildConfig { *; }
-keep class com.retrack.dnd.** { *; }

# React Native bridge / TurboModule annotations
-keepclassmembers class * {
    @com.facebook.react.bridge.ReactMethod <methods>;
}

# op-sqlite (JNI + Kotlin module/bridge)
-keep class com.op.sqlite.** { *; }

# react-native-mmkv (JNI + native platform context)
-keep class com.mrousavy.mmkv.** { *; }

# react-native-reanimated & react-native-worklets
-keep class com.swmansion.reanimated.** { *; }
-keep class com.swmansion.worklets.** { *; }
-keep class com.facebook.react.turbomodule.** { *; }
-keep class com.facebook.react.fabric.** { *; }

# react-native-gesture-handler
-keep class com.swmansion.gesturehandler.** { *; }
-keep interface com.facebook.react.uimanager.HasChildPressedStateDelay {
    void setHasChildPressedStateDelay(java.lang.Boolean);
}

# Notifee & AndroidX WorkManager / Room (WorkDatabase_Impl instantiated via reflection)
-keep class io.invertase.notifee.** { *; }
-keep class app.notifee.core.** { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
-keep class * extends androidx.room.RoomDatabase
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.room.** { *; }
-keep class androidx.sqlite.** { *; }
-keep class * extends androidx.work.ListenableWorker {
    public <init>(android.content.Context, androidx.work.WorkerParameters);
}

# File sharing / backup modules
-keep class com.rnfs.** { *; }
-keep class cl.json.** { *; }
-keep class com.reactnativedocumentspicker.** { *; }
-keep class androidx.core.content.FileProvider { *; }
