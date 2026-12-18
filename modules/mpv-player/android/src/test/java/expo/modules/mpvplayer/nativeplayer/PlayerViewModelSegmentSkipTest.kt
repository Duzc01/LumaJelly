package expo.modules.mpvplayer.nativeplayer

import expo.modules.mpvplayer.nativeplayer.engine.RemoteOnlyEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class PlayerViewModelSegmentSkipTest {
    private fun viewModel(engine: RemoteOnlyEngine): PlayerViewModel =
        PlayerViewModel().also {
            it.engine = engine
            it.applyCapabilities(pictureInPictureSupported = false, allowCast = false)
        }

    private fun intro(startSec: Double = 0.0, endSec: Double = 30.0) =
        MediaSegmentRecord().apply {
            type = "Intro"
            this.startSec = startSec
            this.endSec = endSec
            skipMode = "ask"
        }

    @Test
    fun skippingTheIntroHidesThePillEvenWhenTheSeekLandsInsideTheIntro() {
        val engine = RemoteOnlyEngine()
        val vm = viewModel(engine)
        vm.updateSegments(listOf(intro()))
        vm.onPositionChanged(5.0, duration = 600.0, cacheSeconds = 0.0)
        assertEquals("Intro", vm.activeSegment?.type)

        vm.skipActiveSegment()

        assertNull(vm.activeSegment)
        assertEquals(listOf("seekTo 30.0"), engine.seeks)

        // A non-exact seek can land on a keyframe short of endSec, leaving the
        // playhead inside the intro; the pill must stay hidden.
        vm.onPositionChanged(27.0, duration = 600.0, cacheSeconds = 0.0)
        assertNull(vm.activeSegment)

        // A transcode can also bounce the position back into the segment after
        // leaving it; the dismissal belongs to the item, not one position.
        vm.onPositionChanged(40.0, duration = 600.0, cacheSeconds = 0.0)
        vm.onPositionChanged(27.0, duration = 600.0, cacheSeconds = 0.0)
        assertNull(vm.activeSegment)
    }

    @Test
    fun aNewSegmentListShowsThePillAgainForTheSameIntroRange() {
        val vm = viewModel(RemoteOnlyEngine())
        vm.updateSegments(listOf(intro()))
        vm.onPositionChanged(5.0, duration = 600.0, cacheSeconds = 0.0)
        vm.skipActiveSegment()

        vm.updateSegments(listOf(intro()))
        vm.onPositionChanged(5.0, duration = 600.0, cacheSeconds = 0.0)

        assertNotNull(vm.activeSegment)
    }

    @Test
    fun skippingAnOutroWhoseClampedTargetIsBehindStillHidesThePill() {
        val engine = RemoteOnlyEngine()
        val vm = viewModel(engine)
        vm.updateSegments(
            listOf(MediaSegmentRecord().apply {
                type = "Outro"
                startSec = 80.0
                endSec = 120.0
                skipMode = "ask"
            })
        )
        vm.onPositionChanged(117.0, duration = 118.0, cacheSeconds = 0.0)
        assertEquals("Outro", vm.activeSegment?.type)

        vm.skipActiveSegment()

        // The clamped target (duration - 2s) is behind the playhead, so no seek
        // happens; the pill still goes away on the tap.
        assertNull(vm.activeSegment)
        assertTrue(engine.seeks.isEmpty())
    }
}
