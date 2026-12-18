package expo.modules.mpvplayer.nativeplayer

import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * Connects a JS-created [NativePlayerSession] to its dedicated [NativePlayerActivity] window.
 *
 * The three manifest activity classes exist solely so Android WMS knows the initial
 * `screenOrientation` (landscape, portrait, or free) for the starting window before
 * `onCreate` runs, keeping `MainActivity` from ever rotating during playback entry.
 */
internal object NativePlayerActivityBridge {
    const val EXTRA_SESSION_ID = "expo.modules.mpvplayer.nativeplayer.SESSION_ID"
    const val EXTRA_ORIENTATION_LOCK = "expo.modules.mpvplayer.nativeplayer.ORIENTATION_LOCK"

    private val nextSessionId = AtomicLong(1L)
    private val pendingSessions = ConcurrentHashMap<Long, NativePlayerSession>()

    fun register(session: NativePlayerSession): Long {
        val sessionId = nextSessionId.getAndIncrement()
        pendingSessions[sessionId] = session
        return sessionId
    }

    fun consume(sessionId: Long): NativePlayerSession? = pendingSessions.remove(sessionId)

    fun cancel(sessionId: Long) {
        pendingSessions.remove(sessionId)
    }

    fun activityClassForOrientation(orientationLock: String?): Class<out NativePlayerActivity> =
        when (orientationLock) {
            "portrait" -> NativePlayerPortraitActivity::class.java
            "none" -> NativePlayerFreeActivity::class.java
            else -> NativePlayerActivity::class.java
        }

    fun screenOrientationForLock(orientationLock: String?): Int =
        when (orientationLock) {
            "portrait" -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
            "none" -> ActivityInfo.SCREEN_ORIENTATION_FULL_USER
            else -> ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        }

    fun createIntent(context: Context, sessionId: Long, orientationLock: String?): Intent =
        Intent(context, activityClassForOrientation(orientationLock)).apply {
            putExtra(EXTRA_SESSION_ID, sessionId)
            putExtra(EXTRA_ORIENTATION_LOCK, orientationLock ?: "landscape")
        }
}
