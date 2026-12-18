package expo.modules.mpvplayer.nativeplayer

import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.view.WindowManager
import androidx.activity.ComponentActivity
import expo.modules.kotlin.Promise
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/** Dedicated Android phone player Activity routing, rotation, and teardown. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NativePlayerActivityTest {
    private val events = mutableListOf<String>()
    private var tornDown = 0
    private var resolved = 0
    private val rejections = mutableListOf<String?>()
    private val sessions = mutableListOf<NativePlayerSession>()

    private val promise = object : Promise {
        override fun resolve(value: Any?) { resolved++ }
        override fun reject(code: String?, message: String?, cause: Throwable?) {
            rejections += code
        }
    }

    @Before
    fun holdTheFrames() {
        PlayerTestLooper.holdFrames()
    }

    @After
    fun releaseTheRenderer() {
        sessions.forEach { it.teardownImmediately() }
        PlayerTestLooper.run()
        PlayerTestLooper.releaseFrames()
    }

    private fun config(
        itemId: String = "film-1",
        orientationLock: String = "landscape",
    ) = PlayerPresentConfigRecord().apply {
        engine = "exoplayer"
        stream = StreamConfigRecord().apply { url = "http://127.0.0.1:9/Videos/$itemId/stream.mkv" }
        metadata = MetadataRecord().apply { this.itemId = itemId }
        ui.orientationLock = orientationLock
    }

    @Test
    fun orientationLockRoutesToDedicatedManifestActivityClass() {
        assertEquals(
            NativePlayerActivity::class.java,
            NativePlayerActivityBridge.activityClassForOrientation("landscape"),
        )
        assertEquals(
            NativePlayerPortraitActivity::class.java,
            NativePlayerActivityBridge.activityClassForOrientation("portrait"),
        )
        assertEquals(
            NativePlayerFreeActivity::class.java,
            NativePlayerActivityBridge.activityClassForOrientation("none"),
        )
        assertEquals(
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE,
            NativePlayerActivityBridge.screenOrientationForLock("landscape"),
        )
        assertEquals(
            ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT,
            NativePlayerActivityBridge.screenOrientationForLock("portrait"),
        )
        assertEquals(
            ActivityInfo.SCREEN_ORIENTATION_FULL_USER,
            NativePlayerActivityBridge.screenOrientationForLock("none"),
        )
    }

    @Test
    fun phoneSessionLaunchesDedicatedActivityRotatesInPlaceAndFinishesOnDismiss() {
        val launcher = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        shadowOf(launcher.packageManager).setSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE, true)

        val session = NativePlayerSession(
            emit = { name, _ -> events += name },
            onTornDown = { tornDown++ },
            presenterProvider = { launcher },
            useDedicatedActivity = true,
        ).also { sessions += it }

        session.present(config(itemId = "movie-1", orientationLock = "landscape"), promise)
        PlayerTestLooper.run()

        val startedIntent = shadowOf(launcher).nextStartedActivity
        assertNotNull(startedIntent)
        assertEquals(NativePlayerActivity::class.java.name, startedIntent.component?.className)
        assertEquals(0, resolved)

        val playerController = Robolectric.buildActivity(NativePlayerActivity::class.java, startedIntent).setup()
        PlayerTestLooper.run()
        val playerActivity = playerController.get()

        assertEquals(1, resolved)
        assertEquals(emptyList<String?>(), rejections)
        assertFalse(playerActivity.isFinishing)
        assertFalse(session.viewModel.controlsVisible)
        assertEquals(
            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS,
            playerActivity.window.attributes.layoutInDisplayCutoutMode,
        )
        playerActivity.onWindowFocusChanged(true)
        playerActivity.onConfigurationChanged(playerActivity.resources.configuration)

        // Manual rotate button updates NativePlayerActivity directly without rotating MainActivity via JS.
        playerActivity.resources.configuration.orientation = Configuration.ORIENTATION_LANDSCAPE
        session.viewModel.onRotateRequested?.invoke()
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT, playerActivity.requestedOrientation)
        assertFalse("onOrientationChangeRequested" in events)

        // Swapping to a vertical video updates NativePlayerActivity orientation in place.
        session.load(config(itemId = "short-2", orientationLock = "portrait"))
        PlayerTestLooper.run()
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT, playerActivity.requestedOrientation)

        // Reloading the same item leaves any manual orientation choice intact.
        playerActivity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        session.load(config(itemId = "short-2", orientationLock = "portrait"))
        PlayerTestLooper.run()
        assertEquals(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE, playerActivity.requestedOrientation)

        session.dismiss("closeButton")
        PlayerTestLooper.run()

        assertTrue(playerActivity.isFinishing)
        assertEquals(1, tornDown)
        assertEquals(1, events.count { it == "onDismiss" })
    }

    @Test
    fun portraitOrientationLaunchesPortraitDedicatedActivity() {
        val launcher = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val session = NativePlayerSession(
            emit = { name, _ -> events += name },
            onTornDown = { tornDown++ },
            presenterProvider = { launcher },
            useDedicatedActivity = true,
        ).also { sessions += it }

        session.present(config(itemId = "vertical-1", orientationLock = "portrait"), promise)
        PlayerTestLooper.run()

        val startedIntent = shadowOf(launcher).nextStartedActivity
        assertNotNull(startedIntent)
        assertEquals(NativePlayerPortraitActivity::class.java.name, startedIntent.component?.className)
    }

    @Test
    fun dismissingBeforeDedicatedActivityStartsCancelsAndFinishesLateLaunch() {
        val launcher = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        val session = NativePlayerSession(
            emit = { name, _ -> events += name },
            onTornDown = { tornDown++ },
            presenterProvider = { launcher },
            useDedicatedActivity = true,
        ).also { sessions += it }

        session.present(config(), promise)
        PlayerTestLooper.run()
        val startedIntent = shadowOf(launcher).nextStartedActivity
        assertNotNull(startedIntent)

        session.dismiss("closeButton")
        PlayerTestLooper.run()

        assertEquals(listOf("PRESENT_CANCELLED"), rejections)
        assertEquals(0, resolved)
        assertEquals(1, tornDown)

        val lateActivity = Robolectric.buildActivity(NativePlayerActivity::class.java, startedIntent).setup().get()
        assertTrue(lateActivity.isFinishing)
    }
}
