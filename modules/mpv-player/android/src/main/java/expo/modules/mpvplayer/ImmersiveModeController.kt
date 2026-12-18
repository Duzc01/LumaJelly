package expo.modules.mpvplayer

import android.app.Activity
import android.graphics.Color
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.ViewTreeObserver
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.lang.ref.WeakReference

/**
 * Manages true edge-to-edge immersive full-screen mode on Android for both the
 * JS direct player and the Compose native player.
 *
 * Android 11–16 (especially HyperOS / MIUI / OneUI) frequently re-exposes the
 * status bar on orientation lock, layout passes, or window focus regain even
 * when react-native-edge-to-edge's <SystemBars hidden /> is mounted. Applying
 * WindowInsetsControllerCompat + LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES and
 * re-asserting on window focus regain keeps system bars reliably hidden until
 * the player leaves the screen.
 */
internal object ImmersiveModeController {
    private const val TAG = "ImmersiveModeController"
    private val mainHandler = Handler(Looper.getMainLooper())

    private var activeActivityRef: WeakReference<Activity>? = null
    private var savedCutoutMode: Int? = null
    private var focusListener: ViewTreeObserver.OnWindowFocusChangeListener? = null
    private var active = false

    fun enable(activity: Activity) {
        runOnMain {
            if (activity.isDestroyed || activity.isFinishing) return@runOnMain
            val previous = activeActivityRef?.get()
            if (previous != null && previous !== activity) {
                detachFocusListener(previous)
            }

            active = true
            activeActivityRef = WeakReference(activity)
            applyWindowImmersive(activity, saveCutoutMode = savedCutoutMode == null)
            attachFocusListener(activity)
        }
    }

    fun reapply(activity: Activity) {
        runOnMain {
            if (!active || activity.isDestroyed || activity.isFinishing) return@runOnMain
            applyWindowImmersive(activity, saveCutoutMode = false)
        }
    }

    fun disable(activity: Activity?) {
        runOnMain {
            val target = activity ?: activeActivityRef?.get()
            active = false
            if (target != null) {
                detachFocusListener(target)
            }
            activeActivityRef = null

            if (target == null || target.isDestroyed || target.isFinishing) {
                savedCutoutMode = null
                return@runOnMain
            }

            try {
                val window = target.window
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    savedCutoutMode?.let { previousMode ->
                        val params = window.attributes
                        if (params.layoutInDisplayCutoutMode != previousMode) {
                            params.layoutInDisplayCutoutMode = previousMode
                            window.attributes = params
                        }
                    }
                }
                savedCutoutMode = null
                val controller = WindowCompat.getInsetsController(window, window.decorView)
                controller.show(WindowInsetsCompat.Type.systemBars())
            } catch (e: Exception) {
                Log.w(TAG, "Could not restore system bars: ${e.message}")
            }
        }
    }

    /**
     * Release controller state for a finishing dedicated player Activity without
     * re-showing system bars on its departing window.
     */
    fun detach(activity: Activity?) {
        runOnMain {
            val current = activeActivityRef?.get()
            if (activity != null && current != null && current !== activity) return@runOnMain
            active = false
            (activity ?: current)?.let { detachFocusListener(it) }
            activeActivityRef = null
            savedCutoutMode = null
        }
    }

    private fun applyWindowImmersive(activity: Activity, saveCutoutMode: Boolean) {
        try {
            val window = activity.window
            WindowCompat.setDecorFitsSystemWindows(window, false)
            @Suppress("DEPRECATION")
            window.statusBarColor = Color.TRANSPARENT
            @Suppress("DEPRECATION")
            window.navigationBarColor = Color.TRANSPARENT
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.isStatusBarContrastEnforced = false
                window.isNavigationBarContrastEnforced = false
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                val params = window.attributes
                if (saveCutoutMode) {
                    savedCutoutMode = params.layoutInDisplayCutoutMode
                }
                val targetCutoutMode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                } else {
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
                if (params.layoutInDisplayCutoutMode != targetCutoutMode) {
                    params.layoutInDisplayCutoutMode = targetCutoutMode
                    window.attributes = params
                }
            }
            val decorView = window.decorView
            hideSystemBars(activity)
            // Re-assert once the decorView is attached to the WindowManager:
            // hide() called during Activity.onCreate can be dropped on Android 11-16
            // (especially HyperOS / MIUI) before the window token attaches.
            decorView.post {
                if (!active || activity.isDestroyed || activity.isFinishing) return@post
                if (activeActivityRef?.get() !== activity) return@post
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && activity.isInPictureInPictureMode) return@post
                hideSystemBars(activity)
            }
        } catch (e: Exception) {
            Log.w(TAG, "Could not enable immersive mode: ${e.message}")
        }
    }

    private fun hideSystemBars(activity: Activity) {
        val window = activity.window
        val decorView = window.decorView
        val controller = WindowCompat.getInsetsController(window, decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let { nativeController ->
                nativeController.systemBarsBehavior =
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                nativeController.hide(
                    WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars()
                )
            }
        } else {
            @Suppress("DEPRECATION")
            decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                )
        }
        ViewCompat.requestApplyInsets(decorView)
    }

    private fun attachFocusListener(activity: Activity) {
        detachFocusListener(activity)
        val decorView = activity.window?.decorView ?: return
        val observer = decorView.viewTreeObserver
        if (!observer.isAlive) return
        val listener = ViewTreeObserver.OnWindowFocusChangeListener { hasFocus ->
            if (hasFocus && active) {
                val current = activeActivityRef?.get()
                if (current != null && !current.isDestroyed && !current.isFinishing) {
                    applyWindowImmersive(current, saveCutoutMode = false)
                }
            }
        }
        focusListener = listener
        observer.addOnWindowFocusChangeListener(listener)
    }

    private fun detachFocusListener(activity: Activity) {
        val listener = focusListener ?: return
        focusListener = null
        try {
            val observer = activity.window?.decorView?.viewTreeObserver
            if (observer != null && observer.isAlive) {
                observer.removeOnWindowFocusChangeListener(listener)
            }
        } catch (_: Exception) {
            // ViewTreeObserver may already be dead on teardown.
        }
    }

    private fun runOnMain(action: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            action()
        } else {
            mainHandler.post(action)
        }
    }
}
