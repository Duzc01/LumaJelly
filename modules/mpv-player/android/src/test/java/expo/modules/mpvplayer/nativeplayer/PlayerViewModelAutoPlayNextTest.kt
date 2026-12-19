package expo.modules.mpvplayer.nativeplayer

import expo.modules.mpvplayer.nativeplayer.engine.RecordingLocalEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class PlayerViewModelAutoPlayNextTest {
    private fun configFor(
        itemId: String,
        nextEpisode: NextEpisodeRecord? = null,
        subtitleSearchLang: String = "zho",
    ) = PlayerPresentConfigRecord().apply {
        stream = StreamConfigRecord().apply { url = "https://server/Videos/$itemId/stream" }
        metadata = MetadataRecord().apply { this.itemId = itemId }
        this.nextEpisode = nextEpisode
        ui = UIOptionsRecord().apply {
            subtitleSearchDefaultLanguage = subtitleSearchLang
        }
    }

    private fun nextEp(itemId: String = "episode-2", countdownSeconds: Double = 10.0) =
        NextEpisodeRecord().apply {
            this.itemId = itemId
            title = "Next Episode"
            this.countdownSeconds = countdownSeconds
        }

    @Test
    fun initialApplyPreservesNextEpisodeSegmentsAndEpisodesPushedBeforeEngineStart() {
        val events = mutableListOf<Pair<String, Map<String, Any?>>>()
        val viewModel = PlayerViewModel().apply {
            engine = RecordingLocalEngine()
            applyCapabilities(pictureInPictureSupported = false, allowCast = false)
            // finishPresentInActivity seeds metadata before async engine.start() invokes apply().
            metadata = MetadataRecord().apply { itemId = "episode-1" }
            emit = { name, payload -> events += name to payload }
        }

        viewModel.updateNextEpisode(nextEp("episode-2", countdownSeconds = 10.0))
        viewModel.updateSegments(listOf(MediaSegmentRecord().apply {
            type = "Intro"
            startSec = 0.0
            endSec = 30.0
        }))
        viewModel.updateEpisodeList(listOf(EpisodeListItemRecord().apply {
            itemId = "episode-2"
            title = "Episode 2"
        }))

        viewModel.apply(configFor("episode-1", nextEpisode = null, subtitleSearchLang = "zho"))

        assertEquals("episode-2", viewModel.nextEpisode?.itemId)
        assertEquals(1, viewModel.segments.size)
        assertEquals(1, viewModel.episodeList.size)
        assertEquals("zho", viewModel.subtitleSearchLanguage)

        viewModel.onPlaybackEnded()

        assertEquals(1, events.count { it.first == "onNextEpisodeRequested" })
        assertEquals(
            "countdown",
            events.first { it.first == "onNextEpisodeRequested" }.second["reason"],
        )
    }

    @Test
    fun applyingANewItemClearsPreviousNextEpisodeAndAllowsAutoplayAgain() {
        val events = mutableListOf<Pair<String, Map<String, Any?>>>()
        val viewModel = PlayerViewModel().apply {
            engine = RecordingLocalEngine()
            applyCapabilities(pictureInPictureSupported = false, allowCast = false)
            emit = { name, payload -> events += name to payload }
        }

        viewModel.apply(configFor("episode-1", nextEpisode = nextEp("episode-2")))
        viewModel.onPlaybackEnded()
        assertEquals(1, events.count { it.first == "onNextEpisodeRequested" })

        viewModel.apply(configFor("episode-2", nextEpisode = null))
        assertNull(viewModel.nextEpisode)

        viewModel.updateNextEpisode(nextEp("episode-3"))
        viewModel.onPlaybackEnded()
        assertEquals(2, events.count { it.first == "onNextEpisodeRequested" })
    }

    @Test
    fun seekingBackOutOfCountdownWindowCancelsCountdownAndClearsRemaining() {
        val viewModel = PlayerViewModel().apply {
            engine = RecordingLocalEngine()
            applyCapabilities(pictureInPictureSupported = false, allowCast = false)
        }

        viewModel.apply(configFor("episode-1", nextEpisode = nextEp("episode-2", countdownSeconds = 10.0)))
        viewModel.onPositionChanged(position = 595.0, duration = 600.0, cacheSeconds = 0.0)
        assertNotNull(viewModel.countdownRemaining)

        viewModel.onPositionChanged(position = 500.0, duration = 600.0, cacheSeconds = 0.0)
        assertNull(viewModel.countdownRemaining)
    }

    @Test
    fun playLocalAfterFailedSwapResetsCountdownFired() {
        val events = mutableListOf<Pair<String, Map<String, Any?>>>()
        val viewModel = PlayerViewModel().apply {
            engine = RecordingLocalEngine()
            applyCapabilities(pictureInPictureSupported = false, allowCast = false)
            emit = { name, payload -> events += name to payload }
        }

        viewModel.apply(configFor("episode-1", nextEpisode = nextEp("episode-2", countdownSeconds = 10.0)))
        viewModel.onPlaybackEnded()
        assertEquals(1, events.count { it.first == "onNextEpisodeRequested" })

        // Swap failed: JS restores local playback without replacing the item.
        viewModel.playLocal()
        viewModel.onPlaybackEnded()
        assertEquals(2, events.count { it.first == "onNextEpisodeRequested" })
    }

    @Test
    fun playbackEndedWhileSwitchingItemDoesNotDismissPlayer() {
        val dismissed = mutableListOf<String>()
        val events = mutableListOf<Pair<String, Map<String, Any?>>>()
        val viewModel = PlayerViewModel().apply {
            engine = RecordingLocalEngine()
            applyCapabilities(pictureInPictureSupported = false, allowCast = false)
            emit = { name, payload -> events += name to payload }
            onDismissRequested = { reason -> dismissed += reason }
        }

        viewModel.apply(configFor("episode-1", nextEpisode = nextEp("episode-2", countdownSeconds = 10.0)))
        // User taps next: disarmCountdownForEpisodeChange() sets countdownCanceled = true
        // and beginItemTransition() sets isSwitchingItem = true while JS swaps the stream.
        viewModel.playNextEpisodeNow()
        assertEquals(1, events.count { it.first == "onNextEpisodeRequested" })

        // Outgoing stream drains and reports EOF before the new episode's apply() lands.
        viewModel.onPlaybackEnded()

        assertEquals(emptyList<String>(), dismissed)
        assertEquals(0, events.count { it.first == "onPlaybackEnded" })
    }
}
