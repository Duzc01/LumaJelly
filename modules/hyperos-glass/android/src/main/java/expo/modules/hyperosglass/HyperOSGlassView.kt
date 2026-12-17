package expo.modules.hyperosglass

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.Outline
import android.view.View
import android.view.ViewOutlineProvider
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.min

@SuppressLint("ViewConstructor")
class HyperOSGlassView(context: Context, appContext: AppContext) :
  ExpoView(context, appContext) {

  private val onModeChange by EventDispatcher()

  private var config = HyperOSGlassConfig()
  private var activeCapability: HyperOSGlassCapability? = null
  private var unregisterSettingObserver: (() -> Unit)? = null

  private val materialBackdrop = View(context).apply {
    isClickable = false
    isFocusable = false
    importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    setBackgroundColor(Color.TRANSPARENT)
  }

  init {
    setBackgroundColor(Color.TRANSPARENT)
    clipChildren = true
    clipToPadding = false
    clipToOutline = true
    outlineProvider = capsuleOutlineProvider()
    materialBackdrop.clipToOutline = true
    materialBackdrop.outlineProvider = capsuleOutlineProvider()
    addView(materialBackdrop, 0)
  }

  fun setCornerRadius(radiusDp: Float) {
    if (config.cornerRadiusDp == radiusDp) return
    config = config.copy(cornerRadiusDp = radiusDp.coerceAtLeast(0f))
    invalidateOutline()
    materialBackdrop.invalidateOutline()
    applyMaterial()
  }

  fun setBlurRadius(radiusDp: Float) {
    if (config.blurRadiusDp == radiusDp) return
    config = config.copy(blurRadiusDp = radiusDp.coerceIn(0f, 120f))
    applyMaterial()
  }

  fun setTintColor(colorString: String) {
    val parsed = runCatching { Color.parseColor(colorString) }.getOrNull() ?: return
    if (config.tintColor == parsed) return
    config = config.copy(tintColor = parsed)
    applyMaterial()
  }

  fun setRefractionIor(ior: Float) {
    if (config.refractionIor == ior) return
    config = config.copy(refractionIor = ior.coerceIn(1.0f, 2.5f))
    applyMaterial()
  }

  fun setLightIntensity(intensity: Float) {
    if (config.lightIntensity == intensity) return
    config = config.copy(lightIntensity = intensity.coerceIn(0f, 1f))
    applyMaterial()
  }

  fun setPreferLiquidGlass(prefer: Boolean) {
    if (config.preferLiquidGlass == prefer) return
    config = config.copy(preferLiquidGlass = prefer)
    applyMaterial()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    unregisterSettingObserver?.invoke()
    unregisterSettingObserver = HyperOSGlassController.observeBlurSetting(context) {
      post { applyMaterial() }
    }
    post { applyMaterial() }
  }

  override fun onDetachedFromWindow() {
    unregisterSettingObserver?.invoke()
    unregisterSettingObserver = null
    activeCapability = null
    HyperOSGlassController.clear(materialBackdrop)
    super.onDetachedFromWindow()
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    super.onLayout(changed, left, top, right, bottom)
    val widthPx = right - left
    val heightPx = bottom - top
    if (widthPx > 0 && heightPx > 0) {
      materialBackdrop.measure(
        MeasureSpec.makeMeasureSpec(widthPx, MeasureSpec.EXACTLY),
        MeasureSpec.makeMeasureSpec(heightPx, MeasureSpec.EXACTLY)
      )
      materialBackdrop.layout(0, 0, widthPx, heightPx)
    }
  }

  override fun onSizeChanged(widthPx: Int, heightPx: Int, oldWidthPx: Int, oldHeightPx: Int) {
    super.onSizeChanged(widthPx, heightPx, oldWidthPx, oldHeightPx)
    if (widthPx > 0 && heightPx > 0) {
      invalidateOutline()
      materialBackdrop.invalidateOutline()
      applyMaterial()
    }
  }

  private fun resolvedCornerRadiusPx(widthPx: Int, heightPx: Int): Float {
    val density = resources.displayMetrics.density
    val requestedPx = config.cornerRadiusDp * density
    val maxRadiusPx = min(widthPx, heightPx) * 0.5f
    return min(requestedPx, maxRadiusPx).coerceAtLeast(0f)
  }

  private fun capsuleOutlineProvider(): ViewOutlineProvider {
    return object : ViewOutlineProvider() {
      override fun getOutline(view: View, outline: Outline) {
        if (view.width <= 0 || view.height <= 0) return
        val radiusPx = resolvedCornerRadiusPx(view.width, view.height)
        outline.setRoundRect(0, 0, view.width, view.height, radiusPx)
      }
    }
  }

  private fun applyMaterial() {
    if (!isAttachedToWindow || width <= 0 || height <= 0) return
    val radiusPx = resolvedCornerRadiusPx(width, height)
    val nextCapability = HyperOSGlassController.apply(
      targetView = materialBackdrop,
      widthPx = width,
      heightPx = height,
      cornerRadiusPx = radiusPx,
      config = config
    )
    if (nextCapability != activeCapability) {
      activeCapability = nextCapability
      onModeChange(mapOf("mode" to nextCapability.jsName))
    }
  }
}
