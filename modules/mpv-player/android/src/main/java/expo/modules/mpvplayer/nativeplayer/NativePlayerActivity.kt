package expo.modules.mpvplayer.nativeplayer

import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.appcompat.app.AppCompatActivity
import expo.modules.mpvplayer.ImmersiveModeController

/**
 * Dedicated fullscreen Android phone/tablet video playback Activity.
 *
 * Keeping playback in its own Activity isolates orientation, immersive system bars,
 * and Picture-in-Picture from React Native's `MainActivity`, so opening or closing a
 * video never rotates the detail screen behind it.
 */
open class NativePlayerActivity : AppCompatActivity() {
    private var attachedSession: NativePlayerSession? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.decorView.setBackgroundColor(Color.BLACK)

        val sessionId = intent?.getLongExtra(NativePlayerActivityBridge.EXTRA_SESSION_ID, -1L) ?: -1L
        val session = if (sessionId > 0L) NativePlayerActivityBridge.consume(sessionId) else null
        if (session == null) {
            finish()
            return
        }
        ImmersiveModeController.enable(this)
        attachedSession = session
        session.attachDedicatedActivity(this)
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        // API 31+ uses PictureInPictureParams.Builder.setAutoEnterEnabled(true).
        // Older API 26-30 devices rely on onUserLeaveHint to enter PiP on Home press.
        if (Build.VERSION.SDK_INT in Build.VERSION_CODES.O until Build.VERSION_CODES.S) {
            attachedSession?.onDedicatedActivityUserLeaveHint()
        }
    }

    override fun onDestroy() {
        attachedSession = null
        super.onDestroy()
    }
}

/** Portrait-default manifest entry for vertical videos. */
class NativePlayerPortraitActivity : NativePlayerActivity()

/** Unlocked-orientation manifest entry when the user chooses automatic/device rotation. */
class NativePlayerFreeActivity : NativePlayerActivity()
