package expo.modules.mpvplayer.nativeplayer

import android.content.Context
import android.view.KeyEvent
import android.view.View
import android.view.ViewTreeObserver
import android.widget.FrameLayout

class TvOverlayContainer(
    context: Context,
    private val keyHandler: TvRemoteKeyHandler
) : FrameLayout(context) {
    private val recoverFocus = Runnable {
        if (isAttachedToWindow && hasWindowFocus() && !hasFocus()) {
            requestFocus()
            keyHandler.restoreFocus()
        }
    }
    private val focusListener = ViewTreeObserver.OnGlobalFocusChangeListener { _, next ->
        if (next !== this && (next == null || !isDescendantOf(next, this))) {
            removeCallbacks(recoverFocus)
            post(recoverFocus)
        }
    }

    init {
        isFocusable = true
        isFocusableInTouchMode = true
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (keyHandler.intercept(event, isFocused)) {
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    override fun focusSearch(focused: View?, direction: Int): View? {
        val next = super.focusSearch(focused, direction)
        // If focus would escape outside this overlay container into background RN views,
        // keep focus pinned inside this container.
        if (next == null || !isDescendantOf(next, this)) {
            return focused ?: this
        }
        return next
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        viewTreeObserver.addOnGlobalFocusChangeListener(focusListener)
        requestFocus()
    }

    override fun onDetachedFromWindow() {
        viewTreeObserver.removeOnGlobalFocusChangeListener(focusListener)
        removeCallbacks(recoverFocus)
        super.onDetachedFromWindow()
    }

    override fun onWindowFocusChanged(hasWindowFocus: Boolean) {
        super.onWindowFocusChanged(hasWindowFocus)
        if (hasWindowFocus) post(recoverFocus)
    }

    fun onZoneChanged(zone: TvFocusZone) {
        if (zone == TvFocusZone.NONE) {
            requestFocus()
        }
    }

    private fun isDescendantOf(child: View, parent: View): Boolean {
        var p = child.parent
        while (p != null) {
            if (p === parent) return true
            p = p.parent
        }
        return false
    }
}
